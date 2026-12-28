// Logic of the product page (spec 09, phase 4), without Angular: which model a
// product belongs to, its variants, which battery to offer with a cartridge and the
// sealed kit option. Every price comes from the pricing engine (priceItems).

import { FlavorType } from '../core/config/product-attributes';
import { flavorTypesOf } from '../core/config/product-attributes';
import { isAvailable, splitName } from '../core/catalog-data/model-grouping';
import { ModelView } from '../core/catalog-data/model-view';
import { colorSwatch, glossaryKey } from '../core/i18n/product-glossary';
import { Product } from '../core/models/product.model';
import { CartItemInput, CartPricing } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { CartLine } from '../core/cart/cart-storage';
import { kitBatteryIds } from '../core/catalog-data/kit-parts';
import { BatteryOption, Fitting, compatibilityOf } from './content/compatibility';

export function modelOfProduct(models: readonly ModelView[], productId: number): ModelView | null {
  return models.find(m => m.variants.some(v => v.id === productId)) ?? null;
}

export function modelByName(models: readonly ModelView[], name: string): ModelView | null {
  const key = glossaryKey(name);
  return models.find(m => glossaryKey(m.name) === key) ?? null;
}

export interface VariantView {
  product: Product;
  /** Variant name as in the app ("Grape Ice"); null for a model without variants. */
  name: string | null;
  available: boolean;
  flavorTypes: FlavorType[];
  swatch: string | null;
}

export function variantsOf(model: ModelView): VariantView[] {
  return model.variants.map(product => {
    const name = splitName(product.name).variant;
    return { product, name, available: isAvailable(product), flavorTypes: flavorTypesOf(name), swatch: colorSwatch(name) };
  });
}

export type PriceItems = (items: readonly CartItemInput[]) => CartPricing;

export interface BatteryOffer {
  kind: 'battery';
  battery: Product;
  /** Other available variants (colors) of the same battery, to choose from. */
  batteryChoices: Product[];
  fitting: Fitting | null;
  /** Cartridges (quantity) + one battery, from the pricing engine. */
  total: number;
  savings: number;
}

export interface SealedKitOffer {
  kind: 'sealedKit';
  kit: Product;
  total: number;
}

export interface AddOptions {
  offers: (BatteryOffer | SealedKitOffer)[];
  /** The cart already has a battery that works with this cartridge. */
  batteryInCart: boolean;
}

const NO_OPTIONS: AddOptions = { offers: [], batteryInCart: false };

const item = (p: Product, quantity: number): CartItemInput => ({ productId: p.id, listPrice: p.price, quantity });

function cheapestAvailable(models: readonly ModelView[], modelName: string, base: (p: Product) => number): Product[] {
  const model = modelByName(models, modelName);
  if (!model) return [];
  return model.variants.filter(isAvailable).sort((a, b) => base(a) - base(b) || a.id - b.id);
}

/**
 * What can be added with a cartridge (spec 09, 9.53):
 * - the available battery that gives the lowest total (several batteries: the rest are
 *   named in "Con qué batería funciona"), never when the cart already has one;
 * - for Eco III, the sealed kit with the same flavor when it is available.
 * Nothing when the promotions could not be read (no kit prices then).
 */
export function addOptions(
  model: ModelView,
  variant: VariantView,
  quantity: number,
  context: {
    models: readonly ModelView[];
    cart: readonly CartLine[];
    priceItems: PriceItems;
    basePrice: (p: Product) => number;
    promotionsFailed: boolean;
    /** Kits of the app: their batteries are offered too (spec 09, 9.69). */
    kits?: readonly Promotion[];
    /** "Elegir sabor" from /promotions: that battery is offered (and marked by the page). */
    preferredBatteryId?: number | null;
  },
): AddOptions {
  const compatibility = compatibilityOf(model.name);
  const batteries = batteryOptions(model, compatibility?.batteries ?? [], context.kits ?? [], context.models);
  if (!batteries.length || !variant.available || context.promotionsFailed) return NO_OPTIONS;

  const cartIds = new Set(context.cart.map(l => l.productId));
  const batteryInCart = batteries.some(option =>
    modelByName(context.models, option.battery)?.variants.some(v => cartIds.has(v.id)),
  );

  const offers: (BatteryOffer | SealedKitOffer)[] = [];
  if (!batteryInCart) {
    let best: BatteryOffer | null = null;
    let preferred: BatteryOffer | null = null;
    for (const option of batteries) {
      const choices = cheapestAvailable(context.models, option.battery, context.basePrice);
      if (!choices.length) continue;
      const wanted = choices.find(c => c.id === context.preferredBatteryId);
      const battery = wanted ?? choices[0];
      const pricing = context.priceItems([item(variant.product, quantity), item(battery, 1)]);
      const offer: BatteryOffer = { kind: 'battery', battery, batteryChoices: choices, fitting: option.fitting, total: pricing.total, savings: pricing.savings };
      if (wanted) preferred = offer;
      if (!best || pricing.total < best.total - 0.005) best = offer;
    }
    best = preferred ?? best;
    if (best) offers.push(best);
  }

  if (compatibility?.sealedKit && variant.name) {
    const kitModel = modelByName(context.models, compatibility.sealedKit);
    const sameFlavor = kitModel?.variants.find(
      v => isAvailable(v) && glossaryKey(splitName(v.name).variant ?? '') === glossaryKey(variant.name!),
    );
    if (sameFlavor) {
      offers.push({ kind: 'sealedKit', kit: sameFlavor, total: context.priceItems([item(sameFlavor, quantity)]).total });
    }
  }
  return { offers, batteryInCart };
}

/** Confirmed batteries first, then the batteries of the app kits with this cartridge. */
function batteryOptions(
  model: ModelView,
  confirmed: readonly BatteryOption[],
  kits: readonly Promotion[],
  models: readonly ModelView[],
): BatteryOption[] {
  const options = [...confirmed];
  const fromKits = kitBatteryIds(new Set(model.variants.map(v => v.id)), kits);
  for (const battery of models) {
    if (!battery.variants.some(v => fromKits.has(v.id))) continue;
    if (!options.some(o => glossaryKey(o.battery) === glossaryKey(battery.name))) options.push({ battery: battery.name, fitting: null });
  }
  return options;
}

/** Promotion end in Bolivia time (UTC−4), for "Hasta el 31 de diciembre". */
export function promotionEnd(promotionId: number | null, promotions: readonly Promotion[]): Date | null {
  if (promotionId === null) return null;
  return promotions.find(p => p.id === promotionId)?.end ?? null;
}

export { boliviaDate } from '../core/pricing/bolivia-date';
