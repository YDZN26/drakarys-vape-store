import { CREATOR_KIT, PRODUCTS, PROMOTIONS, catalogOf, product } from '../core/catalog-data/testing/phase6.fixture';
import { Promotion } from '../core/pricing/promotion.model';
import { FinderUse, budgetOf, finderOptions, finderResult, parseFinder } from './finder-view';

const optionsOf = (use: FinderUse, products = PRODUCTS, promotions: Promotion[] = PROMOTIONS) => {
  const c = catalogOf(products, promotions);
  return finderOptions(use, c.models, { priceItems: c.priceItems, basePrice: c.basePrice, kits: c.pricing.kits });
};
const byName = (use: FinderUse, products = PRODUCTS, promotions: Promotion[] = PROMOTIONS) =>
  new Map(optionsOf(use, products, promotions).map(o => [o.model.name, o]));
const kitPrice = (id: number) => PROMOTIONS.find(p => p.id === id)!.kitPrice!;

describe('finder (spec 09, 9.68)', () => {
  it('budgets: up to 150, more than 150 up to 300, more than 300, no gaps with cents', () => {
    expect([45, 150, 150.5, 300, 300.01, 335].map(budgetOf)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('disposables at their own price, in the "Recomendados" order', () => {
    expect(optionsOf('disposable').map(o => [o.model.name, o.start])).toEqual([
      ['Rifbar MixPro 40000 Puffs', 335],
      ['Waka 25000 Puffs', 255],
      ['Waka Pocket 6000 Puffs', 175],
      ['Gippro 600 Puffs', 45],
    ]);
  });

  it('swappable cartridge: battery and first cartridge with the kits of the app, and the complete kits at their own price', () => {
    const found = byName('cartridge');
    expect(found.get('Cartucho Life Pod Eco Pro 8000 Puffs')).toEqual(jasmine.objectContaining({ start: kitPrice(10), productId: 56, batteryId: 35 }));
    expect(found.get('Cartucho Life Pod Eco II 10000 Puffs')).toEqual(jasmine.objectContaining({ start: kitPrice(3), productId: 38, batteryId: 36 }));
    expect(found.get('Cartucho Life Pod Eco III 20000 Puffs')!.start).toBe(kitPrice(8));
    expect(found.get('Cartucho Waka Creator 15000 Puffs')!.start).toBe(kitPrice(12));
    expect(found.get('Cartucho Waka Creator Cristal 15000 Puffs')!.start).toBe(kitPrice(11));
    expect(found.get('Kit Life Pod Eco III')).toEqual(jasmine.objectContaining({ start: 405, batteryId: null }));
    expect(found.get('Waka Creator Pro Kit 15000 Puffs')!.start).toBe(285);
    // On promotion: its promotion price.
    expect(found.get('Maxbar Jupiter By Vapengin 20000 Puffs')!.start).toBe(199);
    expect(found.has('Batería Life Pod Eco II')).toBeFalse();
  });

  it('without the kit the start is battery plus cartridge at their prices', () => {
    const found = byName('cartridge', PRODUCTS, PROMOTIONS.filter(p => p.id !== 3));
    expect(found.get('Cartucho Life Pod Eco II 10000 Puffs')!.start).toBe(185 + 185);
  });

  it('a kit created in the app adds its cartridge by itself', () => {
    const products = [...PRODUCTS, product(500, 'Batería Relx Infinity', 150), product(501, 'Cartucho Relx Infinity Pod (Mint)', 60)];
    const invented: Promotion = { ...CREATOR_KIT, id: 99, name: 'Kit Relx Infinity', kitPrice: 180, groups: [
      { id: 991, name: 'Batería Relx Infinity', quantity: 1, order: 1, productIds: [500] },
      { id: 992, name: 'Cartucho Relx Infinity', quantity: 1, order: 2, productIds: [501] },
    ] };
    expect(byName('cartridge', products, [...PROMOTIONS, invented]).get('Cartucho Relx Infinity Pod')).toEqual(
      jasmine.objectContaining({ start: 180, productId: 501, batteryId: 500 }),
    );
  });

  it('refillables at their price (with promotion)', () => {
    expect(optionsOf('refill').map(o => [o.model.name, o.start])).toEqual([['Smok Pen V2 Kit', 238.5]]);
  });

  it('an empty budget says from how much it starts, and in which budget', () => {
    const result = finderResult(optionsOf('cartridge'), 0);
    expect(result.options).toEqual([]);
    expect(result.lowest).toEqual({ start: 199, budget: 1 });
    expect(finderResult(optionsOf('cartridge'), null).options.length).toBe(optionsOf('cartridge').length);
  });

  it('the address keeps the answers; anything else is ignored', () => {
    expect(parseFinder('cartridge', 'de-150-a-300')).toEqual({ use: 'cartridge', budget: 1 });
    expect(parseFinder('cartridge', 'hasta-150')).toEqual({ use: 'cartridge', budget: 0 });
    expect(parseFinder('cartridge', 'mas-de-300')).toEqual({ use: 'cartridge', budget: 2 });
    expect(parseFinder('cartridge', '1')).toEqual({ use: 'cartridge', budget: 1 }); // the old number
    expect(parseFinder('plane', '7')).toEqual({ use: null, budget: null });
    expect(parseFinder(null, null)).toEqual({ use: null, budget: null });
  });
});
