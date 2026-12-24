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
import { Fitting, compatibilityOf } from './content/compatibility';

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
  },
): AddOptions {
  const compatibility = compatibilityOf(model.name);
  if (!compatibility || !variant.available || context.promotionsFailed) return NO_OPTIONS;

  const cartIds = new Set(context.cart.map(l => l.productId));
  const batteryInCart = compatibility.batteries.some(option =>
    modelByName(context.models, option.battery)?.variants.some(v => cartIds.has(v.id)),
  );

  const offers: (BatteryOffer | SealedKitOffer)[] = [];
  if (!batteryInCart) {
    let best: BatteryOffer | null = null;
    for (const option of compatibility.batteries) {
      const choices = cheapestAvailable(context.models, option.battery, context.basePrice);
      if (!choices.length) continue;
      const pricing = context.priceItems([item(variant.product, quantity), item(choices[0], 1)]);
      if (!best || pricing.total < best.total - 0.005) {
        best = { kind: 'battery', battery: choices[0], batteryChoices: choices, fitting: option.fitting, total: pricing.total, savings: pricing.savings };
      }
    }
    if (best) offers.push(best);
  }

  if (compatibility.sealedKit && variant.name) {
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

/** Promotion end in Bolivia time (UTC−4), for "Hasta el 31 de diciembre". */
export function promotionEnd(promotionId: number | null, promotions: readonly Promotion[]): Date | null {
  if (promotionId === null) return null;
  return promotions.find(p => p.id === promotionId)?.end ?? null;
}

const MONTHS: Record<'es' | 'en', string[]> = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** "31 de diciembre" / "December 31"; with the hour when it does not end at 23:59 Bolivia time. */
export function boliviaDate(end: Date, lang: 'es' | 'en'): string {
  const bolivia = new Date(end.getTime() - 4 * 60 * 60 * 1000);
  const day = bolivia.getUTCDate();
  const month = MONTHS[lang][bolivia.getUTCMonth()];
  const hours = bolivia.getUTCHours();
  const minutes = bolivia.getUTCMinutes();
  const endOfDay = hours === 23 && minutes === 59;
  const time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const date = lang === 'es' ? `${day} de ${month}` : `${month} ${day}`;
  return endOfDay ? date : lang === 'es' ? `${date}, ${time}` : `${date}, ${time}`;
}
