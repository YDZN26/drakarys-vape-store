// What the store shows of a combo (spec 09, 4.5; app Spec 25): an example with real
// products, priced by the pricing engine, only when it can be built today. Cards,
// product page and /promotions use it, so they all say the same.

import { Product } from '../models/product.model';
import { CartItemInput, CartPricing, HALF_CENT, roundCents } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { isAvailable } from './model-grouping';

type PriceItems = (items: readonly CartItemInput[]) => CartPricing;

export interface ComboPart {
  product: Product;
  quantity: number;
  /** Index of its group, groups in their order. */
  group: number;
}

export interface ComboExample {
  promotion: Promotion;
  parts: ComboPart[];
  /** Total of those products with the combo, from the pricing engine. */
  total: number;
  /** The same products bought apart, with their price promotions (crossed out). */
  was: number;
  savings: number;
  /** Price of each part's unit inside the combo (same order as parts). */
  unitPrices: number[];
}

/** The groups of a combo in their order. */
export function comboGroups(combo: Promotion): Promotion['groups'] {
  return [...combo.groups].sort((a, b) => a.order - b.order || a.id - b.id);
}

/** Products of a group that can be bought today for it (available, enough stock), cheapest first. */
export function groupChoices(
  group: Promotion['groups'][number],
  products: ReadonlyMap<number, Product>,
  basePrice: (p: Product) => number,
): Product[] {
  return [...new Set(group.productIds)]
    .map(id => products.get(id))
    .filter((p): p is Product => !!p && isAvailable(p) && p.stock >= group.quantity)
    .sort((a, b) => basePrice(a) - basePrice(b) || a.id - b.id);
}

/**
 * Prices a choice of one product per group. null when the engine does not build the
 * combo with them (a price promotion or a kit is cheaper, or the combo is not valid).
 */
export function priceCombo(combo: Promotion, parts: readonly ComboPart[], priceItems: PriceItems): ComboExample | null {
  const items = parts.map(p => ({ productId: p.product.id, listPrice: p.product.price, quantity: p.quantity }));
  const result = priceItems(items);
  const built = result.kits.find(k => k.promotionId === combo.id);
  if (!built) return null;
  const was = roundCents(items.reduce((sum, item) => sum + priceItems([item]).total, 0));
  if (result.total >= was - HALF_CENT) return null;
  const unitPrices = parts.map(p => built.units.find(u => u.productId === p.product.id)?.share ?? p.product.price);
  return { promotion: combo, parts: [...parts], total: result.total, was, savings: roundCents(was - result.total), unitPrices };
}

/**
 * An example of the combo that can be built today: in each group the cheapest product
 * that can be bought. `only` limits the groups that have some of those products (the
 * model of a card, the variant of a product page) to them.
 */
export function comboExample(
  combo: Promotion,
  products: ReadonlyMap<number, Product>,
  basePrice: (p: Product) => number,
  priceItems: PriceItems,
  only: ReadonlySet<number> | null = null,
): ComboExample | null {
  const parts: ComboPart[] = [];
  for (const [index, group] of comboGroups(combo).entries()) {
    const limited = only && group.productIds.some(id => only.has(id));
    const choice = groupChoices(group, products, basePrice).find(p => !limited || only!.has(p.id));
    if (!choice) return null;
    parts.push({ product: choice, quantity: group.quantity, group: index });
  }
  return parts.length ? priceCombo(combo, parts, priceItems) : null;
}
