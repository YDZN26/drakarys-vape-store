import { Injectable } from '@angular/core';
import { Observable, ReplaySubject, map } from 'rxjs';
import { StoreSettings } from '../models/store-settings.model';

// Real store hours: Monday to Saturday, 10:30 to 21:00. Closed on Sundays.
const STORE_SETTINGS: StoreSettings = {
  id: 1,
  holiday_mode: false,
  days_open: [1, 2, 3, 4, 5, 6],
  opens_at: '10:30',
  closes_at: '21:00',
  closed_message: null,
};

/** Bolivia is UTC−4 all year (no daylight saving time). */
const BOLIVIA_UTC_OFFSET_MS = -4 * 60 * 60 * 1000;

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

        // Shift the current instant to Bolivia's wall clock and read it with UTC getters,
        // so the result does not depend on the device's time zone.
        const bolivia = new Date(Date.now() + BOLIVIA_UTC_OFFSET_MS);
        if (!settings.days_open.includes(bolivia.getUTCDay())) return false;

        const currentMinutes = bolivia.getUTCHours() * 60 + bolivia.getUTCMinutes();
        return currentMinutes >= toMinutes(settings.opens_at) && currentMinutes < toMinutes(settings.closes_at);
      })
    );
  }

  getClosedMessage(): Observable<string | null> {
    return this.settings$.pipe(map(s => s.closed_message));
  }
}
