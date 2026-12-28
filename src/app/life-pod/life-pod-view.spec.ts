import { groupByModel } from '../core/catalog-data/model-grouping';
import { buildModelViews } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { CartItemInput, priceCart } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { ecoIIIKits, lifePodColumns } from './life-pod-view';

const p = (id: number, name: string, price: number, stock = 5): Product => ({
  id, name, price, stock, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});
const kit = (id: number, price: number, groups: number[][]): Promotion => ({
  id, name: `Kit ${id}`, kind: 'kit', kitPrice: price, mode: null, value: null, start: new Date(0), end: null, active: true, productIds: [],
  groups: groups.map((ids, i) => ({ id: id * 10 + i, name: 'G', quantity: 1, order: i + 1, productIds: ids })),
});

// Prices of 24 Dec 2026.
const CATALOG = [
  p(35, 'Batería Life Pod Eco I', 145),
  p(36, 'Batería Life Pod Eco II', 185),
  p(578, 'Batería Life Pod Eco III + Adaptador Eco II', 235),
  p(56, 'Cartucho Life Pod Eco Pro 8000 Puffs (Monster Drink)', 165),
  p(57, 'Cartucho Life Pod Eco Pro 8000 Puffs (Strawberry Ice)', 165, 0),
  p(38, 'Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice)', 185),
  p(39, 'Cartucho Life Pod Eco II 10000 Puffs (Banana Custard)', 185),
  p(580, 'Cartucho Life Pod Eco III 20000 Puffs (Blueberry Bubblegum)', 235),
  p(617, 'Kit Life Pod Eco III (Blueberry Bubblegum)', 405),
  p(618, 'Kit Life Pod Eco III (Mint Bubblegum)', 405),
];
const KITS = [kit(3, 335, [[36], [38, 39]]), kit(8, 435, [[578], [580]])];

describe('Life Pod comparison (spec 09, 9.55)', () => {
  const models = buildModelViews(groupByModel(CATALOG), { prices: null, kits: [] }, CATALOG);
  const priceItems = (items: readonly CartItemInput[]) => priceCart(items, KITS);
  const columns = lifePodColumns(models, priceItems, x => x.price);

  it('duration from the name, flavors in stock and prices from the data', () => {
    expect(columns.map(c => [c.label, c.puffs, c.flavors, c.batteryPrice, c.cartridgePrice])).toEqual([
      ['Eco Pro', 8000, 1, 145, 165],
      ['Eco II', 10000, 2, 185, 185],
      ['Eco III', 20000, 1, 235, 235],
    ]);
  });

  it('price per 1,000 puffs, rounded to cents', () => {
    expect(columns.map(c => c.per1000)).toEqual([20.63, 18.5, 11.75]);
  });

  it('"Para empezar": Eco Pro with the Eco I battery, Eco II with its kit, Eco III the sealed kit', () => {
    expect(columns.map(c => c.start)).toEqual([310, 335, 405]);
    expect(columns.map(c => c.startIsKit)).toEqual([false, true, true]);
  });

  it('a new kit in the app (Eco I, 24 Dec 2026) changes "Para empezar" and marks it as a kit', () => {
    const withEcoI = [...KITS, kit(10, 265, [[35], [56, 57]])];
    const now = lifePodColumns(models, items => priceCart(items, withEcoI), x => x.price);
    expect(now[0]).toEqual(jasmine.objectContaining({ start: 265, startIsKit: true }));
  });

  it('home cards: "En kit: Bs. X" only when a kit can be built today, priced by the engine', () => {
    expect(columns.map(c => c.kitTotal)).toEqual([null, 335, 435]);
    const noBattery = CATALOG.map(x => (x.id === 36 ? { ...x, stock: 0 } : x));
    const soldOut = lifePodColumns(buildModelViews(groupByModel(noBattery), { prices: null, kits: [] }, noBattery), priceItems, x => x.price);
    expect(soldOut[1].kitTotal).toBeNull();
  });

  it('Eco III kits: sealed (no adapter) and with the adapter, from the promotions', () => {
    const kits = ecoIIIKits(models, KITS);
    expect(kits.sealed).toEqual(jasmine.objectContaining({ price: 405, flavors: 2 }));
    expect(kits.withAdapter).toEqual({ price: 435, flavors: 1 });
    expect(ecoIIIKits(models, []).withAdapter).toBeNull();
  });

  it('a missing piece shows nothing to start with', () => {
    const noEcoI = CATALOG.map(x => (x.id === 35 ? { ...x, stock: 0 } : x));
    const views = buildModelViews(groupByModel(noEcoI), { prices: null, kits: [] }, noEcoI);
    expect(lifePodColumns(views, priceItems, x => x.price)[0]).toEqual(jasmine.objectContaining({ batteryPrice: null, start: null }));
  });
});
