import { CREATOR_KIT, CRISTAL_KIT, ECO_III_KIT, ECO_II_KIT, ECO_I_KIT, NAVIDAD, NOW, PRODUCTS, PROMOTIONS, catalogOf, product } from './testing/phase6.fixture';
import { Promotion } from '../pricing/promotion.model';
import { promotionList } from './promotion-list';

const listOf = (products = PRODUCTS, promotions: Promotion[] = PROMOTIONS, now = NOW, failed = false) => {
  const c = catalogOf(products, promotions);
  return promotionList(c.models, c.products, c.pricing, c.priceItems, failed, now);
};
const price = (id: number) => PRODUCTS.find(p => p.id === id)!.price;

describe('promotion list (spec 09, 9.66–9.69)', () => {
  it('kits that can be built today, cheapest first, with the kit price and the same pieces bought apart', () => {
    const kits = listOf().kits;
    expect(kits.map(k => k.promotion.id)).toEqual([ECO_I_KIT.id, CREATOR_KIT.id, CRISTAL_KIT.id, ECO_II_KIT.id, ECO_III_KIT.id]);
    for (const k of kits) {
      expect(k.total).toBe(k.promotion.kitPrice!);
      expect(k.was).toBe(k.parts.reduce((sum, p) => sum + price(p.product.id), 0));
    }
  });

  it('"Elegir sabor" opens the same cartridge with the same battery that make the announced price', () => {
    const ecoII = listOf().kits.find(k => k.promotion.id === ECO_II_KIT.id)!;
    expect(ecoII.productId).toBe(38); // 37 is sold out; 38 is the cheapest available with the lowest id
    expect(ecoII.batteryId).toBe(36);
    expect(ecoII.parts.map(p => p.product.id)).toEqual([36, 38]);
    expect(listOf().kits.find(k => k.promotion.id === ECO_III_KIT.id)!.withAdapter).toBeTrue();
  });

  it('a kit whose battery is sold out is not shown', () => {
    const products = PRODUCTS.map(p => (p.id === 36 ? { ...p, stock: 0 } : p));
    expect(listOf(products).kits.some(k => k.promotion.id === ECO_II_KIT.id)).toBeFalse();
  });

  it('a kit created in the app shows up by itself', () => {
    const products = [...PRODUCTS, product(500, 'Batería Relx Infinity', 150), product(501, 'Cartucho Relx Infinity Pod (Mint)', 60)];
    const invented: Promotion = { ...CREATOR_KIT, id: 99, name: 'Kit Relx Infinity', kitPrice: 180, groups: [
      { id: 991, name: 'Batería Relx Infinity', quantity: 1, order: 1, productIds: [500] },
      { id: 992, name: 'Cartucho Relx Infinity', quantity: 1, order: 2, productIds: [501] },
    ] };
    const k = listOf(products, [...PROMOTIONS, invented]).kits.find(x => x.promotion.id === 99)!;
    expect(k.total).toBe(180);
    expect(k.was).toBe(210);
    expect([k.productId, k.batteryId]).toEqual([501, 500]);
  });

  it('price offers: with an end date in "Por tiempo limitado", without one in "Más ofertas"', () => {
    const { timed, others } = listOf();
    expect(timed.map(o => [o.product.id, o.price, o.was, o.offer!.name, o.offer!.end])).toEqual([[147, 199, price(147), 'Promo Navideña', NAVIDAD.end!]]);
    expect(others.map(o => [o.product.id, o.price, o.was, o.offer])).toEqual([[250, 238.5, price(250), null]]);
  });

  it('an offer that ended with the page open, or of a sold-out product, is not shown', () => {
    expect(listOf(PRODUCTS, PROMOTIONS, new Date('2027-01-01T04:00:00Z')).timed).toEqual([]);
    expect(listOf(PRODUCTS.map(p => (p.id === 147 ? { ...p, stock: 0 } : p))).timed).toEqual([]);
  });

  it('nothing when the promotions could not be read', () => {
    expect(listOf(PRODUCTS, PROMOTIONS, NOW, true)).toEqual({ kits: [], combos: [], timed: [], others: [] });
  });
});
