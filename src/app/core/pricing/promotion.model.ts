/** A promotion as read from the database (spec 09, 4.5). Managed only in the sales app. */
export interface Promotion {
  id: number;
  name: string;
  /**
   * "kit": a set price for one or more groups.
   * "price": a lower price for some products.
   * "combo": groups bought together lower the price, without a set final price.
   * Any other type in the database is left out when reading (never guessed).
   */
  kind: 'kit' | 'price' | 'combo';
  /** Kit price (kits only). */
  kitPrice: number | null;
  /**
   * Price promotions: the general discount ("fixed" price or "percent" off), or null
   * when every product has its own.
   * Combos: "amount" (Bs. off the total), "percent" (% off the total) or "product"
   * (the groups with their own discount go down). null: unknown mode, the combo is ignored.
   */
  mode: PromotionMode | null;
  /** Fixed price or Bs. off, or percent off. null when the mode needs no value. */
  value: number | null;
  start: Date;
  /** null: no end date. */
  end: Date | null;
  active: boolean;
  /** Kit and combo groups, in the order of `promocion_grupo.orden`. Empty for price promotions. */
  groups: PromotionGroup[];
  /** Products of a price promotion. Empty for kits and combos (their products are in the groups). */
  productIds: number[];
  /** Price promotions: products with their own discount, which wins over the general one. */
  productDiscounts?: Readonly<Record<number, Discount>>;
}

export type PromotionMode = 'fixed' | 'percent' | 'amount' | 'product';

/** A discount of one product (price promotion) or of one combo group ("product" combos). */
export interface Discount {
  mode: 'fixed' | 'percent';
  value: number;
}

export interface PromotionGroup {
  id: number;
  name: string;
  quantity: number;
  order: number;
  productIds: number[];
  /** "product" combos: how much this group goes down; null for the groups at their normal price. */
  discount?: Discount | null;
}
