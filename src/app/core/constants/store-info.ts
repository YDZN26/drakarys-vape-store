import { environment } from '../../../environments/environment';

/**
 * Store data in one place (spec 09, section 9). The WhatsApp number lives only in
 * the WHATSAPP_NUMBER environment variable; everything shown is derived from it.
 */

export interface StoreHours {
  /** Days open, 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** Opening and closing time in the store's local time, "HH:mm". */
  opens: string;
  closes: string;
  /** Store time zone offset from UTC in minutes. Bolivia is UTC−4 all year. */
  utcOffsetMinutes: number;
}

export const STORE_HOURS: StoreHours = {
  days: [1, 2, 3, 4, 5, 6],
  opens: '10:30',
  closes: '21:00',
  utcOffsetMinutes: -240,
};

/** "21:00" → "9:00 p.m.": every English text shows the hours this way. */
export function englishTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}

export const STORE_STREET = 'Shopping Center, Calle Junín #558, Ambiente 6';
export const STORE_ADDRESS = `${STORE_STREET}, Sucre`;
export const STORE_CITY = 'Sucre, Bolivia';
export const STORE_MAPS_URL = 'https://maps.app.goo.gl/3bfp2tCUpGZ9nkjq8';
/**
 * The pin that STORE_MAPS_URL opens ("Drakarys Vape Store" on Google Maps, checked on
 * 24 Dec 2026). The map on /store uses it, so both show the same place.
 */
export const STORE_MAP_PIN = { lat: -19.0460561, lng: -65.2601491 };

/** Google map to embed, without an API key, centered on the store pin. */
export function storeMapEmbedUrl(lang: 'es' | 'en'): string {
  return `https://maps.google.com/maps?q=${STORE_MAP_PIN.lat},${STORE_MAP_PIN.lng}&z=17&hl=${lang}&output=embed`;
}
export const STORE_INSTAGRAM_URL = 'https://www.instagram.com/drakarysvapestor/';
export const STORE_FACEBOOK_URL = 'https://www.facebook.com/DrakarysVapeNation?locale=es_LA';

const BOLIVIA_COUNTRY_CODE = '591';

/** Digits only, as used by wa.me (country code included). */
export function whatsappDigits(raw: string = environment.whatsappNumber): string {
  return (raw ?? '').replace(/\D/g, '');
}

/**
 * "59174962405" → "7496 2405" (local number in groups of four).
 * The groups are joined with a no-break space so the number never splits across lines.
 */
export function whatsappDisplay(raw: string = environment.whatsappNumber): string {
  const digits = whatsappDigits(raw);
  const local = digits.startsWith(BOLIVIA_COUNTRY_CODE) && digits.length > 8
    ? digits.slice(BOLIVIA_COUNTRY_CODE.length)
    : digits;
  return local.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** wa.me link, optionally with a pre-filled message. */
export function whatsappUrl(message?: string, raw: string = environment.whatsappNumber): string {
  const base = `https://wa.me/${whatsappDigits(raw)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
