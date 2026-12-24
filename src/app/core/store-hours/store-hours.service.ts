import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { STORE_HOURS, StoreHours } from '../constants/store-info';

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Open or closed in the store's time (Bolivia, UTC−4), whatever the device's time zone:
 * the instant is moved to the store's wall clock and read with UTC getters.
 * Holiday mode is pending for Spec 10 (spec 09, 9.61).
 */
export function isStoreOpen(now: Date, hours: StoreHours = STORE_HOURS): boolean {
  const storeTime = new Date(now.getTime() + hours.utcOffsetMinutes * 60 * 1000);
  if (!hours.days.includes(storeTime.getUTCDay())) return false;
  const minutes = storeTime.getUTCHours() * 60 + storeTime.getUTCMinutes();
  return minutes >= toMinutes(hours.opens) && minutes < toMinutes(hours.closes);
}

/** Checked again every minute, so a page left open changes when the store opens or closes. */
@Injectable({ providedIn: 'root' })
export class StoreHoursService {
  private readonly openNow = signal(isStoreOpen(this.now()));
  readonly open = this.openNow.asReadonly();

  constructor() {
    const timer = setInterval(() => this.openNow.set(isStoreOpen(this.now())), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Current time; a method so tests can move the clock. */
  protected now(): Date {
    return new Date();
  }
}
