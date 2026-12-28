import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { CART_TIMES_KEY, CartTimes, EXPIRY_CHECK_EVERY_MS, isExpired, readTimes, sanitizeTimes, writeTimes } from './cart-expiry';
import { CART_KEY, CartLine, StorageLike, loadCart, parseCart, saveCart } from './cart-storage';
import { ORDER_DETAILS_KEY } from './order-details';
import { ORDER_OPENED_KEY } from './whatsapp-send';

/** Closed battery notices of this visit (sessionStorage). */
export const BATTERY_DISMISSED_KEY = 'drakarys_battery_dismissed';

function storageOf(doc: Document, kind: 'localStorage' | 'sessionStorage'): StorageLike | null {
  try {
    return doc.defaultView?.[kind] ?? null;
  } catch {
    return null;
  }
}

/**
 * The cart: product ids and quantities, kept in this browser (spec 09, 9.56).
 * Products, stock and prices are read from the catalog and the pricing service
 * when the cart is shown; nothing else is stored, except the two dates that empty it
 * after a while (9.82): 24 hours after the last change, 2 hours after sending it.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = storageOf(this.document, 'localStorage');
  private readonly session = storageOf(this.document, 'sessionStorage');

  readonly lines = signal<CartLine[]>(loadCart(this.storage));
  readonly totalItemCount = computed(() => this.lines().reduce((sum, line) => sum + line.quantity, 0));
  readonly totalItemCount$: Observable<number> = toObservable(this.totalItemCount);

  /** The cart was emptied because of the time: "Vaciamos tu carrito…", shown once in the cart. */
  readonly expiredNotice = signal(false);
  /** Counts the times the cart emptied itself, so an open cart page clears its form. */
  readonly expiries = signal(0);
  /** While an order is being sent the cart never empties (9.82). */
  private sending = 0;
  /** The dates as this tab last saw them (kept when another tab removes them on emptying the cart). */
  private times: CartTimes | null = null;

  constructor() {
    this.startCounting();
    this.checkExpiry();
    const view = this.document.defaultView;
    if (!view) return;
    // Only when the tab is seen: never while it is being hidden or left (the notice would be lost).
    const onVisible = () => this.document.visibilityState !== 'hidden' && this.checkExpiry();
    const onStorage = (event: StorageEvent) => this.onOtherTab(event);
    const timer = view.setInterval(() => this.checkExpiry(), EXPIRY_CHECK_EVERY_MS);
    this.document.addEventListener('visibilitychange', onVisible);
    view.addEventListener('pageshow', onVisible);
    view.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => {
      view.clearInterval(timer);
      this.document.removeEventListener('visibilitychange', onVisible);
      view.removeEventListener('pageshow', onVisible);
      view.removeEventListener('storage', onStorage);
    });
  }

  /** Current time; a method so tests can move the clock. */
  protected now(): number {
    return Date.now();
  }

  quantityOf(productId: number): number {
    return this.lines().find(l => l.productId === productId)?.quantity ?? 0;
  }

  /** Adds up to the stock (never shown). Returns how many units were added. */
  add(productId: number, quantity: number, stock: number): number {
    const current = this.quantityOf(productId);
    const next = Math.min(current + Math.max(0, quantity), Math.max(0, stock));
    if (next <= current) return 0;
    this.setQuantity(productId, next);
    return next - current;
  }

  /** 0 or less removes the line. */
  setQuantity(productId: number, quantity: number): void {
    const lines = this.lines().filter(l => l.productId !== productId);
    const index = this.lines().findIndex(l => l.productId === productId);
    if (quantity > 0) {
      const line = { productId, quantity: Math.floor(quantity) };
      if (index >= 0) lines.splice(index, 0, line);
      else lines.push(line);
    }
    this.change(lines);
  }

  /** Removes the whole line, whatever the quantity. Returns it with its place, for "Deshacer". */
  remove(productId: number): { line: CartLine; index: number } | null {
    const index = this.lines().findIndex(l => l.productId === productId);
    if (index < 0) return null;
    const line = this.lines()[index];
    this.change(this.lines().filter(l => l.productId !== productId));
    return { line, index };
  }

  /** "Deshacer": the line goes back to its place, with its quantity up to the current stock. */
  restore(removed: { line: CartLine; index: number }, stock: number): number {
    const quantity = Math.min(removed.line.quantity, Math.max(0, Math.floor(stock)));
    if (quantity <= 0 || this.quantityOf(removed.line.productId) > 0) return 0;
    const lines = [...this.lines()];
    lines.splice(Math.min(removed.index, lines.length), 0, { productId: removed.line.productId, quantity });
    this.change(lines);
    return quantity;
  }

  /**
   * Replaces every line at once after checking them against the catalog (a product no
   * longer active, less stock). Not a change of the customer: the time keeps counting.
   */
  replace(lines: CartLine[]): void {
    this.save(lines.filter(l => l.quantity > 0));
  }

  /** "Ya envié mi pedido, vaciar carrito". */
  clear(): void {
    this.save([]);
    this.setTimes(null);
  }

  /** WhatsApp opened with the order: the cart empties 2 hours later, unless it changes. */
  markSent(): void {
    if (!this.lines().length) return;
    const times = this.currentTimes();
    this.setTimes({ ...times, sentAt: Math.max(this.now(), times.changedAt) });
  }

  /** While sending, the time never empties the cart; checked again when it ends. */
  holdWhileSending<T>(work: Promise<T>): Promise<T> {
    this.sending++;
    const done = () => {
      this.sending--;
      this.checkExpiry();
    };
    work.then(done, done);
    return work;
  }

  dismissExpiredNotice(): void {
    this.expiredNotice.set(false);
  }

  /** Empties the cart when its time is over (on opening, on coming back to the tab and every minute). */
  checkExpiry(): void {
    if (this.sending > 0) return;
    if (!this.lines().length) {
      // Dates without products are removed; never those of a cart saved meanwhile.
      if ((this.times || readTimes(this.storage)) && !parseCart(this.readStored())?.length) this.setTimes(null);
      return;
    }
    const now = this.now();
    const stored = readTimes(this.storage);
    const times = sanitizeTimes(stored, now);
    // A missing, damaged or future date is saved as it counts now (never eternal).
    if (!stored || stored.changedAt !== times.changedAt || stored.sentAt !== times.sentAt) this.setTimes(times);
    else this.times = times;
    if (isExpired(times, now)) this.expire();
  }

  private expire(): void {
    this.save([]);
    this.setTimes(null);
    this.clearOrderDetails();
    this.expiredNotice.set(true);
    this.expiries.update(n => n + 1);
  }

  /** Name, delivery and location of this tab go with the cart. */
  private clearOrderDetails(): void {
    for (const key of [ORDER_DETAILS_KEY, ORDER_OPENED_KEY, BATTERY_DISMISSED_KEY]) {
      try {
        this.session?.removeItem(key);
      } catch {
        // Nothing else to clear.
      }
    }
  }

  /** The cart and its dates follow the other tabs: an emptied cart shows 0 everywhere. */
  private onOtherTab(event: StorageEvent): void {
    if (event.key !== null && event.key !== CART_KEY && event.key !== CART_TIMES_KEY) return;
    // The dates this tab knew: kept when the other tab removes them, to tell why the cart was emptied.
    if (event.key === CART_TIMES_KEY || event.key === null) this.times = readTimes(this.storage) ?? this.times;
    const known = this.times;
    if (event.key === CART_KEY || event.key === null) {
      const lines = parseCart(event.key === null ? this.readStored() : event.newValue) ?? [];
      const hadLines = this.lines().length > 0;
      this.lines.set(lines);
      // Emptied in another tab because the time was over: this tab clears its form too.
      if (hadLines && !lines.length && known && isExpired(known, this.now())) {
        this.clearOrderDetails();
        this.expiredNotice.set(true);
        this.expiries.update(n => n + 1);
      }
    }
  }

  private readStored(): string | null {
    try {
      return this.storage?.getItem(CART_KEY) ?? null;
    } catch {
      return null;
    }
  }

  /** A cart of before this version (no date) starts counting at this first visit. */
  private startCounting(): void {
    if (this.lines().length && !readTimes(this.storage)) this.setTimes({ changedAt: this.now(), sentAt: null });
  }

  private currentTimes(): CartTimes {
    return sanitizeTimes(readTimes(this.storage) ?? this.times, this.now());
  }

  /** A change of the customer: the 24 hours start again. */
  private change(lines: CartLine[]): void {
    this.save(lines);
    this.setTimes(lines.length ? { changedAt: this.now(), sentAt: null } : null);
    if (lines.length) this.expiredNotice.set(false);
  }

  private setTimes(times: CartTimes | null): void {
    this.times = times;
    writeTimes(this.storage, times);
  }

  private save(lines: CartLine[]): void {
    this.lines.set(lines);
    saveCart(this.storage, lines);
  }
}
