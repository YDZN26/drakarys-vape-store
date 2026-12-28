// When the cart empties itself (spec 09, 9.82). Only two dates are kept, never personal data:
// the last change of the cart and the last time WhatsApp was opened with the order.

import { StorageLike } from './cart-storage';

/** The two times, in one place. */
export const CART_IDLE_MS = 24 * 60 * 60 * 1000;
export const CART_AFTER_SEND_MS = 2 * 60 * 60 * 1000;

/** How often an open page checks the time. */
export const EXPIRY_CHECK_EVERY_MS = 60 * 1000;

export const CART_TIMES_KEY = 'drakarys_cart_times';

export interface CartTimes {
  /** Last add, remove or quantity change (ms). */
  changedAt: number;
  /** Last "Enviar pedido por WhatsApp" that opened WhatsApp (ms); only counts if after the last change. */
  sentAt: number | null;
}

function validTime(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Reads the dates; null when missing or damaged (then the time starts counting now). */
export function readTimes(storage: StorageLike | null): CartTimes | null {
  try {
    const raw = storage?.getItem(CART_TIMES_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Record<string, unknown>;
    const changedAt = validTime(value?.['changedAt']);
    if (changedAt === null) return null;
    return { changedAt, sentAt: validTime(value?.['sentAt']) };
  } catch {
    return null;
  }
}

export function writeTimes(storage: StorageLike | null, times: CartTimes | null): void {
  try {
    if (!times) storage?.removeItem(CART_TIMES_KEY);
    else storage?.setItem(CART_TIMES_KEY, JSON.stringify(times));
  } catch {
    // Private mode or full storage: the time counts only while the page is open.
  }
}

/**
 * The dates as they count now. A date in the future (a clock set wrong) counts from now,
 * so the cart never becomes eternal; it is never emptied because of it either.
 */
export function sanitizeTimes(times: CartTimes | null, now: number): CartTimes {
  if (!times) return { changedAt: now, sentAt: null };
  const changedAt = Math.min(times.changedAt, now);
  const sentAt = times.sentAt === null ? null : Math.min(times.sentAt, now);
  return { changedAt, sentAt: sentAt !== null && sentAt >= changedAt ? sentAt : null };
}

/** When the cart empties: 2 hours after sending, unless it changed later; otherwise 24 hours after the last change. */
export function expiresAt(times: CartTimes): number {
  return times.sentAt !== null && times.sentAt >= times.changedAt ? times.sentAt + CART_AFTER_SEND_MS : times.changedAt + CART_IDLE_MS;
}

export function isExpired(times: CartTimes, now: number): boolean {
  return now >= expiresAt(times);
}
