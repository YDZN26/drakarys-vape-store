import { Promotion, PromotionGroup } from './promotion.model';
import { CartItemInput, basePriceOf, comboUnitPrices, discountOf, priceCart } from './pricing-engine';

// Own price per product and combos (spec 09, 4.5; rules of the app's Spec 25).
const NOW = new Date('2026-12-24T19:00:00Z');
const START = new Date('2026-12-01T00:00:00Z');
const item = (productId: number, quantity: number, listPrice: number): CartItemInput => ({ productId, quantity, listPrice });

function promo(id: number, kind: Promotion['kind'], extra: Partial<Promotion>): Promotion {
  return {
    id, name: `P${id}`, kind, kitPrice: null, mode: null, value: null, start: START, end: null, active: true,
    groups: [], productIds: [], productDiscounts: {}, ...extra,
  };
}
const group = (index: number, productIds: number[], extra: Partial<PromotionGroup> = {}): PromotionGroup => ({
  id: 100 + index, name: `G${index}`, quantity: 1, order: index + 1, productIds, discount: null, ...extra,
});
const combo = (id: number, mode: Promotion['mode'], value: number | null, groups: PromotionGroup[], extra: Partial<Promotion> = {}) =>
  promo(id, 'combo', { mode, value, groups, ...extra });
const kit = (id: number, kitPrice: number, groups: PromotionGroup[]) => promo(id, 'kit', { kitPrice, groups });

describe('pricing engine: own prices and combos (spec 09, 4.5)', () => {
  describe('the totals of the app on 24 Dec 2026 (read only)', () => {
    const LIFE_POD_ONE = [67, 68, 69]; // Bs. 335, own price Bs. 290
    const LIFE_POD_SK = [75, 76]; // Bs. 225, own price Bs. 175
    const MORFBAR = [183, 184]; // Bs. 235, own price Bs. 150
    const MAXBAR = [147, 148]; // Bs. 285, general price Bs. 199
    const NORD = [284, 285, 286]; // Bs. 425
    const VAPLUCKY = 441; // Bs. 25
    const own = (ids: number[], value: number) => ids.reduce<Record<number, { mode: 'fixed'; value: number }>>((all, id) => ({ ...all, [id]: { mode: 'fixed', value } }), {});

    const real: Promotion[] = [
      kit(3, 335, [group(0, [36]), group(1, [37, 38])]),
      kit(8, 435, [group(0, [578]), group(1, [579, 580])]),
      promo(9, 'price', {
        name: 'Promo Navideña', mode: 'fixed', value: 199, end: new Date('2027-01-01T03:59:59Z'),
        productIds: [...LIFE_POD_ONE, ...LIFE_POD_SK, ...MAXBAR, ...MORFBAR],
        productDiscounts: { ...own(LIFE_POD_ONE, 290), ...own(LIFE_POD_SK, 175), ...own(MORFBAR, 150) },
      }),
      kit(10, 265, [group(0, [35]), group(1, [56, 57])]),
      kit(11, 310, [group(0, [31, 32]), group(1, [625])]),
      kit(12, 285, [group(0, [31, 32]), group(1, [25, 26])]),
      combo(17, 'amount', 60, [group(0, NORD), group(1, [VAPLUCKY])], { name: 'Combo Nord 50w Kit + Vaplucky 5ml', end: new Date('2027-01-01T03:59:59Z') }),
    ];

    const cases: [string, CartItemInput[], number][] = [
      ['Life Pod One', [item(67, 1, 335)], 290],
      ['Life Pod SK', [item(75, 1, 225)], 175],
      ['Smok Morfbar Touch 20000', [item(183, 1, 235)], 150],
      ['Maxbar Jupiter 20000', [item(147, 1, 285)], 199],
      ['Smok Nord 50W Kit + Sale Vaplucky 5ml', [item(284, 1, 425), item(VAPLUCKY, 1, 25)], 390],
      ['2 Nord + 1 Vaplucky', [item(284, 2, 425), item(VAPLUCKY, 1, 25)], 815],
      ['2 Nord + 2 Vaplucky', [item(284, 1, 425), item(285, 1, 425), item(VAPLUCKY, 2, 25)], 780],
      ['1 batería Eco II + 1 cartucho Eco II', [item(36, 1, 185), item(37, 1, 185)], 335],
      ['1 batería Eco II + 2 cartuchos Eco II', [item(36, 1, 185), item(37, 1, 185), item(38, 1, 185)], 520],
      ['2 baterías Eco II + 2 cartuchos Eco II', [item(36, 2, 185), item(37, 1, 185), item(38, 1, 185)], 670],
      ['3 cartuchos Eco II', [item(37, 2, 185), item(38, 1, 185)], 555],
      ['1 batería Eco III + 1 cartucho Eco III', [item(578, 1, 235), item(579, 1, 235)], 435],
      ['1 batería Eco III + 1 cartucho Eco II', [item(578, 1, 235), item(37, 1, 185)], 420],
      ['1 Kit Life Pod Eco III sellado', [item(617, 1, 405)], 405],
      ['kit Eco I', [item(35, 1, 145), item(56, 1, 165)], 265],
      ['kit Waka Creator', [item(31, 1, 185), item(25, 1, 185)], 285],
      ['kit Waka Creator Cristal', [item(31, 1, 185), item(625, 1, 195)], 310],
    ];
    for (const [name, items, total] of cases) {
      it(`${name}: Bs. ${total}`, () => expect(priceCart(items, real, NOW).total).toBe(total));
    }

    it('the combo is one more "kit" line with its name and discount, numbered with the kits', () => {
      const result = priceCart([item(36, 1, 185), item(37, 1, 185), item(284, 1, 425), item(VAPLUCKY, 1, 25)], real, NOW);
      expect(result.kits.map(k => [k.type, k.name, k.number, k.kitPrice, k.discount])).toEqual([
        ['combo', 'Combo Nord 50w Kit + Vaplucky 5ml', 1, 390, 60],
        ['kit', 'P3', 2, 335, 35],
      ]);
    });
  });

  describe('price promotions', () => {
    it('the own discount wins over the general one; without own nor general there is no discount', () => {
      const sale = promo(1, 'price', { mode: 'percent', value: 10, productIds: [1, 2], productDiscounts: { 2: { mode: 'fixed', value: 50 } } });
      expect(basePriceOf(1, 100, [sale], NOW).price).toBe(90);
      expect(basePriceOf(2, 100, [sale], NOW).price).toBe(50);
      const noGeneral = { ...sale, mode: null, value: null };
      expect(basePriceOf(1, 100, [noGeneral], NOW)).toEqual({ price: 100, listPrice: 100, promotionId: null });
      expect(basePriceOf(2, 100, [noGeneral], NOW).price).toBe(50);
      expect(discountOf(noGeneral, 3)).toBeNull();
    });

    it('a variant with its own percent rounds to cents', () => {
      const sale = promo(1, 'price', { productIds: [1], productDiscounts: { 1: { mode: 'percent', value: 12.5 } } });
      expect(basePriceOf(1, 99.99, [sale], NOW).price).toBe(87.49);
    });

    it('between two price promotions the lowest wins; on a tie the newest', () => {
      const a = promo(1, 'price', { productIds: [1], productDiscounts: { 1: { mode: 'fixed', value: 80 } } });
      const b = promo(2, 'price', { mode: 'fixed', value: 80, productIds: [1] });
      expect(basePriceOf(1, 100, [a, b], NOW).promotionId).toBe(2);
    });

    it('a price promotion with an unknown mode and no own discounts changes nothing', () => {
      const odd = promo(1, 'price', { mode: 'amount', value: 30, productIds: [1] });
      expect(priceCart([item(1, 1, 100)], [odd], NOW).total).toBe(100);
    });
  });

  describe('combos', () => {
    const units = [{ listPrice: 355, group: 0 }, { listPrice: 185, group: 1 }];

    it('amount: Bs. off the total, split in proportion to the list price', () => {
      expect(comboUnitPrices({ mode: 'amount', value: 30, groups: [] }, units)).toEqual([335.28, 174.72]);
    });

    it('percent: % off each unit', () => {
      expect(comboUnitPrices({ mode: 'percent', value: 10, groups: [] }, units)).toEqual([319.5, 166.5]);
    });

    it('product: only the group with a discount goes down (fixed or %), never above the list price', () => {
      const half = [group(0, [1]), group(1, [2], { discount: { mode: 'percent', value: 50 } })];
      expect(comboUnitPrices({ mode: 'product', value: null, groups: half }, units)).toEqual([355, 92.5]);
      const fixed = [group(0, [1]), group(1, [2], { discount: { mode: 'fixed', value: 400 } })];
      expect(comboUnitPrices({ mode: 'product', value: null, groups: fixed }, units)).toEqual([355, 185]);
    });

    it('an unknown or empty mode never invents a price', () => {
      expect(comboUnitPrices({ mode: null, value: 30, groups: [] }, units)).toBeNull();
      expect(comboUnitPrices({ mode: 'fixed', value: 30, groups: [] }, units)).toBeNull();
      expect(comboUnitPrices({ mode: 'amount', value: 600, groups: [] }, units)).toBeNull();
      const odd = combo(1, null, 30, [group(0, [1]), group(1, [2])]);
      expect(priceCart([item(1, 1, 355), item(2, 1, 185)], [odd], NOW).total).toBe(540);
    });

    it('is priced from the list price and only built when cheaper than the price promotions', () => {
      const sale = promo(1, 'price', { mode: 'percent', value: 20, productIds: [2] });
      const minus10 = combo(2, 'amount', 10, [group(0, [1]), group(1, [2])]);
      // 355 + 148 (rebajado) = 503 beats 540 − 10 = 530: no combo.
      const noCombo = priceCart([item(1, 1, 355), item(2, 1, 185)], [sale, minus10], NOW);
      expect(noCombo.kits).toEqual([]);
      expect(noCombo.total).toBe(503);
      const minus50 = combo(2, 'amount', 50, [group(0, [1]), group(1, [2])]);
      expect(priceCart([item(1, 1, 355), item(2, 1, 185)], [sale, minus50], NOW).total).toBe(490);
    });

    it('competes with the kits: the one that saves the most, nothing adds up', () => {
      const k = kit(1, 480, [group(0, [1]), group(1, [2])]); // saves 60
      const c = combo(2, 'percent', 10, [group(0, [1]), group(1, [2])]); // saves 54
      expect(priceCart([item(1, 1, 355), item(2, 1, 185)], [k, c], NOW).kits.map(x => x.type)).toEqual(['kit']);
      const c2 = combo(2, 'amount', 70, [group(0, [1]), group(1, [2])]);
      const result = priceCart([item(1, 1, 355), item(2, 1, 185)], [k, c2], NOW);
      expect(result.kits.map(x => x.type)).toEqual(['combo']);
      expect(result.total).toBe(470);
    });

    it('on a tie between a kit and a combo the lowest promocion_id wins', () => {
      const c = combo(1, 'amount', 60, [group(0, [1]), group(1, [2])]);
      const k = kit(2, 480, [group(0, [1]), group(1, [2])]);
      expect(priceCart([item(1, 1, 355), item(2, 1, 185)], [k, c], NOW).kits[0].promotionId).toBe(1);
    });

    it('repeats like the kits, and the rest stays at its base price', () => {
      const c = combo(1, 'product', null, [group(0, [1]), group(1, [2], { discount: { mode: 'fixed', value: 80 } })]);
      const result = priceCart([item(1, 3, 355), item(2, 2, 185)], [c], NOW);
      expect(result.kits.length).toBe(2);
      expect(result.total).toBe(355 * 3 + 80 * 2);
    });

    it('a combo in force with an end date that passed with the page open is not built', () => {
      const c = combo(1, 'amount', 60, [group(0, [1]), group(1, [2])], { end: new Date('2026-12-24T18:00:00Z') });
      expect(priceCart([item(1, 1, 355), item(2, 1, 185)], [c], NOW).total).toBe(540);
    });
  });
});
