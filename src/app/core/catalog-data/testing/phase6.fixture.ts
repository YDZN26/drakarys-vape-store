// Products and promotions like the app on 24 Dec 2026, for the phase 6 tests.
import { Product } from '../../models/product.model';
import { basePriceOf, hasEnded, priceCart, CartItemInput } from '../../pricing/pricing-engine';
import { Promotion } from '../../pricing/promotion.model';
import { groupByModel } from '../model-grouping';
import { ModelPricing, ModelView, buildModelViews } from '../model-view';

export const NOW = new Date('2026-12-24T19:00:00Z');

const photo = (name: string) => `https://example.test/${name}.webp`;
export function product(id: number, name: string, price: number, extra: Partial<Product> = {}): Product {
  return {
    id, name, price, stock: 5, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
    flavor: null, nicotineMg: null, productType: null, featured: false, ...extra,
  };
}

export const PRODUCTS: Product[] = [
  product(35, 'Batería Life Pod Eco I', 145, { imageUrl: photo('eco-i') }),
  product(36, 'Batería Life Pod Eco II', 185, { imageUrl: photo('eco-ii-battery') }),
  product(578, 'Batería Life Pod Eco III + Adaptador Eco II', 235, { imageUrl: photo('eco-iii-battery') }),
  product(56, 'Cartucho Life Pod Eco Pro 8000 Puffs (Monster Drink)', 165, { imageUrl: photo('eco-pro') }),
  product(37, 'Cartucho Life Pod Eco II 10000 Puffs (Strawberry Watermelon)', 185, { stock: 0 }),
  product(38, 'Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice)', 185, { imageUrl: photo('eco-ii') }),
  product(41, 'Cartucho Life Pod Eco II 10000 Puffs (Capuccino)', 185),
  product(580, 'Cartucho Life Pod Eco III 20000 Puffs (Blueberry Bubblegum)', 235, { imageUrl: photo('eco-iii') }),
  product(617, 'Kit Life Pod Eco III (Blueberry Bubblegum)', 405, { featured: true, imageUrl: photo('kit-eco-iii') }),
  product(31, 'Batería Waka Creator (Plomo)', 185),
  product(32, 'Batería Waka Creator (Negro)', 185),
  product(25, 'Cartucho Waka Creator 15000 Puffs (Fresa)', 185, { imageUrl: photo('waka-creator') }),
  product(625, 'Cartucho Waka Creator Cristal 15000 Puffs (Strawberry Grape Frost)', 195),
  product(576, 'Waka Creator Pro Kit 15000 Puffs (Sandia)', 285),
  product(147, 'Maxbar Jupiter By Vapengin 20000 Puffs (Grape Ice/Sakura Grape Ice)', 285, { imageUrl: photo('maxbar') }),
  product(690, 'Rifbar MixPro 40000 Puffs (Triple Berry Ice)', 335, { categoryId: 2, featured: true, imageUrl: photo('rifbar') }),
  product(21, 'Waka Pocket 6000 Puffs (Cereza)', 175, { categoryId: 2, imageUrl: photo('waka-pocket') }),
  product(300, 'Gippro 600 Puffs (Mango)', 45, { categoryId: 2 }),
  product(301, 'Waka 25000 Puffs (Icy Mint)', 255, { categoryId: 2, imageUrl: photo('waka-25000') }),
  product(250, 'Smok Pen V2 Kit (Rojo)', 265, { categoryId: 1, imageUrl: photo('smok') }),
  product(400, 'Sal BTV 30ml 20mg (Mango)', 90, { categoryId: 5, imageUrl: photo('btv') }),
];

const kit = (id: number, name: string, kitPrice: number, groups: [string, number[]][]): Promotion => ({
  id, name, kind: 'kit', kitPrice, mode: null, value: null, start: new Date('2026-12-01T00:00:00Z'), end: null, active: true, productIds: [],
  groups: groups.map(([g, ids], i) => ({ id: id * 10 + i, name: g, quantity: 1, order: i + 1, productIds: ids })),
});
export const ECO_II_KIT = kit(3, 'Life Pod Eco II Kit', 335, [['Batería Life Pod Eco II', [36]], ['Cartucho Life Pod Eco II', [37, 38, 41]]]);
export const ECO_III_KIT = kit(8, 'Life Pod Kit Eco III + Adaptador Eco II', 435, [['Batería Life Pod Eco III + Adaptador', [578]], ['Cartucho Life Pod Eco III', [580]]]);
export const ECO_I_KIT = kit(10, 'Kit Life pod Eco I', 265, [['Batería Life Pod Eco I', [35]], ['Cartucho Life Pod Eco Pro', [56]]]);
export const CRISTAL_KIT = kit(11, 'Kit Waka Creator Cristal', 310, [['Batería Waka Creator', [31, 32]], ['Cartucho Waka Creator Cristal 15000 Puffs', [625]]]);
export const CREATOR_KIT = kit(12, 'Kit Waka Creator 15000 Puffs', 285, [['Batería Waka Creator', [31, 32]], ['Cartucho Waka Creator 15000 Puffs', [25]]]);
export const NAVIDAD: Promotion = {
  id: 9, name: 'Promo Navideña', kind: 'price', kitPrice: null, mode: 'fixed', value: 199, start: new Date('2026-12-23T22:51:00Z'),
  end: new Date('2027-01-01T03:59:59Z'), active: true, groups: [], productIds: [147],
};
export const SMOK_SALE: Promotion = {
  id: 13, name: 'Rebaja Smok', kind: 'price', kitPrice: null, mode: 'percent', value: 10, start: new Date('2026-12-01T00:00:00Z'),
  end: null, active: true, groups: [], productIds: [250],
};
export const PROMOTIONS: Promotion[] = [ECO_II_KIT, ECO_III_KIT, NAVIDAD, ECO_I_KIT, CRISTAL_KIT, CREATOR_KIT, SMOK_SALE];

/** The same pricing the store builds (PricingService.catalogPricing). */
export function pricingOf(products: readonly Product[], promotions: readonly Promotion[], now = NOW): ModelPricing {
  return {
    prices: new Map(products.map(p => [p.id, basePriceOf(p.id, p.price, promotions, now)])),
    kits: promotions.filter(p => p.kind === 'kit' && !hasEnded(p, now)).sort((a, b) => a.id - b.id),
    combos: promotions.filter(p => p.kind === 'combo' && !hasEnded(p, now)).sort((a, b) => a.id - b.id),
    promotions: [...promotions],
  };
}

export function catalogOf(products: readonly Product[] = PRODUCTS, promotions: readonly Promotion[] = PROMOTIONS) {
  const pricing = pricingOf(products, promotions);
  const models: ModelView[] = buildModelViews(groupByModel(products), pricing, products);
  const priceItems = (items: readonly CartItemInput[]) => priceCart(items, promotions, NOW);
  const basePrice = (p: Product) => pricing.prices!.get(p.id)?.price ?? p.price;
  return { products, promotions, pricing, models, priceItems, basePrice };
}
