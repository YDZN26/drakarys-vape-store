// "Llévalo en combo" on the product page (spec 09, 4.5; app Spec 25). Pure functions:
// what the combo still needs, what the customer can choose for it, and the total and
// savings from the pricing engine. No battery texts: a combo can join anything.

import { ComboExample, ComboPart, comboGroups, groupChoices, priceCombo } from '../core/catalog-data/combo-view';
import { Product } from '../core/models/product.model';
import { CartItemInput, CartPricing, HALF_CENT } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';

type PriceItems = (items: readonly CartItemInput[]) => CartPricing;

export interface ProductComboGroup {
  /** Index of the group, groups in their order. */
  group: number;
  name: string;
  quantity: number;
  /** What can be bought today for it with this combo, cheapest first. More than one: the customer chooses. */
  choices: Product[];
}

export interface ProductComboOffer {
  promotion: Promotion;
  /** Group of this product and how many units of it the combo takes. */
  ownGroup: number;
  ownQuantity: number;
  /** The other groups: what is missing. */
  others: ProductComboGroup[];
}

export interface ComboContext {
  combos: readonly Promotion[];
  products: ReadonlyMap<number, Product>;
  basePrice: (p: Product) => number;
  priceItems: PriceItems;
}

function partsOf(offer: ProductComboOffer, variant: Product, chosen: ReadonlyMap<number, Product>): ComboPart[] {
  const parts: ComboPart[] = [{ product: variant, quantity: offer.ownQuantity, group: offer.ownGroup }];
  for (const g of offer.others) parts.push({ product: chosen.get(g.group) ?? g.choices[0], quantity: g.quantity, group: g.group });
  return parts.sort((a, b) => a.group - b.group);
}

/**
 * The combo of this variant that can be built today; more than one: the one whose
 * cheapest example saves the most (on a tie, the oldest). In each other group only the
 * products the combo is built with are offered.
 */
export function productCombo(variant: Product, ctx: ComboContext): ProductComboOffer | null {
  let best: { offer: ProductComboOffer; savings: number } | null = null;
  for (const combo of ctx.combos) {
    const groups = comboGroups(combo);
    const ownGroup = groups.findIndex(g => g.productIds.includes(variant.id));
    if (ownGroup < 0 || variant.stock < groups[ownGroup].quantity) continue;
    const others: ProductComboGroup[] = groups
      .map((g, group) => ({ group, name: g.name, quantity: g.quantity, choices: groupChoices(g, ctx.products, ctx.basePrice) }))
      .filter(g => g.group !== ownGroup);
    if (others.some(g => !g.choices.length)) continue;
    const offer: ProductComboOffer = { promotion: combo, ownGroup, ownQuantity: groups[ownGroup].quantity, others };
    // Keep, in each group, the choices that build the combo with the cheapest of the others.
    for (const g of others) {
      g.choices = g.choices.filter(choice => !!priceCombo(combo, partsOf(offer, variant, new Map([[g.group, choice]])), ctx.priceItems));
    }
    if (others.some(g => !g.choices.length)) continue;
    const example = priceCombo(combo, partsOf(offer, variant, new Map()), ctx.priceItems);
    if (!example || (best && example.savings <= best.savings + HALF_CENT)) continue;
    best = { offer, savings: example.savings };
  }
  return best?.offer ?? null;
}

/** Total and savings of the combo with what the customer chose (the cheapest by default). */
export function comboSelection(
  offer: ProductComboOffer,
  variant: Product,
  chosen: ReadonlyMap<number, Product>,
  priceItems: PriceItems,
): ComboExample | null {
  return priceCombo(offer.promotion, partsOf(offer, variant, chosen), priceItems);
}
