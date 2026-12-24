import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CART_KEY, OLD_CART_KEY } from './cart-storage';
import { CartService } from './cart.service';

describe('CartService', () => {
  let saved: Record<string, string | null>;

  const create = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(CartService);
  };

  beforeEach(() => {
    saved = { [CART_KEY]: localStorage.getItem(CART_KEY), [OLD_CART_KEY]: localStorage.getItem(OLD_CART_KEY) };
    localStorage.removeItem(CART_KEY);
    localStorage.removeItem(OLD_CART_KEY);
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
});
