import { LiveClock } from './live-transport';

export type LivePart = 'products' | 'promotions' | 'categories';
export const ALL_PARTS: readonly LivePart[] = ['products', 'promotions', 'categories'];

/** Signals in a row are joined: about 2 seconds plus up to 3 more at random (spec 09, 9.85). */
export const QUIET_MS = 2000;
export const SPREAD_MS = 3000;
/** Never more than one reading every 10 seconds. */
export const MIN_GAP_MS = 10_000;

const TABLES: Readonly<Record<string, LivePart>> = {
  producto: 'products',
  categoria: 'categories',
  promocion: 'promotions',
  promocion_grupo: 'promotions',
  promocion_producto: 'promotions',
};

/** What a signal asks to read again; null for anything unknown (it changes nothing). */
export function partOfSignal(payload: unknown): LivePart | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const table = (payload as { tabla?: unknown }).tabla;
  return typeof table === 'string' && Object.prototype.hasOwnProperty.call(TABLES, table) ? TABLES[table] : null;
}

/**
 * Joins what has to be read again and reads it in one go.
 * - A part asked during a reading is read right after it: the last signal is never lost.
 * - While paused (hidden tab) nothing is read; what was asked waits.
 */
export class RefreshQueue {
  private pending = new Set<LivePart>();
  private timer: number | null = null;
  private dueAt = 0;
  private running = false;
  private paused = false;
  private lastStart = -Infinity;

  constructor(
    private readonly read: (parts: ReadonlySet<LivePart>) => Promise<void>,
    private readonly clock: LiveClock,
  ) {}

  /** soon: right away (returning to the tab, every 5 minutes), still never twice in 10 s. */
  add(parts: Iterable<LivePart>, soon = false): void {
    for (const part of parts) this.pending.add(part);
    if (this.pending.size) this.schedule(soon ? 0 : this.quiet());
  }

  pause(): void {
    this.paused = true;
    this.clearTimer();
  }

  resume(): void {
    this.paused = false;
    if (this.pending.size) this.schedule(0);
  }

  stop(): void {
    this.clearTimer();
    this.pending.clear();
  }

  /** For tests: something waiting or a timer set. */
  get busy(): boolean {
    return this.timer !== null || this.running || this.pending.size > 0;
  }

  get hasTimer(): boolean {
    return this.timer !== null;
  }

  private quiet(): number {
    return QUIET_MS + this.clock.random() * SPREAD_MS;
  }

  private schedule(wait: number): void {
    if (this.running || this.paused) return;
    const now = this.clock.now();
    const due = Math.max(now + wait, this.lastStart + MIN_GAP_MS);
    if (this.timer !== null && this.dueAt <= due) return;
    this.clearTimer();
    this.dueAt = due;
    this.timer = this.clock.set(() => void this.fire(), due - now);
  }

  private async fire(): Promise<void> {
    this.timer = null;
    if (this.paused || !this.pending.size) return;
    const parts = this.pending;
    this.pending = new Set();
    this.running = true;
    this.lastStart = this.clock.now();
    try {
      await this.read(parts);
    } catch {
      // A failed reading keeps what is shown.
    } finally {
      this.running = false;
      if (this.pending.size) this.schedule(this.quiet());
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = null;
  }
}
