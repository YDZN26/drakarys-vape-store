// Single pricing engine of the web (spec 09, 4.5). Written from the rules in
// docs/plans/09-pos-pricing-notes.md, not copied from the sales app. Pure functions,
// no Angular, so cards, product, promotions and cart all get the same numbers.

import { Promotion } from './promotion.model';

/** Differences of half a cent or less do not count as "cheaper" or "saves". */
export const HALF_CENT = 0.005;

/** Everything is rounded to cents: × 100, nearest whole number, ÷ 100. */
export function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/** Price after a price promotion: percent off the list price, or a fixed price. */
export function discountedPrice(listPrice: number, mode: 'fixed' | 'percent', value: number): number {
  return mode === 'percent' ? roundCents(listPrice * (1 - value / 100)) : roundCents(value);
}

/**
 * The database only returns the promotions in force. The device clock is used only
 * to notice that one ended while the page was open (end time reached).
 */
export function hasEnded(promotion: Pick<Promotion, 'end'>, now: Date): boolean {
  return !!promotion.end && promotion.end.getTime() <= now.getTime();
}

export interface BasePrice {
  /** Price of one unit outside any kit: the list price or the lowest price promotion. */
  price: number;
  listPrice: number;
  /** Price promotion that gives this price, or null. */
  promotionId: number | null;
}

/** Price promotions newest first: on an exact tie the newest one wins, as in the app. */
function pricePromotionsInOrder(promotions: readonly Promotion[], now: Date): Promotion[] {
  return promotions
    .filter(p => p.kind === 'price' && !hasEnded(p, now) && p.mode !== null && p.value !== null)
    .sort((a, b) => b.id - a.id);
}

/** Kits oldest first, with a price above 0 and at least one group. */
function kitsInOrder(promotions: readonly Promotion[], now: Date): Promotion[] {
  return promotions
    .filter(p => p.kind === 'kit' && !hasEnded(p, now) && (p.kitPrice ?? 0) > 0 && p.groups.length > 0)
    .sort((a, b) => a.id - b.id);
}

function basePriceFrom(productId: number, listPrice: number, ordered: Promotion[]): BasePrice {
  let best: BasePrice = { price: listPrice, listPrice, promotionId: null };
  for (const promotion of ordered) {
    if (!promotion.productIds.includes(productId)) continue;
    const price = discountedPrice(listPrice, promotion.mode!, promotion.value!);
    // Above 0 and lower by more than half a cent; on a tie the earlier (newer) one stays.
    if (price > 0 && price < best.price - HALF_CENT) {
      best = { price, listPrice, promotionId: promotion.id };
    }
  }
  return best;
}

/** Base price of one product, for cards and product pages. */
export function basePriceOf(productId: number, listPrice: number, promotions: readonly Promotion[], now = new Date()): BasePrice {
  return basePriceFrom(productId, listPrice, pricePromotionsInOrder(promotions, now));
}

export interface CartItemInput {
  productId: number;
  listPrice: number;
  quantity: number;
}

export interface KitUnit {
  productId: number;
  listPrice: number;
  basePrice: number;
  /** Part of the kit price for this unit (proportional to its base price). */
  share: number;
}

export interface KitResult {
  promotionId: number;
  name: string;
  /** 1, 2, 3... with ONE counter for the whole cart, in the order the kits are built (as the app). */
  number: number;
  kitPrice: number;
  units: KitUnit[];
  /** Base prices of its units minus the kit price (used to choose the kits). */
  savings: number;
  /** Sum of the list prices of its units. */
  normalPrice: number;
  /** Discount shown for the kit (WhatsApp order, 4.7): normalPrice − kitPrice. */
  discount: number;
}

export interface LineResult {
  productId: number;
  quantity: number;
  listPrice: number;
  /** Base price: list price or price promotion. */
  unitPrice: number;
  pricePromotionId: number | null;
  total: number;
}

export interface CartPricing {
  kits: KitResult[];
  /** Units outside the kits, at their base price. */
  lines: LineResult[];
  /** What the customer pays. */
  total: number;
  /** Sum of list prices. */
  normalTotal: number;
  /** normalTotal − total. */
  savings: number;
}

interface Unit {
  productId: number;
  basePrice: number;
}

/**
 * Tries to fill a kit with what is left in the cart. Groups in their order; in each
 * group the units with the highest base price go first (the customer saves more),
 * and on equal prices the lowest producto_id. Returns null if any group is short.
 */
function fillKit(kit: Promotion, left: Map<number, number>, bases: Map<number, BasePrice>): Unit[] | null {
  const available = new Map(left);
  const units: Unit[] = [];
  const groups = [...kit.groups].sort((x, y) => x.order - y.order || x.id - y.id);
  for (const group of groups) {
    const candidates = group.productIds
      .filter((id, index, all) => all.indexOf(id) === index && (available.get(id) ?? 0) > 0 && bases.has(id))
      .sort((a, b) => bases.get(b)!.price - bases.get(a)!.price || a - b);
    let needed = group.quantity;
    for (const productId of candidates) {
      while (needed > 0 && (available.get(productId) ?? 0) > 0) {
        units.push({ productId, basePrice: bases.get(productId)!.price });
        available.set(productId, available.get(productId)! - 1);
        needed--;
      }
      if (needed === 0) break;
    }
    if (needed > 0) return null;
  }
  return units;
}

/**
 * Splits a kit price among its units in proportion to their base price, rounded to
 * cents. The rounding difference goes to the last unit, and no unit goes above its
 * base price (anything above is passed to the units before it that still have room).
 */
export function splitKitPrice(total: number, weights: readonly number[], caps: readonly number[] = weights): number[] {
  const count = weights.length;
  if (count === 0) return [];
  const sum = weights.reduce((acc, w) => acc + w, 0);
  const shares = weights.map(w => (sum > 0 ? roundCents((total * w) / sum) : roundCents(total / count)));
  shares[count - 1] = roundCents(total - shares.slice(0, count - 1).reduce((acc, s) => acc + s, 0));
  for (let i = count - 1; i >= 0; i--) {
    const extra = roundCents(shares[i] - caps[i]);
    if (extra <= 0) continue;
    shares[i] = caps[i];
    let left = extra;
    for (let k = count - 1; k >= 0 && left > 0; k--) {
      if (k === i) continue;
      const room = roundCents(caps[k] - shares[k]);
      if (room <= 0) continue;
      const moved = Math.min(room, left);
      shares[k] = roundCents(shares[k] + moved);
      left = roundCents(left - moved);
    }
  }
  return shares;
}

/**
 * Prices a cart (spec 09, 4.5 and the notes):
 * - Each product starts at its base price (list or lowest price promotion).
 * - Kits repeat in rounds: each round tries every kit with the units left, builds the
 *   one that saves the most (on a tie, the lowest promocion_id; a later kit must save
 *   more than half a cent more to replace it) and takes its units out. It ends when no
 *   kit saves more than half a cent. A unit inside a kit pays the kit price and loses
 *   its price promotion; units outside keep it.
 * - The rest is charged at the base price.
 */
export function priceCart(items: readonly CartItemInput[], promotions: readonly Promotion[], now = new Date()): CartPricing {
  const pricePromotions = pricePromotionsInOrder(promotions, now);
  const kits = kitsInOrder(promotions, now);

  const left = new Map<number, number>();
  const bases = new Map<number, BasePrice>();
  for (const item of items) {
    if (item.quantity <= 0) continue;
    left.set(item.productId, (left.get(item.productId) ?? 0) + item.quantity);
    if (!bases.has(item.productId)) bases.set(item.productId, basePriceFrom(item.productId, item.listPrice, pricePromotions));
  }

  const built: KitResult[] = [];
  for (;;) {
    let best: { kit: Promotion; units: Unit[]; savings: number } | null = null;
    for (const kit of kits) {
      const units = fillKit(kit, left, bases);
      if (!units) continue;
      const savings = roundCents(units.reduce((acc, u) => acc + u.basePrice, 0) - kit.kitPrice!);
      if (savings <= HALF_CENT) continue;
      if (!best || savings > best.savings + HALF_CENT) best = { kit, units, savings };
    }
    if (!best) break;
    for (const unit of best.units) left.set(unit.productId, left.get(unit.productId)! - 1);
    const shares = splitKitPrice(best.kit.kitPrice!, best.units.map(u => u.basePrice));
    const normalPrice = roundCents(best.units.reduce((acc, u) => acc + bases.get(u.productId)!.listPrice, 0));
    built.push({
      promotionId: best.kit.id,
      name: best.kit.name,
      number: built.length + 1,
      kitPrice: best.kit.kitPrice!,
      units: best.units.map((u, i) => ({
        productId: u.productId,
        listPrice: bases.get(u.productId)!.listPrice,
        basePrice: u.basePrice,
        share: shares[i],
      })),
      savings: best.savings,
      normalPrice,
      discount: roundCents(normalPrice - best.kit.kitPrice!),
    });
  }

  const lines: LineResult[] = [];
  for (const [productId, quantity] of left) {
    if (quantity <= 0) continue;
    const base = bases.get(productId)!;
    lines.push({
      productId,
      quantity,
      listPrice: base.listPrice,
      unitPrice: base.price,
      pricePromotionId: base.promotionId,
      total: roundCents(base.price * quantity),
    });
  }

  const total = roundCents(built.reduce((acc, k) => acc + k.kitPrice, 0) + lines.reduce((acc, l) => acc + l.total, 0));
  const normalTotal = roundCents(items.reduce((acc, i) => acc + (i.quantity > 0 ? i.listPrice * i.quantity : 0), 0));
  return { kits: built, lines, total, normalTotal, savings: roundCents(normalTotal - total) };
}

export interface PriceChange {
  productId: number;
  before: number;
  after: number;
}

/** What each product costs in a result: kit shares plus units outside kits. */
function chargedByProduct(result: CartPricing): Map<number, number> {
  const charged = new Map<number, number>();
  const add = (id: number, amount: number) => charged.set(id, roundCents((charged.get(id) ?? 0) + amount));
  result.kits.forEach(kit => kit.units.forEach(unit => add(unit.productId, unit.share)));
  result.lines.forEach(line => add(line.productId, line.total));
  return charged;
}

/** Products whose price changed between two results (for "the promotion ended"). */
export function priceChanges(before: CartPricing, after: CartPricing): PriceChange[] {
  const a = chargedByProduct(before);
  const b = chargedByProduct(after);
  const ids = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y);
  return ids
    .map(productId => ({ productId, before: a.get(productId) ?? 0, after: b.get(productId) ?? 0 }))
    .filter(change => Math.abs(change.after - change.before) > HALF_CENT);
}
