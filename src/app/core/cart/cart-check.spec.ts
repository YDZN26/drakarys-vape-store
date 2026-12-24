import { Product } from '../models/product.model';
import { checkCart } from './cart-check';

const product = (id: number, stock: number, isActive = true): Product => ({
  id, name: `Producto ${id}`, price: 100, stock, isActive, categoryId: 2, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});

describe('checkCart (spec 09, 9.56)', () => {
  it('keeps what is fine and says nothing', () => {
    const result = checkCart([{ productId: 1, quantity: 2 }], [product(1, 5)]);
    expect(result).toEqual(jasmine.objectContaining({ lines: [{ productId: 1, quantity: 2 }], notices: [], changed: false }));
  });

  it('removes a product that is no longer active, and says so', () => {
    const result = checkCart([{ productId: 1, quantity: 1 }, { productId: 2, quantity: 1 }], [product(1, 5)]);
    expect(result.lines).toEqual([{ productId: 1, quantity: 1 }]);
    expect(result.notices).toEqual([{ kind: 'removed', productId: 2 }]);
    expect(result.changed).toBeTrue();
  });

  it('lowers a quantity above the stock, and says so', () => {
    const result = checkCart([{ productId: 1, quantity: 7 }], [product(1, 3)]);
    expect(result.lines).toEqual([{ productId: 1, quantity: 3 }]);
    expect(result.notices).toEqual([{ kind: 'reduced', productId: 1, name: 'Producto 1', quantity: 3 }]);
  });

  it('keeps a sold-out product marked (it cannot be sent), and says so', () => {
    const result = checkCart([{ productId: 1, quantity: 1 }], [product(1, 0)]);
    expect(result.lines).toEqual([{ productId: 1, quantity: 1 }]);
    expect(result.checked[0].soldOut).toBeTrue();
    expect(result.notices).toEqual([{ kind: 'soldOut', productId: 1, name: 'Producto 1' }]);
    expect(result.changed).toBeFalse();
  });
});
