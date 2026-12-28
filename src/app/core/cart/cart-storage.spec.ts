import { CART_KEY, OLD_CART_KEY, StorageLike, loadCart, parseCart, parseOldCart, saveCart } from './cart-storage';

function memory(initial: Record<string, string> = {}, failOnSet = false): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => {
      if (failOnSet) throw new Error('QuotaExceededError');
      data[key] = value;
    },
    removeItem: key => delete data[key],
  };
}

describe('cart storage (spec 09, 9.56)', () => {
  it('reads valid lines, merges repeated products and ignores damaged ones', () => {
    expect(parseCart('[{"productId":1,"quantity":2},{"productId":1,"quantity":1},{"productId":-3,"quantity":1},null]')).toEqual([
      { productId: 1, quantity: 3 },
    ]);
    expect(parseCart('nonsense')).toEqual([]);
    expect(parseCart(null)).toBeNull();
  });

  it('converts the old cart ({ product, quantity })', () => {
    expect(parseOldCart('[{"product":{"id":36},"quantity":2},{"product":{},"quantity":1}]')).toEqual([{ productId: 36, quantity: 2 }]);
    expect(parseOldCart('{broken')).toBeNull();
  });

  it('removes the old key only after the new cart was saved', () => {
    const ok = memory({ [OLD_CART_KEY]: '[{"product":{"id":36},"quantity":2}]' });
    expect(loadCart(ok)).toEqual([{ productId: 36, quantity: 2 }]);
    expect(ok.data[OLD_CART_KEY]).toBeUndefined();
    expect(ok.data[CART_KEY]).toBe('[{"productId":36,"quantity":2}]');

    const full = memory({ [OLD_CART_KEY]: '[{"product":{"id":36},"quantity":2}]' }, true);
    expect(loadCart(full)).toEqual([{ productId: 36, quantity: 2 }]);
    expect(full.data[OLD_CART_KEY]).toBeDefined();
  });

  it('the new cart wins over the old one', () => {
    const both = memory({ [CART_KEY]: '[{"productId":5,"quantity":1}]', [OLD_CART_KEY]: '[{"product":{"id":36},"quantity":2}]' });
    expect(loadCart(both)).toEqual([{ productId: 5, quantity: 1 }]);
  });

  it('saving fails quietly when the browser does not allow it', () => {
    expect(saveCart(memory({}, true), [{ productId: 1, quantity: 1 }])).toBeFalse();
    expect(saveCart(null, [])).toBeFalse();
    expect(loadCart(null)).toEqual([]);
  });
});
