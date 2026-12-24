// What a catalog card shows for one model (spec 09, phase 3). Pure functions: the
// prices come from PricingService and the products from ProductCatalogService.

import { FlavorType, brandOf, durationOf, flavorTypesOf, FLAVOR_TYPES } from '../config/product-attributes';
import { isColorName } from '../i18n/product-glossary';
import { Product } from '../models/product.model';
import { BasePrice, HALF_CENT } from '../pricing/pricing-engine';
import { Promotion } from '../pricing/promotion.model';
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
  return names.length > 0 && [2, 5, 23].includes(model.categoryId ?? -1) ? 'flavors' : 'options';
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

const same = (a: number, b: number) => Math.abs(a - b) <= HALF_CENT;

/** The promotion of a price, when it has an end date. */
export function timedOfferOf(promotionId: number | null, pricing: Pick<ModelPricing, 'promotions'>): TimedOffer | null {
  if (promotionId === null) return null;
  const promotion = pricing.promotions?.find(p => p.id === promotionId);
  return promotion?.end ? { promotionId, name: promotion.name, end: promotion.end } : null;
}

export function buildModelView(model: ProductModel, pricing: ModelPricing, stockById: ReadonlyMap<number, number>): ModelView {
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
    offer: timedOfferOf(priceOf(chosen).promotionId, pricing),
    productId: chosen.id,
    variants: model.variants,
  };
}

export function buildModelViews(models: readonly ProductModel[], pricing: ModelPricing, products: readonly Product[]): ModelView[] {
  const stockById = new Map(products.map(p => [p.id, p.stock]));
  return models.map(model => buildModelView(model, pricing, stockById));
}
