import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CART_AFTER_SEND_MS, CART_IDLE_MS, CART_TIMES_KEY } from './cart-expiry';
import { CART_KEY, OLD_CART_KEY } from './cart-storage';
import { BATTERY_DISMISSED_KEY, CartService } from './cart.service';
import { ORDER_DETAILS_KEY } from './order-details';
import { ORDER_OPENED_KEY } from './whatsapp-send';

describe('CartService', () => {
  let saved: Record<string, string | null>;

  const create = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(CartService);
  };

  beforeEach(() => {
    saved = {
      [CART_KEY]: localStorage.getItem(CART_KEY),
      [OLD_CART_KEY]: localStorage.getItem(OLD_CART_KEY),
      [CART_TIMES_KEY]: localStorage.getItem(CART_TIMES_KEY),
    };
    localStorage.removeItem(CART_KEY);
    localStorage.removeItem(OLD_CART_KEY);
    localStorage.removeItem(CART_TIMES_KEY);
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  });

  it('keeps only productId and quantity in drakarys_cart_v2', () => {
    const cart = create();
    cart.add(36, 2, 10);
    expect(JSON.parse(localStorage.getItem(CART_KEY)!)).toEqual([{ productId: 36, quantity: 2 }]);
  });

  it('never adds above the stock, and says how many it added', () => {
    const cart = create();
    expect(cart.add(36, 3, 5)).toBe(3);
    expect(cart.add(36, 4, 5)).toBe(2);
    expect(cart.add(36, 1, 5)).toBe(0);
    expect(cart.quantityOf(36)).toBe(5);
  });

  it('changes and removes quantities; the header count follows', async () => {
    const cart = create();
    cart.add(36, 2, 10);
    cart.add(37, 1, 10);
    expect(await firstValueFrom(cart.totalItemCount$)).toBe(3);
    cart.setQuantity(36, 1);
    cart.remove(37);
    expect(cart.lines()).toEqual([{ productId: 36, quantity: 1 }]);
    cart.setQuantity(36, 0);
    expect(cart.lines()).toEqual([]);
  });

  it('converts the old cart once, and only then removes its key', () => {
    localStorage.setItem(OLD_CART_KEY, JSON.stringify([{ product: { id: 36, name: 'Batería', price: 185 }, quantity: 2 }]));
    const cart = create();
    expect(cart.lines()).toEqual([{ productId: 36, quantity: 2 }]);
    expect(localStorage.getItem(OLD_CART_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(CART_KEY)!)).toEqual([{ productId: 36, quantity: 2 }]);
  });

  it('a damaged cart never breaks the page', () => {
    localStorage.setItem(OLD_CART_KEY, '{not json');
    expect(create().lines()).toEqual([]);
    expect(localStorage.getItem(OLD_CART_KEY)).toBe('{not json');
    localStorage.setItem(CART_KEY, '[{"productId":"x"},{"productId":5,"quantity":2}]');
    expect(create().lines()).toEqual([{ productId: 5, quantity: 2 }]);
  });

  // ── Removing a product (9.82) ───────────────────────────────────────────────

  it('remove takes the whole line, whatever the quantity; restore puts it back in its place', () => {
    const cart = create();
    cart.add(36, 1, 10);
    cart.add(151, 5, 10);
    cart.add(37, 1, 10);
    const removed = cart.remove(151)!;
    expect(removed).toEqual({ line: { productId: 151, quantity: 5 }, index: 1 });
    expect(cart.totalItemCount()).toBe(2);
    expect(cart.restore(removed, 10)).toBe(5);
    expect(cart.lines().map(l => l.productId)).toEqual([36, 151, 37]);
    expect(cart.remove(999)).toBeNull();
  });

  it('restore respects the current stock, and adds nothing without stock or twice', () => {
    const cart = create();
    cart.add(151, 5, 10);
    const removed = cart.remove(151)!;
    expect(cart.restore(removed, 0)).toBe(0);
    expect(cart.lines()).toEqual([]);
    expect(cart.restore(removed, 2)).toBe(2);
    expect(cart.restore(removed, 2)).toBe(0);
    expect(cart.lines()).toEqual([{ productId: 151, quantity: 2 }]);
  });

  // ── Emptied after a while, with a simulated clock (9.82) ────────────────────

  describe('emptied after a while', () => {
    const START = Date.UTC(2026, 11, 28, 12);
    let now: number;
    const times = () => JSON.parse(localStorage.getItem(CART_TIMES_KEY) ?? 'null');
    const withClock = () => {
      const cart = create();
      spyOn(cart as unknown as { now: () => number }, 'now').and.callFake(() => now);
      return cart;
    };
    /** A cart saved before, then the page opened again at `now`. */
    const reopen = () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({});
      jasmine.clock().mockDate(new Date(now));
      return TestBed.inject(CartService);
    };

    beforeEach(() => {
      now = START;
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(now));
      sessionStorage.setItem(ORDER_DETAILS_KEY, JSON.stringify({ name: 'Ana', delivery: 'delivery', zone: 'Centro', gps: null, locationFrom: null }));
    });

    afterEach(() => {
      jasmine.clock().uninstall();
      sessionStorage.removeItem(ORDER_DETAILS_KEY);
      sessionStorage.removeItem(ORDER_OPENED_KEY);
      sessionStorage.removeItem(BATTERY_DISMISSED_KEY);
    });

    it('both times live in one place: 24 hours and 2 hours', () => {
      expect(CART_IDLE_MS).toBe(24 * 3_600_000);
      expect(CART_AFTER_SEND_MS).toBe(2 * 3_600_000);
    });

    it('keeps only the two dates: no names, products or personal data', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      cart.markSent();
      expect(Object.keys(times()).sort()).toEqual(['changedAt', 'sentAt']);
      expect(localStorage.getItem(CART_TIMES_KEY)).not.toContain('Ana');
    });

    it('24 hours after the last change: kept 1 ms before, emptied right after', () => {
      const cart = withClock();
      cart.add(36, 2, 10);
      now = START + CART_IDLE_MS - 1;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(2);
      now = START + CART_IDLE_MS;
      cart.checkExpiry();
      expect(cart.lines()).toEqual([]);
      expect(cart.totalItemCount()).toBe(0);
      expect(cart.expiredNotice()).toBeTrue();
      expect(localStorage.getItem(CART_KEY)).toBe('[]');
      expect(localStorage.getItem(CART_TIMES_KEY)).toBeNull();
    });

    it('name, delivery and location go with it', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      sessionStorage.setItem(ORDER_OPENED_KEY, '1');
      now = START + CART_IDLE_MS;
      cart.checkExpiry();
      expect(sessionStorage.getItem(ORDER_DETAILS_KEY)).toBeNull();
      expect(sessionStorage.getItem(ORDER_OPENED_KEY)).toBeNull();
    });

    it('a change starts the 24 hours again; looking at the cart does not', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      now = START + 20 * 3_600_000;
      cart.setQuantity(36, 2);
      now = START + 30 * 3_600_000;
      cart.checkExpiry();
      cart.quantityOf(36);
      expect(cart.totalItemCount()).toBe(2);
      now = START + 20 * 3_600_000 + CART_IDLE_MS;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(0);
    });

    it('removing a product is a change too', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      cart.add(37, 1, 10);
      now = START + 23 * 3_600_000;
      cart.remove(37);
      now = START + 25 * 3_600_000;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(1);
    });

    it('a check against the catalog (replace) is not a change of the customer', () => {
      const cart = withClock();
      cart.add(36, 3, 10);
      now = START + 23 * 3_600_000;
      cart.replace([{ productId: 36, quantity: 1 }]);
      now = START + CART_IDLE_MS;
      cart.checkExpiry();
      expect(cart.lines()).toEqual([]);
    });

    it('2 hours after WhatsApp opened: kept 1 ms before, emptied right after', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      now = START + 3_600_000;
      cart.markSent();
      now = START + 3_600_000 + CART_AFTER_SEND_MS - 1;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(1);
      now = START + 3_600_000 + CART_AFTER_SEND_MS;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(0);
    });

    it('a change after sending: the 24 hours count again', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      cart.markSent();
      now = START + 3_600_000;
      cart.add(37, 1, 10);
      now = START + 3 * 3_600_000;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(2);
      expect(times().sentAt).toBeNull();
      now = START + 3_600_000 + CART_IDLE_MS;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(0);
    });

    it('"Ya envié mi pedido, vaciar carrito" still empties it at once', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      cart.markSent();
      cart.clear();
      expect(cart.lines()).toEqual([]);
      expect(localStorage.getItem(CART_TIMES_KEY)).toBeNull();
      expect(cart.expiredNotice()).toBeFalse();
    });

    it('never in the middle of sending; checked again when it ends', async () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      let finish!: () => void;
      const work = cart.holdWhileSending(new Promise<void>(resolve => (finish = resolve)));
      now = START + CART_IDLE_MS + 1;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(1);
      finish();
      await work;
      await Promise.resolve();
      expect(cart.totalItemCount()).toBe(0);
    });

    it('checked on opening the page', () => {
      localStorage.setItem(CART_KEY, JSON.stringify([{ productId: 36, quantity: 1 }]));
      localStorage.setItem(CART_TIMES_KEY, JSON.stringify({ changedAt: START - CART_IDLE_MS, sentAt: null }));
      const cart = reopen();
      expect(cart.lines()).toEqual([]);
      expect(cart.expiredNotice()).toBeTrue();
    });

    it('checked when coming back to the tab and every minute while open', () => {
      const cart = reopen();
      cart.add(36, 1, 10);
      now = START + CART_IDLE_MS;
      jasmine.clock().mockDate(new Date(now));
      const visibility = spyOnProperty(document, 'visibilityState').and.returnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      // Not while the tab is being hidden or left: the notice would be lost.
      expect(cart.totalItemCount()).toBe(1);
      visibility.and.returnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(cart.totalItemCount()).toBe(0);
      expect(cart.expiredNotice()).toBeTrue();

      cart.add(36, 1, 10);
      jasmine.clock().mockDate(new Date(now + CART_IDLE_MS));
      jasmine.clock().tick(60_000);
      expect(cart.totalItemCount()).toBe(0);
    });

    it('a cart without a date (before this version) starts counting at this first visit', () => {
      localStorage.setItem(CART_KEY, JSON.stringify([{ productId: 36, quantity: 1 }]));
      const cart = reopen();
      expect(cart.totalItemCount()).toBe(1);
      expect(times()).toEqual({ changedAt: START, sentAt: null });
      now = START + CART_IDLE_MS;
      jasmine.clock().mockDate(new Date(now));
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(0);
    });

    it('a damaged date never breaks the cart: it counts from now', () => {
      localStorage.setItem(CART_KEY, JSON.stringify([{ productId: 36, quantity: 1 }]));
      for (const bad of ['{not json', '"x"', '{"changedAt":"ayer"}', '{"changedAt":-5}', 'null']) {
        localStorage.setItem(CART_TIMES_KEY, bad);
        const cart = reopen();
        expect(cart.totalItemCount()).toBe(1);
        expect(times()).toEqual({ changedAt: START, sentAt: null });
      }
    });

    it('a future date (clock set wrong) counts from now: never eternal, never emptied by it', () => {
      localStorage.setItem(CART_KEY, JSON.stringify([{ productId: 36, quantity: 1 }]));
      localStorage.setItem(CART_TIMES_KEY, JSON.stringify({ changedAt: START + 365 * CART_IDLE_MS, sentAt: START + 400 * CART_IDLE_MS }));
      const cart = reopen();
      expect(cart.totalItemCount()).toBe(1);
      expect(times()).toEqual({ changedAt: START, sentAt: START });
      now = START + CART_AFTER_SEND_MS;
      jasmine.clock().mockDate(new Date(now));
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(0);
    });

    it('two tabs: emptied in one, the other shows 0 and clears its form', () => {
      const cart = withClock();
      cart.add(36, 2, 10);
      now = START + CART_IDLE_MS;
      // The other tab emptied it: this one gets the storage events.
      localStorage.setItem(CART_KEY, '[]');
      localStorage.removeItem(CART_TIMES_KEY);
      window.dispatchEvent(new StorageEvent('storage', { key: CART_TIMES_KEY, oldValue: 'x', newValue: null }));
      window.dispatchEvent(new StorageEvent('storage', { key: CART_KEY, oldValue: '[]', newValue: '[]' }));
      expect(cart.totalItemCount()).toBe(0);
      expect(sessionStorage.getItem(ORDER_DETAILS_KEY)).toBeNull();
    });

    it('two tabs: a change in one follows in the other and keeps it alive', () => {
      const cart = withClock();
      cart.add(36, 1, 10);
      now = START + 23 * 3_600_000;
      const lines = JSON.stringify([{ productId: 36, quantity: 3 }]);
      localStorage.setItem(CART_KEY, lines);
      localStorage.setItem(CART_TIMES_KEY, JSON.stringify({ changedAt: now, sentAt: null }));
      window.dispatchEvent(new StorageEvent('storage', { key: CART_KEY, newValue: lines }));
      expect(cart.totalItemCount()).toBe(3);
      now = START + 30 * 3_600_000;
      cart.checkExpiry();
      expect(cart.totalItemCount()).toBe(3);
      expect(cart.expiredNotice()).toBeFalse();
    });

    it('an empty cart in this tab never removes the dates of a cart saved meanwhile', () => {
      const cart = withClock();
      localStorage.setItem(CART_KEY, JSON.stringify([{ productId: 36, quantity: 1 }]));
      localStorage.setItem(CART_TIMES_KEY, JSON.stringify({ changedAt: START - 3_600_000, sentAt: null }));
      cart.checkExpiry();
      expect(times()).toEqual({ changedAt: START - 3_600_000, sentAt: null });
      localStorage.setItem(CART_KEY, '[]');
      cart.checkExpiry();
      expect(localStorage.getItem(CART_TIMES_KEY)).toBeNull();
    });
  });
});
