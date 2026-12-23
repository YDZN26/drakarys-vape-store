import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { StoreHoursService } from './store-hours.service';

// Store hours: Monday–Saturday 10:30–21:00, Bolivia time (UTC−4). Closed on Sundays.
// Instants are built in UTC so the tests do not depend on the machine's time zone:
// Bolivia hh:mm = UTC (hh + 4):mm. 2024-01-15 is a Monday, 2024-01-14 a Sunday.
const boliviaTime = (day: number, hours: number, minutes: number): Date =>
  new Date(Date.UTC(2024, 0, day, hours + 4, minutes));

describe('StoreHoursService', () => {
  let service: StoreHoursService;

  const isOpenAt = async (instant: Date): Promise<boolean> => {
    jasmine.clock().mockDate(instant);
    return firstValueFrom(service.isOpen());
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [StoreHoursService] });
    service = TestBed.inject(StoreHoursService);
    jasmine.clock().install();
  });

  afterEach(() => {
    jasmine.clock().uninstall();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('is closed at 10:29 on a weekday', async () => {
    expect(await isOpenAt(boliviaTime(15, 10, 29))).toBeFalse();
  });

  it('opens at 10:30 on a weekday', async () => {
    expect(await isOpenAt(boliviaTime(15, 10, 30))).toBeTrue();
  });

  it('is still open at 20:59', async () => {
    expect(await isOpenAt(boliviaTime(15, 20, 59))).toBeTrue();
  });

  it('is closed at 21:00', async () => {
    expect(await isOpenAt(boliviaTime(15, 21, 0))).toBeFalse();
  });

  it('is open on Saturday at 12:00', async () => {
    expect(await isOpenAt(boliviaTime(20, 12, 0))).toBeTrue();
  });

  it('is closed all day on Sunday', async () => {
    expect(await isOpenAt(boliviaTime(14, 12, 0))).toBeFalse();
    expect(await isOpenAt(boliviaTime(14, 10, 30))).toBeFalse();
  });

  it('uses Bolivia time even if the device is in another time zone', async () => {
    // Monday 11:00 in Bolivia is already Tuesday 00:00 for a device in Tokyo (UTC+9),
    // and Monday 16:00 in Madrid (UTC+1). Fake the device's local clock as Tokyo:
    spyOn(Date.prototype, 'getDay').and.returnValue(2);
    spyOn(Date.prototype, 'getHours').and.returnValue(0);
    spyOn(Date.prototype, 'getMinutes').and.returnValue(0);
    expect(await isOpenAt(boliviaTime(15, 11, 0))).toBeTrue();

    // Sunday 11:00 in Bolivia is Monday 00:00 in Tokyo: still closed (it is Sunday in the store).
    expect(await isOpenAt(boliviaTime(14, 11, 0))).toBeFalse();
  });

  it('getClosedMessage emits null when no custom message is set', async () => {
    const message = await firstValueFrom(service.getClosedMessage());
    expect(message).toBeNull();
  });
});
