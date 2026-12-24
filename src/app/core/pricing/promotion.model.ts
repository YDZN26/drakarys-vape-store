/** A promotion as read from the database (spec 09, 4.5). Managed only in the sales app. */
export interface Promotion {
  id: number;
  name: string;
  /** "kit": a set price for one or more groups; "price": a lower price for some products. */
  kind: 'kit' | 'price';
  /** Kit price (kits only). */
  kitPrice: number | null;
  /** How a price promotion lowers the price (price promotions only). */
  mode: 'fixed' | 'percent' | null;
  /** Fixed price in Bs., or percent off (price promotions only). */
  value: number | null;
  start: Date;
  /** null: no end date. */
  end: Date | null;
  active: boolean;
  /** Kit groups, in the order of `promocion_grupo.orden`. Empty for price promotions. */
  groups: PromotionGroup[];
  /** Products of a price promotion. Empty for kits (their products are in the groups). */
  productIds: number[];
}

export interface PromotionGroup {
  id: number;
  name: string;
  quantity: number;
  order: number;
  productIds: number[];
}
