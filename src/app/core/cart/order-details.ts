// Name and delivery of the order (spec 09, 4.7). They live only in sessionStorage: they
// survive a reload (and a WhatsApp opened in the same tab) and are gone when the tab is
// closed. Never in the database, in localStorage, in the address or in analytics.

import { StorageLike } from './cart-storage';

export type Delivery = 'pickup' | 'delivery';

export interface OrderDetails {
  name: string;
  delivery: Delivery;
  zone: string;
}

export const NAME_MAX = 40;
export const ZONE_MAX = 120;
export const ORDER_DETAILS_KEY = 'drakarys_order_details';

export const EMPTY_DETAILS: OrderDetails = { name: '', delivery: 'pickup', zone: '' };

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
      zone: typeof value.zone === 'string' ? value.zone.slice(0, ZONE_MAX) : '',
    };
  } catch {
    return EMPTY_DETAILS;
  }
}

export function saveDetails(storage: StorageLike | null, details: OrderDetails): void {
  try {
    storage?.setItem(ORDER_DETAILS_KEY, JSON.stringify(details));
  } catch {
    // Private mode or full storage: the details stay on screen only.
  }
}
