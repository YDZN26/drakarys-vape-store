import { TestBed } from '@angular/core/testing';
import { StoreHoursService, isStoreOpen } from './store-hours.service';
import { hoursText } from './store-closed-notice.component';

// Store hours: Monday–Saturday 10:30–21:00, Bolivia time (UTC−4). Closed on Sundays.
// Instants are built in UTC so the tests do not depend on the machine's time zone:
// Bolivia hh:mm = UTC (hh + 4):mm. 2024-01-15 is a Monday, 2024-01-14 a Sunday.
const boliviaTime = (day: number, hours: number, minutes: number): Date => new Date(Date.UTC(2024, 0, day, hours + 4, minutes));

describe('store hours (spec 09, 9.61)', () => {
  it('Monday: closed at 10:29, open at 10:30 and 20:59, closed at 21:00', () => {
    expect(isStoreOpen(boliviaTime(15, 10, 29))).toBeFalse();
    expect(isStoreOpen(boliviaTime(15, 10, 30))).toBeTrue();
    expect(isStoreOpen(boliviaTime(15, 20, 59))).toBeTrue();
    expect(isStoreOpen(boliviaTime(15, 21, 0))).toBeFalse();
  });

  it('closed all Sunday', () => {
    expect(isStoreOpen(boliviaTime(14, 12, 0))).toBeFalse();
  });

  it('Saturday 23:00 in Bolivia is already Sunday in UTC: still Saturday for the store, and closed', () => {
    expect(isStoreOpen(boliviaTime(20, 20, 0))).toBeTrue();
    expect(isStoreOpen(boliviaTime(20, 23, 0))).toBeFalse();
  });

  it('checks again every minute', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(boliviaTime(15, 10, 29));
      TestBed.configureTestingModule({});
      const service = TestBed.inject(StoreHoursService);
      expect(service.open()).toBeFalse();
      jasmine.clock().tick(60_000);
      expect(service.open()).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('the hours text comes from store-info (the English one ends in "p.m.": no second period)', () => {
    expect(hoursText('es')).toBe('de lunes a sábado, de 10:30 a 21:00');
    expect(hoursText('en')).toBe('Monday to Saturday, 10:30 a.m. to 9:00 p.m.');
    expect(hoursText('es', { days: [1, 3, 5], opens: '09:00', closes: '18:30', utcOffsetMinutes: -240 })).toBe(
      'lunes, miércoles y viernes, de 09:00 a 18:30',
    );
  });
});
