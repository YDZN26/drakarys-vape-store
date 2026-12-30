import { buildOrderMessage } from '../cart/cart-message';
import { EMPTY_DETAILS } from '../cart/order-details';
import { Promotion, PromotionGroup } from '../pricing/promotion.model';
import { percentOff } from '../../shared/ui/price/price.component';
import { comboSelection, productCombo } from '../../product/product-combo';
import { hasPromotion } from './catalog-filters';
import { promotionList, timedStrip } from './promotion-list';
import { NAVIDAD, NOW, PRODUCTS, PROMOTIONS, catalogOf, product } from './testing/phase6.fixture';

// Combos and own prices on screen (spec 09, 4.5; app Spec 25), with the products of 24 Dec 2026.
const NORD = [
  product(284, 'Smok Nord 50W Kit (Cyan Pink Cobra)', 425, { categoryId: 1, imageUrl: 'https://example.test/nord.webp' }),
  product(285, 'Smok Nord 50W Kit (Blue Grey Cobra)', 425, { categoryId: 1 }),
  product(287, 'Smok Nord 50W Kit (Black Carbon Fiber)', 425, { categoryId: 1, stock: 0 }),
];
// In Sales (24) and renamed "Sal" since 30 Dec 2026; the combo groups keep their names.
const VAPLUCKY = product(441, 'Sal Vaplucky 5ml Sabores Variados', 25, { categoryId: 24 });
const LIFE_POD_ONE = [67, 68].map(id => product(id, `Life Pod One 40000 Puffs (Flavor ${id})`, 335, { categoryId: 2 }));
const MORFBAR = [183, 184].map(id => product(id, `Smok Morfbar Touch 20000 Puffs (Flavor ${id})`, 235, { categoryId: 2 }));
const ALL = [...PRODUCTS, ...NORD, VAPLUCKY, ...LIFE_POD_ONE, ...MORFBAR];

const group = (id: number, order: number, name: string, productIds: number[], extra: Partial<PromotionGroup> = {}): PromotionGroup => ({
  id, name, quantity: 1, order, productIds, discount: null, ...extra,
});
const COMBO_NORD: Promotion = {
  id: 17, name: 'Combo Nord 50w Kit + Vaplucky 5ml', kind: 'combo', kitPrice: null, mode: 'amount', value: 60,
  start: new Date('2026-12-24T17:10:00Z'), end: new Date('2027-01-01T03:59:59Z'), active: true, productIds: [],
  groups: [group(33, 1, 'Smok Nord 50W Kit', [284, 285, 287]), group(34, 2, 'Sale Vaplucky 5ml Sabores Variados', [441])],
};
const NAVIDAD_25: Promotion = {
  ...NAVIDAD, productIds: [147, 67, 68, 183, 184],
  productDiscounts: { 67: { mode: 'fixed', value: 290 }, 68: { mode: 'fixed', value: 290 }, 183: { mode: 'fixed', value: 150 }, 184: { mode: 'fixed', value: 150 } },
};
const PROMOS = [...PROMOTIONS.filter(p => p.id !== NAVIDAD.id), NAVIDAD_25, COMBO_NORD];

const catalog = (products = ALL, promotions = PROMOS) => catalogOf(products, promotions);
const modelNamed = (c: ReturnType<typeof catalog>, name: string) => c.models.find(m => m.name === name)!;

describe('combos and own prices on screen (spec 09, 4.5)', () => {
  it('each model of the price promotion shows its own price', () => {
    const c = catalog();
    expect(modelNamed(c, 'Life Pod One 40000 Puffs').price).toBe(290);
    expect(modelNamed(c, 'Life Pod One 40000 Puffs').was).toBe(335);
    expect(modelNamed(c, 'Smok Morfbar Touch 20000 Puffs').price).toBe(150);
    expect(modelNamed(c, 'Maxbar Jupiter By Vapengin 20000 Puffs').price).toBe(199);
  });

  it('percent off: whole number, rounded down', () => {
    expect(percentOff(290, 335)).toBe(13); // 13.4
    expect(percentOff(150, 235)).toBe(36); // 36.17
    expect(percentOff(199, 285)).toBe(30); // 30.18
    expect(percentOff(70, 100)).toBe(30);
    expect(percentOff(100, 100)).toBe(0);
  });

  it('the card says the combo only when it can be built today, and the promotion filter includes it', () => {
    const nord = modelNamed(catalog(), 'Smok Nord 50W Kit');
    expect(nord.combo).toEqual({ promotionId: 17, name: COMBO_NORD.name, says: 'amount', value: 60 });
    expect(hasPromotion(nord)).toBeTrue();
    expect(modelNamed(catalog(), 'Sal Vaplucky 5ml Sabores Variados').combo?.says).toBe('amount');
    const noVaplucky = ALL.map(p => (p.id === 441 ? { ...p, stock: 0 } : p));
    const alone = modelNamed(catalog(noVaplucky), 'Smok Nord 50W Kit');
    expect(alone.combo).toBeNull();
    expect(hasPromotion(alone)).toBeFalse();
  });

  it('percent and product combos: "10% menos", "baja a Bs. X" for the group that goes down', () => {
    const percent = { ...COMBO_NORD, mode: 'percent' as const, value: 10 };
    expect(modelNamed(catalog(ALL, [...PROMOS.filter(p => p.id !== 17), percent]), 'Smok Nord 50W Kit').combo?.says).toBe('percent');
    const half: Promotion = {
      ...COMBO_NORD, mode: 'product', value: null,
      groups: [COMBO_NORD.groups[0], { ...COMBO_NORD.groups[1], discount: { mode: 'percent', value: 50 } }],
    };
    const c = catalog(ALL, [...PROMOS.filter(p => p.id !== 17), half]);
    expect(modelNamed(c, 'Sal Vaplucky 5ml Sabores Variados').combo).toEqual(jasmine.objectContaining({ says: 'lowered', value: 12.5 }));
    // The Nord stays at its normal price: its card says what the combo saves.
    expect(modelNamed(c, 'Smok Nord 50W Kit').combo).toEqual(jasmine.objectContaining({ says: 'amount', value: 12.5 }));
  });

  it('a combo that is not cheaper than the price promotions is not announced', () => {
    const sale: Promotion = { ...NAVIDAD, id: 30, end: null, productIds: [284, 285], mode: 'fixed', value: 300, productDiscounts: {} };
    expect(modelNamed(catalog(ALL, [...PROMOS, sale]), 'Smok Nord 50W Kit').combo).toBeNull();
  });

  it('/promotions: the combo with its groups, an example with the real and crossed-out price', () => {
    const c = catalog();
    const list = promotionList(c.models, c.products, c.pricing, c.priceItems, false, NOW);
    expect(list.combos.length).toBe(1);
    const combo = list.combos[0];
    expect(combo.groups.map(g => [g.name, g.models.map(m => m.name)])).toEqual([
      ['Smok Nord 50W Kit', ['Smok Nord 50W Kit']],
      ['Sale Vaplucky 5ml Sabores Variados', ['Sal Vaplucky 5ml Sabores Variados']],
    ]);
    expect([combo.example.total, combo.example.was, combo.example.savings]).toEqual([390, 450, 60]);
    expect(combo.example.parts.map(p => p.product.id)).toEqual([284, 441]);
  });

  it('"Por tiempo limitado": one card per model, and the model is named when every flavor is on it', () => {
    const c = catalog();
    const timed = promotionList(c.models, c.products, c.pricing, c.priceItems, false, NOW).timed;
    expect(timed.map(o => [o.model.name, o.price, o.coversAll])).toEqual([
      ['Smok Morfbar Touch 20000 Puffs', 150, true],
      ['Maxbar Jupiter By Vapengin 20000 Puffs', 199, true],
      ['Life Pod One 40000 Puffs', 290, true],
    ]);
  });

  it('home strip: several models → "3 modelos desde Bs. 150"; two ending at once → more models first', () => {
    const c = catalog();
    const timed = promotionList(c.models, c.products, c.pricing, c.priceItems, false, NOW).timed;
    const strip = timedStrip(timed)!;
    expect([strip.promotionId, strip.offers.length, strip.from]).toEqual([9, 3, 150]);
    const single: Promotion = { ...NAVIDAD, id: 40, name: 'Promo Smok', productIds: [250], productDiscounts: {}, mode: 'percent', value: 10 };
    const c2 = catalog(ALL, [...PROMOS.filter(p => p.id !== 13), single]);
    const both = promotionList(c2.models, c2.products, c2.pricing, c2.priceItems, false, NOW).timed;
    expect(timedStrip(both)!.promotionId).toBe(9);
    expect(timedStrip(both.filter(o => o.offer!.promotionId === 40))!.offers.length).toBe(1);
  });

  it('product page: "Llévalo en combo" with what is missing, total and savings; the customer chooses', () => {
    const c = catalog();
    const ctx = { combos: [COMBO_NORD], products: new Map(ALL.map(p => [p.id, p])), basePrice: c.basePrice, priceItems: c.priceItems };
    const offer = productCombo(NORD[0], ctx)!;
    expect(offer.others.map(g => [g.name, g.choices.map(p => p.id)])).toEqual([['Sale Vaplucky 5ml Sabores Variados', [441]]]);
    const sel = comboSelection(offer, NORD[0], new Map(), c.priceItems)!;
    expect([sel.total, sel.was, sel.savings]).toEqual([390, 450, 60]);
    // From the Vaplucky, the customer chooses the Nord color; the sold-out one is not offered.
    const fromVaplucky = productCombo(VAPLUCKY, ctx)!;
    expect(fromVaplucky.others[0].choices.map(p => p.id)).toEqual([284, 285]);
    expect(comboSelection(fromVaplucky, VAPLUCKY, new Map([[0, NORD[1]]]), c.priceItems)!.parts.map(p => p.product.id)).toEqual([285, 441]);
    expect(productCombo(NORD[2], ctx)).toBeNull();
  });

  it('cart and WhatsApp: the combo has its own "Descuento" line, like a kit', () => {
    const c = catalog();
    const lines = [{ productId: 284, quantity: 1 }, { productId: 441, quantity: 1 }];
    const pricing = c.priceItems(lines.map(l => ({ ...l, listPrice: ALL.find(p => p.id === l.productId)!.price })));
    const text = buildOrderMessage({ lines, products: new Map(ALL.map(p => [p.id, p])), pricing, promotionsFailed: false, details: { ...EMPTY_DETAILS } });
    expect(text).toContain('*Descuento Combo Nord 50w Kit + Vaplucky 5ml:* Bs. 60');
    expect(text).toContain('*Total:* Bs. 390');
  });
});
