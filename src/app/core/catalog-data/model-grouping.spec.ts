import { Product } from '../models/product.model';
import { groupByModel, isHiddenTestProduct, splitName } from './model-grouping';

export function makeProduct(id: number, name: string, extra: Partial<Product> = {}): Product {
  return {
    id,
    categoryId: 2,
    name,
    description: null,
    price: 100,
    stock: 1,
    isActive: true,
    imageUrl: null,
    images: [],
    flavor: null,
    nicotineMg: null,
    productType: null,
    featured: false,
    ...extra,
  };
}

describe('model grouping (spec 09, 4.1)', () => {
  it('the variant is the last parentheses at the end of the name', () => {
    expect(splitName('Life Pod SK (Monster Drink)')).toEqual({ model: 'Life Pod SK', variant: 'Monster Drink' });
    expect(splitName('Maxbar Jupiter By Vapengin 20000 Puffs (Grape Ice/ Watermelon Ice)')).toEqual({
      model: 'Maxbar Jupiter By Vapengin 20000 Puffs',
      variant: 'Grape Ice/ Watermelon Ice',
    });
    expect(splitName('Kit (Viejo) Modelo (Uva)')).toEqual({ model: 'Kit (Viejo) Modelo', variant: 'Uva' });
  });

  it('a name without final parentheses is a model with no variants', () => {
    expect(splitName('Batería Life Pod Eco II')).toEqual({ model: 'Batería Life Pod Eco II', variant: null });
    expect(splitName('Modelo (Uva) extra')).toEqual({ model: 'Modelo (Uva) extra', variant: null });
    expect(splitName('Modelo ()')).toEqual({ model: 'Modelo', variant: null });
    expect(splitName('  Doble   espacio  (Uva) ')).toEqual({ model: 'Doble espacio', variant: 'Uva' });
  });

  it('hides the two test products by exact name, in any case', () => {
    expect(isHiddenTestProduct('Producto Prueba')).toBeTrue();
    expect(isHiddenTestProduct('producto prueba 2')).toBeTrue();
    expect(isHiddenTestProduct('PRODUCTO PRUEBA')).toBeTrue();
    expect(isHiddenTestProduct('Producto Prueba de sabores')).toBeFalse();
  });

  it('groups variants by model, ordered by producto_id, with "Desde" price and availability', () => {
    const models = groupByModel([
      makeProduct(487, 'Sal Hypnos 30ml 35mg (Scandalo)', { price: 145, stock: 0 }),
      makeProduct(75, 'Life Pod SK (Monster Drink)', { price: 225, stock: 0 }),
      makeProduct(486, 'Sal Hypnos 30ml 35mg (Grape)', { price: 135, stock: 0, featured: true }),
      makeProduct(36, 'Batería Life Pod Eco II', { price: 185 }),
      makeProduct(76, 'life pod  sk (Blue Raspberry Frost)', { price: 225, stock: 2 }),
    ]);
    expect(models.map(m => m.name)).toEqual(['Batería Life Pod Eco II', 'Life Pod SK', 'Sal Hypnos 30ml 35mg']);
    const [battery, sk, hypnos] = models;
    expect(battery.variants.length).toBe(1);
    expect(sk.variants.map(v => v.id)).toEqual([75, 76]);
    expect(sk.available).toBeTrue();
    expect(hypnos.available).toBeFalse();
    expect(hypnos.minPrice).toBe(135);
    expect(hypnos.maxPrice).toBe(145);
    expect(hypnos.featured).toBeTrue();
    expect(hypnos.variants.map(v => v.id)).toEqual([486, 487]);
  });
});
