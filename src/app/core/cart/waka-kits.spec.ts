import { groupByModel } from '../catalog-data/model-grouping';
import { buildModelViews } from '../catalog-data/model-view';
import { CATALOG_2026_12_24 } from '../catalog-data/testing/catalog-2026-12-24.fixture';
import { Product } from '../models/product.model';
import { CartItemInput, priceCart } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { missingBatteries } from './missing-battery';

// The two Waka Creator kits the app added on 24 Dec 2026, as read (read only) from the
// database. No expected price is typed: they all come from these kits and the catalog prices.
const kit = (id: number, name: string, kitPrice: number, groups: number[][]): Promotion => ({
  id, name, kind: 'kit', kitPrice, mode: null, value: null, start: new Date(0), end: null, active: true, productIds: [],
  groups: groups.map((ids, i) => ({ id: id * 10 + i, name: i ? 'Cartucho' : 'Batería Waka Creator', quantity: 1, order: i + 1, productIds: ids })),
});
const CRISTAL_KIT = kit(11, 'Kit Waka Creator Cristal', 310, [[31, 32], [625, 648, 649]]);
const CREATOR_KIT = kit(12, 'Kit Waka Creator 15000 Puffs', 285, [[31, 32], [25, 26, 27, 28, 30]]);
const KITS = [CRISTAL_KIT, CREATOR_KIT];

const PRODUCTS: Product[] = CATALOG_2026_12_24.filter(([, , , , name]) => /Waka Creator/.test(name)).map(([id, categoryId, price, inStock, name]) => ({
  id, name, price, stock: inStock ? 5 : 0, isActive: true, categoryId, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
}));
const price = (id: number) => PRODUCTS.find(p => p.id === id)!.price;
const BATTERY = 31;
const CREATOR = 25;
const CRISTAL = 625;

describe('Waka Creator kits (spec 09, phase 5 part A)', () => {
  const total = (...lines: [number, number][]) =>
    priceCart(lines.map(([productId, quantity]) => ({ productId, quantity, listPrice: price(productId) })), KITS).total;

  it('battery + one cartridge: the kit price', () => {
    expect(total([BATTERY, 1], [CREATOR, 1])).toBe(CREATOR_KIT.kitPrice!);
    expect(total([BATTERY, 1], [CRISTAL, 1])).toBe(CRISTAL_KIT.kitPrice!);
  });

  it('both kits together: two batteries make both kits', () => {
    expect(total([31, 1], [32, 1], [CREATOR, 1], [CRISTAL, 1])).toBe(CREATOR_KIT.kitPrice! + CRISTAL_KIT.kitPrice!);
  });

  it('one battery and both cartridges: the kit that saves more, the other cartridge at its price', () => {
    const savingCreator = price(BATTERY) + price(CREATOR) - CREATOR_KIT.kitPrice!;
    const savingCristal = price(BATTERY) + price(CRISTAL) - CRISTAL_KIT.kitPrice!;
    expect(total([BATTERY, 1], [CREATOR, 1], [CRISTAL, 1])).toBe(price(BATTERY) + price(CREATOR) + price(CRISTAL) - Math.max(savingCreator, savingCristal));
  });

  it('cartridges outside the kits (5%, 20000 Puffs) keep their price', () => {
    expect(total([BATTERY, 1], [29, 1])).toBe(price(BATTERY) + price(29));
    expect(total([BATTERY, 1], [565, 1])).toBe(price(BATTERY) + price(565));
  });

  it('missing battery: what the total goes up, one notice for both cartridges', () => {
    const models = buildModelViews(groupByModel(PRODUCTS), { prices: null, kits: [] }, PRODUCTS);
    const byId = new Map(PRODUCTS.map(p => [p.id, p]));
    const notices = (...ids: number[]) =>
      missingBatteries(ids.map(id => ({ product: byId.get(id)!, quantity: 1 })), {
        models,
        priceItems: (x: readonly CartItemInput[]) => priceCart(x, KITS),
        dismissed: new Set<string>(),
      });
    expect(notices(CREATOR).map(n => n.extra)).toEqual([CREATOR_KIT.kitPrice! - price(CREATOR)]);
    expect(notices(CRISTAL).map(n => n.extra)).toEqual([CRISTAL_KIT.kitPrice! - price(CRISTAL)]);
    expect(notices(CREATOR, CRISTAL).map(n => n.extra)).toEqual([
      total([BATTERY, 1], [CREATOR, 1], [CRISTAL, 1]) - total([CREATOR, 1], [CRISTAL, 1]),
    ]);
  });
});
