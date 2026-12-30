// What a catalog card shows for one model (spec 09, phase 3). Pure functions: the
// prices come from PricingService and the products from ProductCatalogService.

import { FlavorType, brandOf, durationOf, flavorTypesOf, FLAVOR_TYPES } from '../config/product-attributes';
import { isColorName } from '../i18n/product-glossary';
import { Product } from '../models/product.model';
import { BasePrice, HALF_CENT, priceCart } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
import { comboExample, comboGroups } from './combo-view';
import { ProductModel, isAvailable, modelKey, splitName } from './model-grouping';

/** How the card names the variants: "sabores", "colores" or "opciones". */
export type VariantWord = 'flavors' | 'colors' | 'options';

/** What the kit adds to this model: "En kit con batería" / "En kit con cartucho". */
export type KitPartner = 'battery' | 'cartridge';

export interface KitNotice {
  promotionId: number;
  name: string;
  price: number;
  /** The other piece of the kit, or null when its group is not recognized ("En kit: Bs. 335"). */
  with: KitPartner | null;
}

/** Recognizes a kit group by its first word ("Bateria Life Pod Eco II" → battery). */
export function kitPartnerOf(groupName: string): KitPartner | null {
  const first = (groupName ?? '').trim().split(/\s+/)[0]?.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (first === 'bateria' || first === 'baterias') return 'battery';
  if (first === 'cartucho' || first === 'cartuchos') return 'cartridge';
  return null;
}

/**
 * A combo this model is part of, only when it can be built today (spec 09, 4.5):
 * "En combo: Bs. 60 menos", "En combo: 10% menos" or "En combo: baja a Bs. X".
 */
export interface ComboNotice {
  promotionId: number;
  name: string;
  /** How the card says it. "lowered": this model goes down to `price` in the combo. */
  says: 'amount' | 'percent' | 'lowered';
  /** Bs. off (amount), percent off (percent) or the price in the combo (lowered). */
  value: number;
}

/** A price promotion with an end date: shown the same in the card, product, home and /promotions. */
export interface TimedOffer {
  promotionId: number;
  /** Name of the promotion in the app ("Promo Navideña"). */
  name: string;
  end: Date;
}

export interface ModelView {
  key: string;
  /** Exact name of the app (translated only when shown). */
  name: string;
  categoryId: number | null;
  brand: string | null;
  duration: number | null;
  /** Flavor types of the variants that count (available ones, or all if sold out). */
  flavorTypes: FlavorType[];
  /** Named variants that count ("6 sabores"); 0 for a model without variants. */
  variantCount: number;
  variantWord: VariantWord;
  photo: string | null;
  available: boolean;
  featured: boolean;
  /** Price shown: the lowest price of the variants that count, with promotions. */
  price: number;
  /** "Desde Bs. X": the variants that count have different prices. */
  from: boolean;
  /** Crossed-out price: every variant that counts has the same promotion price. */
  was: number | null;
  /** Some (not all) variants that count are on promotion: "Algunas opciones en promoción". */
  partialPromotion: boolean;
  /** At least one variant that counts is on promotion (for the promotion filter). */
  onPromotion: boolean;
  /** Kit it belongs to, only when the kit can be built today with products in stock. */
  kit: KitNotice | null;
  /** Combo it belongs to, only when it can be built today. */
  combo: ComboNotice | null;
  /** The price shown comes from a promotion with an end date. */
  offer: TimedOffer | null;
  /** Variant the card opens: the one that gives the price shown. */
  productId: number;
  /** All the variants, for the search (which flavor matched). */
  variants: Product[];
}

export interface ModelPricing {
  /** null when the promotions could not be read: list prices, no promotions, no kits. */
  prices: Map<number, BasePrice> | null;
  kits: Promotion[];
  /** Combos in force (spec 09, 4.5). */
  combos?: Promotion[];
  /** Every promotion read (end dates, pricing a selection). */
  promotions?: Promotion[];
}

function photoOf(product: Product): string | null {
  return product.imageUrl || product.images?.find(Boolean) || null;
}

function variantWordOf(model: ProductModel): VariantWord {
  const names = model.variants.map(v => splitName(v.name).variant).filter((v): v is string => !!v);
  if (names.some(n => flavorTypesOf(n).length > 0)) return 'flavors';
  if (names.length > 0 && names.every(isColorName)) return 'colors';
  if (model.categoryId === 1) return 'colors';
  return names.length > 0 && [2, 5, 23, 24].includes(model.categoryId ?? -1) ? 'flavors' : 'options';
}

/** A kit can be built today when every group has enough units in stock. */
export function kitCanBeBuilt(kit: Promotion, stockById: ReadonlyMap<number, number>): boolean {
  return kit.groups.every(group => {
    const units = [...new Set(group.productIds)].reduce((sum, id) => sum + Math.max(0, stockById.get(id) ?? 0), 0);
    return units >= group.quantity;
  });
}

function kitOf(model: ProductModel, pricing: ModelPricing, stockById: ReadonlyMap<number, number>): KitNotice | null {
  if (!pricing.prices) return null;
  const ids = new Set(model.variants.map(v => v.id));
  const inGroup = (g: Promotion['groups'][number]) => g.productIds.some(id => ids.has(id));
  // More than one kit: the cheapest one (on a tie, the oldest).
  const kit = pricing.kits
    .filter(k => k.groups.some(inGroup) && kitCanBeBuilt(k, stockById))
    .sort((a, b) => a.kitPrice! - b.kitPrice! || a.id - b.id)[0];
  if (!kit) return null;
  const others = kit.groups.filter(g => !inGroup(g)).map(g => kitPartnerOf(g.name));
  const partner = others.length === 1 ? others[0] : null;
  return { promotionId: kit.id, name: kit.name, price: kit.kitPrice!, with: partner };
}

/**
 * The combo of a model that can be built today, priced by the engine with the
 * cheapest products. More than one: the one that saves the most (on a tie, the oldest).
 * "product" combos: "baja a Bs. X" for the models of a group that goes down; for the
 * others, the Bs. the example saves.
 */
function comboOf(model: ProductModel, pricing: ModelPricing, products: ReadonlyMap<number, Product>): ComboNotice | null {
  if (!pricing.prices || !pricing.combos?.length) return null;
  const ids = new Set(model.variants.map(v => v.id));
  const basePrice = (p: Product) => pricing.prices?.get(p.id)?.price ?? p.price;
  const priceItems = (items: Parameters<typeof priceCart>[0]) => priceCart(items, pricing.promotions ?? []);
  let best: { notice: ComboNotice; savings: number } | null = null;
  for (const combo of pricing.combos) {
    if (!combo.groups.some(g => g.productIds.some(id => ids.has(id)))) continue;
    const example = comboExample(combo, products, basePrice, priceItems, ids);
    if (!example || (best && example.savings <= best.savings + HALF_CENT)) continue;
    let notice: ComboNotice;
    if (combo.mode === 'amount') notice = { promotionId: combo.id, name: combo.name, says: 'amount', value: combo.value ?? 0 };
    else if (combo.mode === 'percent') notice = { promotionId: combo.id, name: combo.name, says: 'percent', value: combo.value ?? 0 };
    else {
      const index = example.parts.findIndex(p => ids.has(p.product.id));
      const lowers = index >= 0 && !!comboGroups(combo)[example.parts[index].group]?.discount;
      notice = lowers
        ? { promotionId: combo.id, name: combo.name, says: 'lowered', value: example.unitPrices[index] }
        : { promotionId: combo.id, name: combo.name, says: 'amount', value: example.savings };
    }
    best = { notice, savings: example.savings };
  }
  return best?.notice ?? null;
}

const same = (a: number, b: number) => Math.abs(a - b) <= HALF_CENT;

/** The promotion of a price, when it has an end date. */
export function timedOfferOf(promotionId: number | null, pricing: Pick<ModelPricing, 'promotions'>): TimedOffer | null {
  if (promotionId === null) return null;
  const promotion = pricing.promotions?.find(p => p.id === promotionId);
  return promotion?.end ? { promotionId, name: promotion.name, end: promotion.end } : null;
}

export function buildModelView(
  model: ProductModel,
  pricing: ModelPricing,
  stockById: ReadonlyMap<number, number>,
  products: ReadonlyMap<number, Product> = new Map(),
): ModelView {
  const inStock = model.variants.filter(isAvailable);
  const counted = inStock.length > 0 ? inStock : model.variants;
  const priceOf = (p: Product): BasePrice =>
    pricing.prices?.get(p.id) ?? { price: p.price, listPrice: p.price, promotionId: null };

  // The variant that gives the lowest price; on a tie the lowest producto_id.
  const chosen = [...counted].sort((a, b) => priceOf(a).price - priceOf(b).price || a.id - b.id)[0];
  const price = priceOf(chosen).price;
  const from = counted.some(v => !same(priceOf(v).price, price));
  const promoted = counted.filter(v => priceOf(v).promotionId !== null);
  const allPromoted = promoted.length === counted.length;
  const sameList = counted.every(v => same(priceOf(v).listPrice, priceOf(chosen).listPrice));

  const named = counted.map(v => splitName(v.name).variant).filter((v): v is string => !!v);
  const types = new Set<FlavorType>();
  named.forEach(n => flavorTypesOf(n).forEach(t => types.add(t)));
  const photoSource = [chosen, ...counted, ...model.variants].find(v => photoOf(v));

  return {
    key: modelKey(model.name),
    name: model.name,
    categoryId: model.categoryId,
    brand: brandOf(model.name),
    duration: durationOf(model.name),
    flavorTypes: FLAVOR_TYPES.filter(t => types.has(t)),
    variantCount: named.length,
    variantWord: variantWordOf(model),
    photo: photoSource ? photoOf(photoSource) : null,
    available: inStock.length > 0,
    featured: model.featured,
    price,
    from,
    was: allPromoted && !from && sameList ? priceOf(chosen).listPrice : null,
    partialPromotion: promoted.length > 0 && !allPromoted,
    onPromotion: promoted.length > 0,
    kit: kitOf(model, pricing, stockById),
    combo: comboOf(model, pricing, products),
    offer: timedOfferOf(priceOf(chosen).promotionId, pricing),
    productId: chosen.id,
    variants: model.variants,
  };
}

export function buildModelViews(models: readonly ProductModel[], pricing: ModelPricing, products: readonly Product[]): ModelView[] {
  const stockById = new Map(products.map(p => [p.id, p.stock]));
  const byId = new Map(products.map(p => [p.id, p]));
  return models.map(model => buildModelView(model, pricing, stockById, byId));
}
