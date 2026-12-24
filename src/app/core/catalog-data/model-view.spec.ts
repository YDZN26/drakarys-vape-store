import { Product } from '../models/product.model';
import { BasePrice } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { groupByModel } from './model-grouping';
import { ModelPricing, buildModelViews, kitCanBeBuilt, kitPartnerOf } from './model-view';

function product(id: number, name: string, price: number, stock = 5, extra: Partial<Product> = {}): Product {
  return {
    id, categoryId: 2, name, description: null, price, stock, isActive: true, imageUrl: null, images: [],
    flavor: null, nicotineMg: null, productType: null, featured: false, ...extra,
  };
}

const list = (p: Product): BasePrice => ({ price: p.price, listPrice: p.price, promotionId: null });

function pricingFor(products: Product[], promo: Record<number, number> = {}, kits: Promotion[] = []): ModelPricing {
  return {
    prices: new Map(products.map(p => [p.id, promo[p.id] ? { price: promo[p.id], listPrice: p.price, promotionId: 9 } : list(p)])),
    kits,
  };
}

function kit(id: number, price: number, groups: number[][], quantity = 1): Promotion {
  return {
    id, name: `Kit ${id}`, kind: 'kit', kitPrice: price, mode: null, value: null, start: new Date(0), end: null, active: true,
    groups: groups.map((ids, i) => ({ id: id * 10 + i, name: `G${i}`, quantity, order: i + 1, productIds: ids })), productIds: [],
  };
}

const view = (products: Product[], pricing: ModelPricing) => buildModelViews(groupByModel(products), pricing, products);

describe('model view (catalog card)', () => {
  it('one price: no "Desde"; the card opens the cheapest available variant', () => {
    const ps = [product(10, 'Waka Pocket 6000 Puffs (Cereza)', 175), product(11, 'Waka Pocket 6000 Puffs (Menta)', 175, 0)];
    const [m] = view(ps, pricingFor(ps));
    expect(m).toEqual(jasmine.objectContaining({ price: 175, from: false, was: null, productId: 10, available: true, variantCount: 1 }));
    expect(m.brand).toBe('Waka');
    expect(m.duration).toBe(6000);
    expect(m.variantWord).toBe('flavors');
  });

  it('"Desde" only when the AVAILABLE variants have different prices', () => {
    const ps = [
      product(1, 'Sal Migo 30ml 35mg (Mango)', 135),
      product(2, 'Sal Migo 30ml 35mg (Mint)', 115),
      product(3, 'Sal Hypnos 30ml 35mg (Grape)', 135),
      product(4, 'Sal Hypnos 30ml 35mg (Scandalo)', 145, 0),
    ];
    const [migo, hypnos] = view(ps, pricingFor(ps));
    expect([migo.from, migo.price, migo.productId]).toEqual([true, 115, 2]);
    expect([hypnos.from, hypnos.price]).toEqual([false, 135]);
  });

  it('every available variant on the same promotion: crossed-out list price', () => {
    const ps = [product(147, 'Maxbar Jupiter 20000 Puffs (Grape Ice)', 285), product(148, 'Maxbar Jupiter 20000 Puffs (Cool Mint)', 285)];
    const [m] = view(ps, pricingFor(ps, { 147: 199, 148: 199 }));
    expect(m).toEqual(jasmine.objectContaining({ price: 199, was: 285, from: false, partialPromotion: false, onPromotion: true }));
  });

  it('only some variants on promotion: "Desde", never a crossed-out price for all', () => {
    const ps = [product(1, 'Modelo X (Uva)', 285), product(2, 'Modelo X (Menta)', 285)];
    const [m] = view(ps, pricingFor(ps, { 1: 199 }));
    expect(m).toEqual(jasmine.objectContaining({ price: 199, from: true, was: null, partialPromotion: true, productId: 1 }));
  });

  it('a sold-out model counts all its variants and opens the first', () => {
    const ps = [product(5, 'Life Pod SK (Tropical)', 225, 0), product(6, 'Life Pod SK (Love 66)', 225, 0)];
    const [m] = view(ps, pricingFor(ps));
    expect(m).toEqual(jasmine.objectContaining({ available: false, productId: 5, variantCount: 2 }));
  });

  it('kit notice only when the kit can be built with products in stock in every group', () => {
    const ps = [product(36, 'Batería Life Pod Eco II', 185), product(37, 'Cartucho Life Pod Eco II 10000 Puffs (Menthol)', 185, 0)];
    const k = kit(3, 335, [[36], [37]]);
    expect(view(ps, pricingFor(ps, {}, [k]))[0].kit).toBeNull();
    const restocked = [ps[0], { ...ps[1], stock: 2 }];
    // Groups named "G0", "G1": not recognized, so the notice says only "En kit".
    expect(view(restocked, pricingFor(restocked, {}, [k]))[0].kit).toEqual({ promotionId: 3, name: 'Kit 3', price: 335, with: null });
    expect(kitCanBeBuilt(kit(4, 100, [[36]], 13), new Map([[36, 12]]))).toBeFalse();
  });

  it('the kit notice names the other piece, and shows the cheapest kit when there are several', () => {
    const ps = [product(36, 'Batería Life Pod Eco II', 185), product(37, 'Cartucho Life Pod Eco II 10000 Puffs (Menthol)', 185)];
    const named = (id: number, price: number): Promotion => {
      const k = kit(id, price, [[36], [37]]);
      k.groups[0].name = 'Bateria Life Pod Eco II';
      k.groups[1].name = 'Cartucho Life Pod Eco II 10000 Puffs';
      return k;
    };
    const [battery, cartridge] = view(ps, pricingFor(ps, {}, [named(3, 335), named(9, 320)]));
    expect(battery.kit).toEqual({ promotionId: 9, name: 'Kit 9', price: 320, with: 'cartridge' });
    expect(cartridge.kit).toEqual({ promotionId: 9, name: 'Kit 9', price: 320, with: 'battery' });
    expect(kitPartnerOf('Batería Life Pod Eco III + Adaptador Eco II')).toBe('battery');
    expect(kitPartnerOf('Adaptador')).toBeNull();
  });

  it('without promotions (reading failed): list prices, no promotion, no kit', () => {
    const ps = [product(36, 'Batería Life Pod Eco II', 185), product(37, 'Cartucho Life Pod Eco II 10000 Puffs (Menthol)', 185)];
    const views = view(ps, { prices: null, kits: [kit(3, 335, [[36], [37]])] });
    expect(views.map(v => [v.price, v.onPromotion, v.kit])).toEqual([[185, false, null], [185, false, null]]);
  });

  it('says flavors, colors or options depending on the product', () => {
    const ps = [
      product(1, 'Batería Waka Creator (Negro)', 185, 5, { categoryId: 23 }),
      product(2, 'Batería Waka Creator (Plomo)', 185, 5, { categoryId: 23 }),
      product(3, 'Clippers (Varios Modelos)', 15, 5, { categoryId: 3 }),
      product(4, 'Blunt Wrap 4X (Grape)', 25, 5, { categoryId: 3 }),
      product(5, 'Vape IQ (Lila)', 145, 5, { categoryId: 1 }),
    ];
    expect(view(ps, pricingFor(ps)).map(v => v.variantWord)).toEqual(['colors', 'options', 'flavors', 'colors']);
  });

  it('uses the photo of a variant when the chosen one has none', () => {
    const ps = [product(1, 'Gippro 600 Puffs (Grape)', 45), product(2, 'Gippro 600 Puffs (Mint)', 45, 5, { imageUrl: 'mint.png' })];
    expect(view(ps, pricingFor(ps))[0].photo).toBe('mint.png');
  });
});
