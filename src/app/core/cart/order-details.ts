// Name, delivery and location of the order (spec 09, 4.7). They live only in sessionStorage: they
// survive a reload (and a WhatsApp opened in the same tab) and are gone when the tab is
// closed. Never in the database, in localStorage, in the address or in analytics.

import { StorageLike } from './cart-storage';
import { GpsPosition, LocationSource, MAP_LINK_MAX, gpsLink, splitZone } from './order-location';

export type Delivery = 'pickup' | 'delivery';

export interface OrderDetails {
  name: string;
  delivery: Delivery;
  /** What the customer typed, a pasted Google Maps link included. */
  zone: string;
  /** "Usar mi ubicación actual". */
  gps: GpsPosition | null;
  /** Which location the customer set last: that one is sent. */
  locationFrom: LocationSource | null;
}

export const NAME_MAX = 40;
export const ZONE_MAX = 120;
/** The field also takes a Google Maps link, which is never cut. */
export const ZONE_INPUT_MAX = ZONE_MAX + MAP_LINK_MAX + 1;
export const ORDER_DETAILS_KEY = 'drakarys_order_details';

export const EMPTY_DETAILS: OrderDetails = { name: '', delivery: 'pickup', zone: '', gps: null, locationFrom: null };

export interface ChosenLocation {
  source: LocationSource;
  url: string;
  /** Only for the current position. */
  accuracy: number | null;
}

/** The location that is sent: the last one set, and only with delivery. */
export function chosenLocation(details: OrderDetails): ChosenLocation | null {
  if (details.delivery !== 'delivery') return null;
  const link = splitZone(details.zone).link;
  const gps = details.gps ? { source: 'gps' as const, url: gpsLink(details.gps), accuracy: details.gps.accuracy } : null;
  const pasted = link ? { source: 'link' as const, url: link, accuracy: null } : null;
  return details.locationFrom === 'link' ? (pasted ?? gps) : (gps ?? pasted);
}

/**
 * Customer text for the message: without `*`, `_`, `~`, backticks, line breaks or control
 * characters (they would break the WhatsApp format), spaces joined, cut to `max`.
 */
export function cleanCustomerText(text: string, max: number): string {
  return Array.from(
    text
      .replace(/[*_~`]/g, ' ')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, max)
    .join('')
    .trim();
}

export function loadDetails(storage: StorageLike | null): OrderDetails {
  try {
    const raw = storage?.getItem(ORDER_DETAILS_KEY);
    if (!raw) return EMPTY_DETAILS;
    const value = JSON.parse(raw) as Partial<OrderDetails>;
    return {
      name: typeof value.name === 'string' ? value.name.slice(0, NAME_MAX) : '',
      // 'moto' is the name of phase 5, still possible in an open tab.
      delivery: (value.delivery as string) === 'delivery' || (value.delivery as string) === 'moto' ? 'delivery' : 'pickup',
      zone: typeof value.zone === 'string' ? value.zone.slice(0, ZONE_INPUT_MAX) : '',
      gps: validGps(value.gps),
      locationFrom: value.locationFrom === 'gps' || value.locationFrom === 'link' ? value.locationFrom : null,
    };
  } catch {
    return EMPTY_DETAILS;
  }
}

function validGps(value: unknown): GpsPosition | null {
  const p = value as Partial<GpsPosition> | null;
  if (!p || typeof p !== 'object') return null;
  const ok = (n: unknown, max: number) => typeof n === 'number' && isFinite(n) && Math.abs(n) <= max;
  return ok(p.lat, 90) && ok(p.lng, 180) && ok(p.accuracy, 1e7) ? { lat: p.lat!, lng: p.lng!, accuracy: p.accuracy! } : null;
}

export function saveDetails(storage: StorageLike | null, details: OrderDetails): void {
  try {
    const empty = JSON.stringify(details) === JSON.stringify(EMPTY_DETAILS);
    // Nothing typed: nothing kept.
    if (empty) storage?.removeItem(ORDER_DETAILS_KEY);
    else storage?.setItem(ORDER_DETAILS_KEY, JSON.stringify(details));
  } catch {
    // Private mode or full storage: the details stay on screen only.
  }
}
