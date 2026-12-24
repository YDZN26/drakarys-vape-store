import { groupByModel } from '../catalog-data/model-grouping';
import { buildModelViews } from '../catalog-data/model-view';
import { Product } from '../models/product.model';
import { CartItemInput, priceCart } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { CartItem, missingBatteries } from './missing-battery';

const p = (id: number, name: string, price: number, stock = 5): Product => ({
  id, name, price, stock, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});
const kit = (id: number, price: number, groups: number[][]): Promotion => ({
  id, name: `Kit ${id}`, kind: 'kit', kitPrice: price, mode: null, value: null, start: new Date(0), end: null, active: true, productIds: [],
  groups: groups.map((ids, i) => ({ id: id * 10 + i, name: 'G', quantity: 1, order: i + 1, productIds: ids })),
});

const CATALOG = [
  p(35, 'Batería Life Pod Eco I', 145),
  p(36, 'Batería Life Pod Eco II', 185),
  p(578, 'Batería Life Pod Eco III + Adaptador Eco II', 235),
  p(56, 'Cartucho Life Pod Eco Pro 8000 Puffs (Monster Drink)', 165),
  p(38, 'Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice)', 185),
  p(580, 'Cartucho Life Pod Eco III 20000 Puffs (Blueberry Bubblegum)', 235),
  p(31, 'Batería Waka Creator (Negro)', 120),
  p(32, 'Batería Waka Creator (Azul)', 110),
  p(70, 'Cartucho Waka Creator 15000 Puffs (Grape Ice)', 90),
  p(147, 'Maxbar Jupiter By Vapengin 20000 Puffs (Grape Ice/Sakura Grape Ice)', 285),
];
const KITS = [kit(3, 335, [[36], [38]]), kit(8, 435, [[578], [580]]), kit(10, 265, [[35], [56]])];

describe('missing battery notice (spec 09, 9.60)', () => {
  const models = buildModelViews(groupByModel(CATALOG), { prices: null, kits: [] }, CATALOG);
  const byId = new Map(CATALOG.map(x => [x.id, x]));
  const items = (...lines: [number, number][]): CartItem[] => lines.map(([id, quantity]) => ({ product: byId.get(id)!, quantity }));
  const check = (cart: CartItem[], kits = KITS, dismissed = new Set<string>()) =>
    missingBatteries(cart, { models, priceItems: (x: readonly CartItemInput[]) => priceCart(x, kits), dismissed });

  it('Eco II cartridge: the Eco II battery, and the price is what the total goes up (335 − 185)', () => {
    const [notice] = check(items([38, 1]));
    expect(notice.battery.id).toBe(36);
    expect(notice.extra).toBe(150);
    expect(notice.fitting).toBeNull();
  });

  it('Eco Pro cartridge with the Eco I kit: Eco I for Bs. 100 (265 − 165)', () => {
    expect(check(items([56, 1]))[0]).toEqual(jasmine.objectContaining({ extra: 100, fitting: null }));
    expect(check(items([56, 1]))[0].battery.id).toBe(35);
  });

  it('Eco III cartridge: the battery with adapter, 435 − 235', () => {
    expect(check(items([580, 1]))[0]).toEqual(jasmine.objectContaining({ extra: 200 }));
  });

  it('several cartridges: one notice, one battery', () => {
    const notices = check(items([38, 2]));
    expect(notices.length).toBe(1);
    expect(notices[0].extra).toBe(150);
  });

  it('no notice when a compatible battery is already in the cart', () => {
    expect(check(items([38, 1], [578, 1]))).toEqual([]);
    expect(check(items([56, 1], [36, 1]))).toEqual([]);
  });

  it('Waka Creator: the cheapest available color', () => {
    expect(check(items([70, 1]))[0].battery.id).toBe(32);
  });

  it('nothing for products without a confirmed battery, or once closed ("Ya la tengo")', () => {
    expect(check(items([147, 1]))).toEqual([]);
    const key = check(items([38, 1]))[0].key;
    expect(check(items([38, 1]), KITS, new Set([key]))).toEqual([]);
  });

  it('two families of cartridges: one notice each', () => {
    expect(check(items([38, 1], [70, 1])).map(n => n.battery.id)).toEqual([36, 32]);
  });
});
