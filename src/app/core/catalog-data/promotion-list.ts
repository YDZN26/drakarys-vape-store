// What /promotions and the home "Por tiempo limitado" strip show (spec 09, 9.66–9.69).
// Only what can be bought today, everything from the promotions of the app and the
// pricing engine: a kit created in the app shows up here without code changes.

import { Product } from '../models/product.model';
import { BasePrice, CartItemInput, CartPricing, HALF_CENT } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { ComboExample, comboExample, comboGroups } from './combo-view';
import { isAvailable } from './model-grouping';
import { ModelPricing, ModelView, TimedOffer, kitPartnerOf } from './model-view';

type PriceItems = (items: readonly CartItemInput[]) => CartPricing;

export interface KitOfferPart {
  product: Product;
  quantity: number;
  role: 'battery' | 'cartridge' | null;
}

export interface KitOffer {
  promotion: Promotion;
  /** One product per group: the cheapest available one, the same "Elegir sabor" opens. */
  parts: KitOfferPart[];
  /** Total of those products with the kit, from the pricing engine. */
  total: number;
  /** The same products bought apart (crossed out). */
  was: number;
  /** Product "Elegir sabor" opens, and the battery marked there (null: no battery in the kit). */
  productId: number;
  batteryId: number | null;
  /** Model of the product it opens (photo, puffs). */
  model: ModelView | null;
  /** "Batería, adaptador y un cartucho…": the battery name says it brings an adapter. */
  withAdapter: boolean;
}

export interface PriceOffer {
  model: ModelView;
  /** The cheapest variant on that promotion: the card opens it. */
  product: Product;
  price: number;
  was: number;
  /** null for "Más ofertas" (no end date). */
  offer: TimedOffer | null;
  promotionName: string;
  /** Every available variant of the model has this price: the card names the model, never one flavor. */
  coversAll: boolean;
}

export interface ComboGroupView {
  /** Group name in the app. */
  name: string;
  quantity: number;
  /** Models with something that can be bought today for this group. */
  models: ModelView[];
}

export interface ComboOffer {
  promotion: Promotion;
  groups: ComboGroupView[];
  /** An example with the cheapest products, priced by the engine (real and crossed-out price). */
  example: ComboExample;
  /** Model of the first product of the example (photo; the card opens that product). */
  model: ModelView | null;
}

export interface PromotionList {
  kits: KitOffer[];
  /** Combos that can be built today. */
  combos: ComboOffer[];
  /** With an end date, the one that ends first first. */
  timed: PriceOffer[];
  /** Without an end date. */
  others: PriceOffer[];
}

export const NO_PROMOTIONS: PromotionList = { kits: [], combos: [], timed: [], others: [] };

function basePriceOf(pricing: ModelPricing, product: Product): BasePrice {
  return pricing.prices?.get(product.id) ?? { price: product.price, listPrice: product.price, promotionId: null };
}

function modelOf(models: readonly ModelView[], productId: number): ModelView | null {
  return models.find(m => m.variants.some(v => v.id === productId)) ?? null;
}

function kitOffer(kit: Promotion, products: ReadonlyMap<number, Product>, models: readonly ModelView[], pricing: ModelPricing, priceItems: PriceItems): KitOffer | null {
  const parts: KitOfferPart[] = [];
  for (const group of [...kit.groups].sort((a, b) => a.order - b.order)) {
    const choice = [...new Set(group.productIds)]
      .map(id => products.get(id))
      .filter((p): p is Product => !!p && isAvailable(p) && p.stock >= group.quantity)
      .sort((a, b) => basePriceOf(pricing, a).price - basePriceOf(pricing, b).price || a.id - b.id)[0];
    if (!choice) return null;
    const partner = kitPartnerOf(group.name);
    parts.push({ product: choice, quantity: group.quantity, role: partner });
  }
  const items = parts.map(p => ({ productId: p.product.id, listPrice: p.product.price, quantity: p.quantity }));
  const total = priceItems(items).total;
  const was = Math.round(items.reduce((sum, item) => sum + priceItems([item]).total, 0) * 100) / 100;
  if (total >= was - HALF_CENT) return null;

  const battery = parts.find(p => p.role === 'battery') ?? null;
  const opens = parts.find(p => p.role === 'cartridge') ?? parts.find(p => p !== battery) ?? parts[0];
  return {
    promotion: kit,
    parts,
    total,
    was,
    productId: opens.product.id,
    batteryId: battery && battery !== opens ? battery.product.id : null,
    model: modelOf(models, opens.product.id),
    withAdapter: !!battery && /adaptador/i.test(battery.product.name),
  };
}

function comboOffer(combo: Promotion, products: ReadonlyMap<number, Product>, models: readonly ModelView[], pricing: ModelPricing, priceItems: PriceItems): ComboOffer | null {
  const example = comboExample(combo, products, p => basePriceOf(pricing, p).price, priceItems);
  if (!example) return null;
  const groups = comboGroups(combo).map(group => {
    const found: ModelView[] = [];
    for (const id of group.productIds) {
      const product = products.get(id);
      const model = product && isAvailable(product) ? modelOf(models, id) : null;
      if (model && !found.includes(model)) found.push(model);
    }
    return { name: group.name, quantity: group.quantity, models: found };
  });
  return { promotion: combo, groups, example, model: modelOf(models, example.parts[0].product.id) };
}

function priceOffers(promotion: Promotion, products: ReadonlyMap<number, Product>, models: readonly ModelView[], pricing: ModelPricing): PriceOffer[] {
  const byModel = new Map<string, PriceOffer>();
  for (const id of new Set(promotion.productIds)) {
    const product = products.get(id);
    if (!product || !isAvailable(product)) continue;
    const base = basePriceOf(pricing, product);
    // Only where this promotion is the price the customer pays (a cheaper one may win).
    if (base.promotionId !== promotion.id) continue;
    const model = modelOf(models, id);
    if (!model) continue;
    const current = byModel.get(model.key);
    if (current && (current.price < base.price - HALF_CENT || (Math.abs(current.price - base.price) <= HALF_CENT && current.product.id < id))) continue;
    byModel.set(model.key, {
      model,
      product,
      price: base.price,
      was: base.listPrice,
      offer: promotion.end ? { promotionId: promotion.id, name: promotion.name, end: promotion.end } : null,
      promotionName: promotion.name,
      coversAll: false,
    });
  }
  // Every available variant at this promotion and this same price: the offer is the model's.
  return Array.from(byModel.values()).map(offer => {
    const available = offer.model.variants.filter(isAvailable);
    const coversAll = available.length > 0 && available.every(v => {
      const base = basePriceOf(pricing, v);
      return base.promotionId === promotion.id && Math.abs(base.price - offer.price) <= HALF_CENT;
    });
    return { ...offer, coversAll };
  });
}

/** Kits that can be built today, and price promotions with an available product. */
export function promotionList(
  models: readonly ModelView[],
  products: readonly Product[],
  pricing: ModelPricing,
  priceItems: PriceItems,
  promotionsFailed: boolean,
  now: Date = new Date(),
): PromotionList {
  if (promotionsFailed || !pricing.prices) return NO_PROMOTIONS;
  const byId = new Map(products.map(p => [p.id, p]));
  const promotions = pricing.promotions ?? [];

  // The kits in force (the store already leaves out ended ones).
  const kits = pricing.kits
    .map(k => kitOffer(k, byId, models, pricing, priceItems))
    .filter((k): k is KitOffer => !!k)
    .sort((a, b) => a.total - b.total || a.promotion.id - b.promotion.id);

  const combos = (pricing.combos ?? [])
    .map(c => comboOffer(c, byId, models, pricing, priceItems))
    .filter((c): c is ComboOffer => !!c)
    .sort((a, b) => a.example.total - b.example.total || a.promotion.id - b.promotion.id);

  const prices = promotions.filter(p => p.kind === 'price');
  // An offer that ended with the page open is hidden with the device clock (9.32).
  const timed = prices
    .filter(p => p.end && p.end.getTime() > now.getTime())
    .reduce<PriceOffer[]>((all, p) => all.concat(priceOffers(p, byId, models, pricing)), [])
    .sort((a, b) => a.offer!.end.getTime() - b.offer!.end.getTime() || a.price - b.price);
  const others = prices
    .filter(p => !p.end)
    .reduce<PriceOffer[]>((all, p) => all.concat(priceOffers(p, byId, models, pricing)), [])
    .sort((a, b) => a.price - b.price || a.model.name.localeCompare(b.model.name, 'es'));
  return { kits, combos, timed, others };
}

/** The home strip: one promotion with an end date and its models (spec 09, 9.66). */
export interface TimedStrip {
  promotionId: number;
  offer: TimedOffer;
  /** One card per model, cheapest first. */
  offers: PriceOffer[];
  /** Lowest price among them ("4 modelos desde Bs. 150"). */
  from: number;
}

/**
 * The promotion with an end date that ends first. Two that end at the same time: the
 * one with more models first, then the oldest.
 */
export function timedStrip(timed: readonly PriceOffer[]): TimedStrip | null {
  const byPromotion = new Map<number, PriceOffer[]>();
  for (const offer of timed) {
    if (!offer.offer) continue;
    byPromotion.set(offer.offer.promotionId, [...(byPromotion.get(offer.offer.promotionId) ?? []), offer]);
  }
  const strips = Array.from(byPromotion.entries()).map(([promotionId, offers]): TimedStrip => {
    const sorted = [...offers].sort((a, b) => a.price - b.price || a.product.id - b.product.id);
    return { promotionId, offer: sorted[0].offer!, offers: sorted, from: sorted[0].price };
  });
  strips.sort((a, b) => a.offer.end.getTime() - b.offer.end.getTime() || b.offers.length - a.offers.length || a.promotionId - b.promotionId);
  return strips[0] ?? null;
}
