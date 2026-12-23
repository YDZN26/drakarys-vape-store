import { Injectable } from '@angular/core';
import { Observable, ReplaySubject, map } from 'rxjs';
import { STORE_HOURS } from '../constants/store-info';
import { StoreSettings } from '../models/store-settings.model';

const STORE_SETTINGS: StoreSettings = {
  id: 1,
  holiday_mode: false,
  days_open: STORE_HOURS.days,
  opens_at: STORE_HOURS.opens,
  closes_at: STORE_HOURS.closes,
  closed_message: null,
};

const STORE_UTC_OFFSET_MS = STORE_HOURS.utcOffsetMinutes * 60 * 1000;

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

@Injectable({ providedIn: 'root' })
export class StoreHoursService {
  private settings$ = new ReplaySubject<StoreSettings>(1);

  constructor() {
    this.settings$.next(STORE_SETTINGS);
  }

  isOpen(): Observable<boolean> {
    return this.settings$.pipe(
      map(settings => {
        if (settings.holiday_mode) return false;

        // Shift the current instant to the store's wall clock and read it with UTC getters,
        // so the result does not depend on the device's time zone.
        const storeTime = new Date(Date.now() + STORE_UTC_OFFSET_MS);
        if (!settings.days_open.includes(storeTime.getUTCDay())) return false;

        const currentMinutes = storeTime.getUTCHours() * 60 + storeTime.getUTCMinutes();
        return currentMinutes >= toMinutes(settings.opens_at) && currentMinutes < toMinutes(settings.closes_at);
      })
    );
  }

  getClosedMessage(): Observable<string | null> {
    return this.settings$.pipe(map(s => s.closed_message));
  }
}
