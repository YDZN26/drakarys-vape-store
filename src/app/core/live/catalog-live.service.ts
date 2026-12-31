import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { CategoryService } from '../../catalog/services/category.service';
import { AgeGateService } from '../age-gate/age-gate.service';
import { CatalogStore, RefreshPart } from '../catalog-data/catalog-store.service';
import { LIVE_CLOCK, LIVE_TRANSPORT } from './live-transport';
import { ALL_PARTS, LivePart, RefreshQueue, partOfSignal } from './refresh-queue';

/** Waits this long after the page is shown before connecting, so the first load goes first. */
export const START_DELAY_MS = 1500;
/** The connection closes after the tab has been hidden this long. */
export const HIDDEN_CLOSE_MS = 60_000;
/** With the tab in view, everything is read again this often even without signals. */
export const POLL_MS = 5 * 60_000;
/** Waits before the second and third try to connect; after that, only when the tab or internet comes back. */
export const RETRY_MS = [20_000, 60_000];

export type LiveState = 'off' | 'connecting' | 'live' | 'failed';

/**
 * The page updates itself when something changes in the app (spec 09, 9.85).
 * - One connection per tab to the public channel, after the page is shown and the age is
 *   confirmed. A signal is only a hint: what changed is read again from the database.
 * - Closed after a minute hidden; back in view or back online it connects again and reads.
 * - Every 5 minutes in view everything is read again, with or without signals.
 * - If it cannot connect, the page works as before: no error shown, at most three tries.
 */
@Injectable({ providedIn: 'root' })
export class CatalogLiveService {
  private readonly store = inject(CatalogStore);
  private readonly categories = inject(CategoryService);
  private readonly gate = inject(AgeGateService);
  private readonly document = inject(DOCUMENT);
  private readonly transport = inject(LIVE_TRANSPORT);
  private readonly clock = inject(LIVE_CLOCK);

  private readonly stateSignal = signal<LiveState>('off');
  /** For tests and checks only: nothing is shown to the customer. */
  readonly state = this.stateSignal.asReadonly();

  private readonly shown = signal(false);
  private started = false;
  private close: (() => void) | null = null;
  /** Each connection has its own number: late answers of a closed one are ignored. */
  private connection = 0;
  private failures = 0;
  /** After coming back (tab, internet, a new try) everything is read once connected. */
  private catchUp = false;
  private startTimer: number | null = null;
  private retryTimer: number | null = null;
  private hiddenTimer: number | null = null;
  private pollTimer: number | null = null;
  private readonly queue = new RefreshQueue(parts => this.read(parts), this.clock);
  private readonly listeners: [EventTarget, string, () => void][] = [];

  constructor() {
    effect(() => {
      // pending turns false when the age check is answered.
      if (!this.shown() || this.gate.pending() || !this.gate.isVerified()) return;
      untracked(() => this.begin());
    });
    inject(DestroyRef).onDestroy(() => this.destroy());
  }

  /** Called once the first page is on screen. */
  start(): void {
    this.shown.set(true);
  }

  /** For tests: timers still set. */
  get timersSet(): number {
    return [this.startTimer, this.retryTimer, this.hiddenTimer, this.pollTimer].filter(t => t !== null).length + (this.queue.hasTimer ? 1 : 0);
  }

  private begin(): void {
    if (this.started) return;
    this.started = true;
    const win = this.document.defaultView;
    this.listen(this.document, 'visibilitychange', () => this.onVisibility());
    if (win) {
      this.listen(win, 'online', () => this.onOnline());
      this.listen(win, 'offline', () => this.onOffline());
    }
    this.startTimer = this.clock.set(() => this.afterFirstLoad(), START_DELAY_MS);
  }

  /** Connects once the first reading of the page has finished (it never waits for this). */
  private afterFirstLoad(): void {
    this.startTimer = null;
    if (this.store.status() === 'loading') {
      this.startTimer = this.clock.set(() => this.afterFirstLoad(), 500);
      return;
    }
    this.connect();
    this.armPoll();
  }

  private hidden(): boolean {
    return this.document.visibilityState === 'hidden';
  }

  private offline(): boolean {
    return this.document.defaultView?.navigator?.onLine === false;
  }

  private connect(): void {
    if (this.close || this.hidden() || this.offline()) return;
    this.clearRetry();
    const id = ++this.connection;
    this.stateSignal.set('connecting');
    try {
      const close = this.transport.open({
        signal: payload => id === this.connection && this.onSignal(payload),
        status: status => id === this.connection && (status === 'subscribed' ? this.onSubscribed() : this.onFailed()),
      });
      // It may have failed while opening: then it is closed already.
      if (id === this.connection) this.close = close;
      else close();
    } catch {
      if (id === this.connection) this.onFailed();
    }
  }

  private disconnect(): void {
    this.connection++;
    const close = this.close;
    this.close = null;
    this.clearRetry();
    try {
      close?.();
    } catch {
      // Already closed.
    }
  }

  private onSubscribed(): void {
    this.stateSignal.set('live');
    this.failures = 0;
    if (this.catchUp) {
      this.catchUp = false;
      this.queue.add(ALL_PARTS, true);
    }
  }

  private onFailed(): void {
    this.disconnect();
    this.stateSignal.set('failed');
    this.failures++;
    // Without a connection the data is still brought up to date by reading.
    if (this.catchUp) {
      this.catchUp = false;
      this.queue.add(ALL_PARTS, true);
    }
    if (this.failures > RETRY_MS.length) return; // no more tries until the tab or internet comes back
    this.retryTimer = this.clock.set(() => {
      this.retryTimer = null;
      this.catchUp = true;
      this.connect();
    }, RETRY_MS[this.failures - 1]);
  }

  private onSignal(payload: unknown): void {
    const part = partOfSignal(payload);
    if (part) this.queue.add([part]);
  }

  private async read(parts: ReadonlySet<LivePart>): Promise<void> {
    const catalog = new Set<RefreshPart>();
    if (parts.has('products')) catalog.add('products');
    if (parts.has('promotions')) catalog.add('promotions');
    await Promise.all([this.store.refresh(catalog), parts.has('categories') ? this.categories.refresh() : Promise.resolve()]);
  }

  private onVisibility(): void {
    if (this.hidden()) {
      this.queue.pause();
      this.clearPoll();
      this.clearTimer('hiddenTimer');
      this.hiddenTimer = this.clock.set(() => {
        this.hiddenTimer = null;
        this.disconnect();
        this.stateSignal.set('off');
      }, HIDDEN_CLOSE_MS);
      return;
    }
    this.clearTimer('hiddenTimer');
    if (this.startTimer !== null) return; // not connected yet: it will
    this.queue.resume();
    this.comeBack();
    // Data older than 5 minutes is read now; the rest follows the usual 5 minutes.
    if (this.clock.now() - this.store.readAt() >= POLL_MS) this.queue.add(ALL_PARTS, true);
    this.armPoll();
  }

  private onOnline(): void {
    if (this.startTimer !== null || this.hidden()) return;
    this.comeBack();
  }

  private onOffline(): void {
    if (this.startTimer !== null) return;
    this.disconnect();
    this.stateSignal.set('off');
  }

  /** Connects again (if not connected) and reads everything once it can. */
  private comeBack(): void {
    if (this.close) return;
    this.failures = 0;
    this.catchUp = true;
    this.connect();
  }

  private armPoll(): void {
    this.clearPoll();
    if (this.hidden()) return;
    this.pollTimer = this.clock.set(() => {
      this.pollTimer = null;
      this.queue.add(ALL_PARTS, true);
      this.armPoll();
    }, POLL_MS);
  }

  private clearPoll(): void {
    this.clearTimer('pollTimer');
  }

  private clearRetry(): void {
    this.clearTimer('retryTimer');
  }

  private clearTimer(name: 'startTimer' | 'retryTimer' | 'hiddenTimer' | 'pollTimer'): void {
    const id = this[name];
    if (id !== null) this.clock.clear(id);
    this[name] = null;
  }

  private listen(target: EventTarget, type: string, handler: () => void): void {
    target.addEventListener(type, handler);
    this.listeners.push([target, type, handler]);
  }

  private destroy(): void {
    for (const [target, type, handler] of this.listeners) target.removeEventListener(type, handler);
    this.listeners.length = 0;
    this.disconnect();
    this.queue.stop();
    this.clearTimer('startTimer');
    this.clearTimer('hiddenTimer');
    this.clearPoll();
  }
}
