import { Promotion } from './promotion.model';
import {
  CartItemInput,
  basePriceOf,
  discountedPrice,
  hasEnded,
  priceCart,
  priceChanges,
  roundCents,
  splitKitPrice,
} from './pricing-engine';

const NOW = new Date('2026-12-24T16:00:00Z');
const YESTERDAY = new Date('2026-12-23T16:00:00Z');

function kit(id: number, kitPrice: number, groups: { quantity: number; productIds: number[] }[], extra: Partial<Promotion> = {}): Promotion {
  return {
    id, name: `Kit ${id}`, kind: 'kit', kitPrice, mode: null, value: null, start: YESTERDAY, end: null, active: true,
    groups: groups.map((g, i) => ({ id: id * 10 + i, name: `G${i}`, order: i + 1, ...g })), productIds: [], ...extra,
  };
}

function priceOff(id: number, mode: 'fixed' | 'percent', value: number, productIds: number[], extra: Partial<Promotion> = {}): Promotion {
  return {
    id, name: `Rebaja ${id}`, kind: 'price', kitPrice: null, mode, value, start: YESTERDAY, end: null, active: true,
    groups: [], productIds, ...extra,
  };
}

const item = (productId: number, quantity: number, listPrice: number): CartItemInput => ({ productId, quantity, listPrice });

const shuffled = <T>(list: T[]): T[] => [...list].reverse();

describe('pricing engine (spec 09, 4.5)', () => {
  describe('the 7 totals of 4.5, with the prices and promotions of 23–24 Dec 2026', () => {
    // Fixed data copied from the database (read only): ids and prices of that day.
    const BATTERY_ECO2 = 36; // Bs. 185
    const CARTRIDGES_ECO2 = [37, 38, 39, 40, 41]; // Bs. 185 each (part of the 44 in the group)
    const BATTERY_ECO3 = 578; // Bs. 235, with Eco II adapter
    const CARTRIDGES_ECO3 = [579, 580, 581]; // Bs. 235 each (part of the 19 in the group)
    const KIT_ECO3_SEALED = 617; // Bs. 405, a product, not a promotion
    const MAXBAR = [147, 148, 231, 232, 277, 278]; // Bs. 285, "Promo Navideña" Bs. 199

    const real: Promotion[] = [
      kit(3, 335, [{ quantity: 1, productIds: [BATTERY_ECO2] }, { quantity: 1, productIds: CARTRIDGES_ECO2 }], { name: 'Life Pod Eco II Kit' }),
      kit(8, 435, [{ quantity: 1, productIds: [BATTERY_ECO3] }, { quantity: 1, productIds: CARTRIDGES_ECO3 }], {
        name: 'Life Pod Kit Eco III + Adaptador Eco II',
      }),
      priceOff(9, 'fixed', 199, MAXBAR, { name: 'Promo Navideña', end: new Date('2027-01-01T03:59:59Z') }),
    ];

    const cases: [string, CartItemInput[], number][] = [
      ['1 batería Eco II + 1 cartucho Eco II', [item(36, 1, 185), item(37, 1, 185)], 335],
      ['1 batería Eco II + 2 cartuchos Eco II', [item(36, 1, 185), item(37, 1, 185), item(38, 1, 185)], 520],
      ['2 baterías Eco II + 2 cartuchos Eco II', [item(36, 2, 185), item(37, 1, 185), item(38, 1, 185)], 670],
      ['3 cartuchos Eco II', [item(37, 1, 185), item(38, 1, 185), item(39, 1, 185)], 555],
      ['1 batería Eco III con adaptador + 1 cartucho Eco III', [item(578, 1, 235), item(579, 1, 235)], 435],
      ['1 batería Eco III con adaptador + 1 cartucho Eco II', [item(578, 1, 235), item(37, 1, 185)], 420],
      ['1 Kit Life Pod Eco III sellado', [item(KIT_ECO3_SEALED, 1, 405)], 405],
    ];
    for (const [label, items, total] of cases) {
      it(`${label}: Bs. ${total}`, () => {
        expect(priceCart(items, real, NOW).total).toBe(total);
        // The order of the cart and of the promotions does not matter.
        expect(priceCart(shuffled(items), shuffled(real), NOW).total).toBe(total);
      });
    }

    it('the kit discount for the order is list prices − kit price (Bs. 35)', () => {
      const result = priceCart([item(36, 1, 185), item(37, 1, 185)], real, NOW);
      expect(result.kits.map(k => [k.name, k.normalPrice, k.discount])).toEqual([['Life Pod Eco II Kit', 370, 35]]);
    });

    it('Promo Navideña: Bs. 199 instead of 285', () => {
      const result = priceCart([item(147, 2, 285)], real, NOW);
      expect(result.lines[0]).toEqual(jasmine.objectContaining({ unitPrice: 199, pricePromotionId: 9, total: 398 }));
      expect(result.savings).toBe(172);
    });

    it('a cart with two different kit promotions numbers its kits with one counter (as the app)', () => {
      const result = priceCart(
        [item(36, 2, 185), item(37, 2, 185), item(578, 2, 235), item(579, 2, 235)],
        shuffled(real),
        NOW,
      );
      expect(result.kits.map(k => [k.promotionId, k.number])).toEqual([[3, 1], [3, 2], [8, 3], [8, 4]]);
      expect(result.total).toBe(335 * 2 + 435 * 2);
    });
  });

  describe('the app cases (notes, section 4), with the same figures', () => {
    const BATTERY = 1;
    const CARTRIDGE_A = 2;
    const CARTRIDGE_B = 3;
    const FIT = 4;
    const OTHER = 5;
    const KIT_ECO = kit(10, 335, [{ quantity: 1, productIds: [BATTERY] }, { quantity: 1, productIds: [CARTRIDGE_A, CARTRIDGE_B] }]);
    const FIT_10 = priceOff(20, 'percent', 10, [FIT]);

    it('1. one battery and one cartridge build the Bs. 335 kit, split 167.50 + 167.50', () => {
      const r = priceCart([item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 185)], [KIT_ECO], NOW);
      expect(r.kits.length).toBe(1);
      expect(r.lines.length).toBe(0);
      expect(r.kits[0].discount).toBe(35);
      expect(r.kits[0].units.map(u => u.share)).toEqual([167.5, 167.5]);
      expect(r.total).toBe(335);
      expect(r.savings).toBe(35);
    });

    it('2. kit plus a product with −10 %: total Bs. 591.50, savings Bs. 63.50', () => {
      const r = priceCart([item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 185), item(FIT, 1, 285)], [KIT_ECO, FIT_10], NOW);
      expect(r.total).toBe(591.5);
      expect(r.normalTotal).toBe(655);
      expect(r.savings).toBe(63.5);
      expect(r.lines[0]).toEqual(jasmine.objectContaining({ productId: FIT, unitPrice: 256.5, pricePromotionId: 20 }));
    });

    it('3. two batteries and one cartridge: one kit and one loose battery', () => {
      const r = priceCart([item(BATTERY, 2, 185), item(CARTRIDGE_A, 1, 185)], [KIT_ECO], NOW);
      expect(r.kits.length).toBe(1);
      expect(r.lines).toEqual([jasmine.objectContaining({ productId: BATTERY, quantity: 1, unitPrice: 185, pricePromotionId: null })]);
    });

    it('4. two batteries and two cartridges: two kits, numbered 1 and 2', () => {
      const r = priceCart([item(BATTERY, 2, 185), item(CARTRIDGE_A, 1, 185), item(CARTRIDGE_B, 1, 185)], [KIT_ECO], NOW);
      expect(r.kits.map(k => k.number)).toEqual([1, 2]);
      expect(r.total).toBe(670);
    });

    it('5. each group takes the unit with the highest base price', () => {
      const r = priceCart([item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 150), item(CARTRIDGE_B, 1, 185)], [KIT_ECO], NOW);
      expect(r.kits[0].units.map(u => u.productId)).toEqual([BATTERY, CARTRIDGE_B]);
      expect(r.lines[0].productId).toBe(CARTRIDGE_A);
    });

    it('6. no kit when the price promotion is already cheaper', () => {
      const strong = priceOff(21, 'fixed', 150, [BATTERY, CARTRIDGE_A]);
      const r = priceCart([item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 185)], [KIT_ECO, strong], NOW);
      expect(r.kits.length).toBe(0);
      expect(r.total).toBe(300);
      expect(r.lines.every(l => l.pricePromotionId === 21)).toBeTrue();
    });

    it('7. the kit is built on the promotion price when it still saves', () => {
      const small = priceOff(22, 'fixed', 180, [BATTERY]);
      const r = priceCart([item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 185)], [KIT_ECO, small], NOW);
      expect(r.kits.length).toBe(1);
      expect(r.kits[0].normalPrice).toBe(370);
      expect(r.kits[0].units.map(u => u.share)).toEqual([165.21, 169.79]);
      expect(r.total).toBe(335);
    });

    it('8. between two competing kits, the one that saves more wins', () => {
      const expensive = kit(11, 360, [{ quantity: 1, productIds: [BATTERY] }, { quantity: 1, productIds: [CARTRIDGE_A] }]);
      const r = priceCart([item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 185)], [expensive, KIT_ECO], NOW);
      expect(r.kits.map(k => k.promotionId)).toEqual([10]);
    });

    it('9. between two price promotions, the lowest price wins', () => {
      const r = priceCart([item(FIT, 1, 285)], [FIT_10, priceOff(23, 'fixed', 250, [FIT])], NOW);
      expect(r.lines[0]).toEqual(jasmine.objectContaining({ unitPrice: 250, pricePromotionId: 23 }));
    });

    it('10. promotions that ended are ignored (the database already leaves out the others)', () => {
      const ended = priceOff(25, 'percent', 50, [CARTRIDGE_A], { end: new Date('2026-12-22T03:59:59Z') });
      const r = priceCart([item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 185)], [ended], NOW);
      expect(r.total).toBe(370);
      expect(r.savings).toBe(0);
    });

    it('11. the split rounds to cents and the difference goes to the last unit', () => {
      const three = kit(13, 100, [{ quantity: 3, productIds: [OTHER] }]);
      const r = priceCart([item(OTHER, 3, 40)], [three], NOW);
      expect(r.kits[0].units.map(u => u.share)).toEqual([33.33, 33.33, 33.34]);
      expect(r.total).toBe(100);
    });

    it('12. the split never leaves a unit above its base price', () => {
      expect(splitKitPrice(30.01, [10, 10, 10.02])).toEqual([10, 10, 10.01]);
      const parts = splitKitPrice(19.99, [10, 10]);
      expect(parts[1]).toBeLessThanOrEqual(10);
      expect(roundCents(parts.reduce((s, x) => s + x, 0))).toBe(19.99);
      const bases = [95.09, 291.19, 142.43, 1.48];
      const adjusted = splitKitPrice(529.98, bases);
      adjusted.forEach((x, i) => expect(x).toBeLessThanOrEqual(bases[i]));
      expect(roundCents(adjusted.reduce((s, x) => s + x, 0))).toBe(529.98);
    });

    it('20. price changes when a promotion ends', () => {
      const cart = [item(BATTERY, 1, 185), item(CARTRIDGE_A, 1, 185), item(FIT, 1, 285)];
      const before = priceCart(cart, [KIT_ECO, FIT_10], NOW);
      const after = priceCart(cart, [KIT_ECO], NOW);
      expect(priceChanges(before, after)).toEqual([{ productId: FIT, before: 256.5, after: 285 }]);
      expect(after.total).toBe(620);
    });
  });

  describe('rules of the notes', () => {
    it('rounds to cents: 12.5 % off Bs. 185 is Bs. 161.88', () => {
      expect(discountedPrice(185, 'percent', 12.5)).toBe(161.88);
      expect(discountedPrice(185, 'percent', 33.33)).toBe(123.34);
      expect(discountedPrice(185, 'fixed', 99.999)).toBe(100);
    });

    it('a price promotion counts only above 0 and lower by more than half a cent', () => {
      expect(basePriceOf(1, 100, [priceOff(1, 'fixed', 0, [1])], NOW).promotionId).toBeNull();
      expect(basePriceOf(1, 100, [priceOff(1, 'fixed', 99.996, [1])], NOW).promotionId).toBeNull();
      expect(basePriceOf(1, 100, [priceOff(1, 'fixed', 120, [1])], NOW).promotionId).toBeNull();
      expect(basePriceOf(1, 100, [priceOff(1, 'fixed', 99.99, [1])], NOW).price).toBe(99.99);
    });

    it('exact tie between price promotions: the newest wins, whatever the order of the data', () => {
      const older = priceOff(9, 'fixed', 199, [147]);
      const newer = priceOff(12, 'percent', 30.175438596, [147]); // 285 × (1 − 0.30175…) = 199.00
      expect(discountedPrice(285, 'percent', 30.175438596)).toBe(199);
      expect(basePriceOf(147, 285, [older, newer], NOW).promotionId).toBe(12);
      expect(basePriceOf(147, 285, [newer, older], NOW).promotionId).toBe(12);
    });

    it('tie between kits: the lowest promocion_id, whatever the order of the data', () => {
      const a = kit(30, 300, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [2] }]);
      const b = kit(31, 300, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [2] }]);
      const cart = [item(1, 1, 185), item(2, 1, 185)];
      expect(priceCart(cart, [a, b], NOW).kits.map(k => k.promotionId)).toEqual([30]);
      expect(priceCart(cart, [b, a], NOW).kits.map(k => k.promotionId)).toEqual([30]);
    });

    it('a later kit must save more than half a cent more to replace the chosen one', () => {
      const first = kit(40, 300, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [2] }]);
      const almost = kit(41, 299.996, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [2] }]);
      const better = kit(42, 299.99, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [2] }]);
      const cart = [item(1, 1, 185), item(2, 1, 185)];
      expect(priceCart(cart, [first, almost], NOW).kits[0].promotionId).toBe(40);
      expect(priceCart(cart, [first, better], NOW).kits[0].promotionId).toBe(42);
    });

    it('kits repeat round after round while the units last (3 rounds)', () => {
      const k = kit(50, 300, [{ quantity: 1, productIds: [1] }, { quantity: 2, productIds: [2, 3] }]);
      const r = priceCart([item(1, 4, 150), item(2, 3, 100), item(3, 4, 100)], [k], NOW);
      expect(r.kits.map(x => x.number)).toEqual([1, 2, 3]);
      expect(r.lines.map(l => [l.productId, l.quantity])).toEqual([[1, 1], [3, 1]]);
      expect(r.total).toBe(300 * 3 + 150 + 100);
    });

    it('a product that serves two kits goes to the one that saves the most in each round', () => {
      const cartridgeKit = kit(60, 300, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [2] }]); // saves 70
      const bigKit = kit(61, 400, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [3] }]); // saves 85
      const r = priceCart([item(1, 1, 185), item(2, 1, 185), item(3, 1, 300)], [cartridgeKit, bigKit], NOW);
      expect(r.kits.map(k => k.promotionId)).toEqual([61]);
      expect(r.lines.map(l => l.productId)).toEqual([2]);
    });

    it('units inside a kit lose their price promotion; units outside keep it', () => {
      const k = kit(70, 335, [{ quantity: 1, productIds: [1] }, { quantity: 1, productIds: [2] }]);
      const off = priceOff(71, 'fixed', 180, [1]);
      const r = priceCart([item(1, 2, 185), item(2, 1, 185)], [k, off], NOW);
      expect(r.kits.length).toBe(1);
      expect(r.lines).toEqual([jasmine.objectContaining({ productId: 1, quantity: 1, unitPrice: 180, pricePromotionId: 71 })]);
      expect(r.total).toBe(335 + 180);
    });

    it('a promotion ends exactly at its end time (device clock, page left open)', () => {
      const end = new Date('2026-12-24T16:00:00Z');
      expect(hasEnded({ end }, new Date(end.getTime() - 1))).toBeFalse();
      expect(hasEnded({ end }, end)).toBeTrue();
      expect(hasEnded({ end: null }, end)).toBeFalse();
      const off = priceOff(80, 'fixed', 100, [1], { end });
      expect(priceCart([item(1, 1, 185)], [off], new Date(end.getTime() - 1)).total).toBe(100);
      expect(priceCart([item(1, 1, 185)], [off], end).total).toBe(185);
    });

    it('kits with price 0 or no groups are ignored; an empty cart costs 0', () => {
      const zero = kit(90, 0, [{ quantity: 1, productIds: [1] }]);
      const empty = kit(91, 100, []);
      expect(priceCart([item(1, 1, 185)], [zero, empty], NOW).total).toBe(185);
      expect(priceCart([], [zero], NOW)).toEqual({ kits: [], lines: [], total: 0, normalTotal: 0, savings: 0 });
    });
  });
});
