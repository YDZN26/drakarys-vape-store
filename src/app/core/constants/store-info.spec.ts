import { environment } from '../../../environments/environment';
import {
  STORE_ADDRESS,
  STORE_HOURS,
  STORE_MAPS_URL,
  whatsappDigits,
  whatsappDisplay,
  whatsappUrl,
} from './store-info';

describe('store info', () => {
  it('has the real store hours: Monday to Saturday, 10:30 to 21:00, Bolivia time', () => {
    expect(STORE_HOURS.days).toEqual([1, 2, 3, 4, 5, 6]);
    expect(STORE_HOURS.opens).toBe('10:30');
    expect(STORE_HOURS.closes).toBe('21:00');
    expect(STORE_HOURS.utcOffsetMinutes).toBe(-240);
  });

  it('has the address and the Maps link from the spec', () => {
    expect(STORE_ADDRESS).toBe('Shopping Center, Calle Junín #558, Ambiente 6, Sucre');
    expect(STORE_MAPS_URL).toBe('https://maps.app.goo.gl/3bfp2tCUpGZ9nkjq8');
  });

  it('formats the WhatsApp number for display without the country code', () => {
    expect(whatsappDisplay('59174962405')).toBe('7496 2405');
    expect(whatsappDisplay('+591 7496-2405')).toBe('7496 2405');
    expect(whatsappDisplay('74962405')).toBe('7496 2405');
  });

  it('builds wa.me links from the digits only', () => {
    expect(whatsappDigits('+591 7496-2405')).toBe('59174962405');
    expect(whatsappUrl(undefined, '59174962405')).toBe('https://wa.me/59174962405');
    expect(whatsappUrl('Hola, ¿tienen uva?', '59174962405'))
      .toBe('https://wa.me/59174962405?text=Hola%2C%20%C2%BFtienen%20uva%3F');
  });

  it('reads the number from the environment by default (never hard-coded)', () => {
    expect(whatsappDigits()).toBe(environment.whatsappNumber.replace(/\D/g, ''));
  });
});
