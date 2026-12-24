// /life-pod comparison (spec 09, 9.5 and 9.55). Prices, kits and flavor counts come
// from the database and the pricing engine; the duration from the name. Nothing here
// is written by hand: the mockup numbers were old examples.

import { isAvailable } from '../core/catalog-data/model-grouping';
import { ModelView } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { CartItemInput, CartPricing, roundCents } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { modelByName } from '../product/product-view';

export interface LifePodLine {
  label: string;
  cartridge: string;
  /** Battery for "Para empezar" (Eco Pro: the Eco I, spec 09 rule 5). */
  battery: string;
  /** A product that already is battery + cartridge (Eco III sealed kit). */
  starterKit?: string;
}

export const LIFE_POD_LINES: readonly LifePodLine[] = [
  { label: 'Eco Pro', cartridge: 'Cartucho Life Pod Eco Pro 8000 Puffs', battery: 'Batería Life Pod Eco I' },
  { label: 'Eco II', cartridge: 'Cartucho Life Pod Eco II 10000 Puffs', battery: 'Batería Life Pod Eco II' },
  {
    label: 'Eco III',
    cartridge: 'Cartucho Life Pod Eco III 20000 Puffs',
    battery: 'Batería Life Pod Eco III + Adaptador Eco II',
    starterKit: 'Kit Life Pod Eco III',
  },
];

export interface LifePodColumn {
  label: string;
  cartridge: ModelView | null;
  battery: ModelView | null;
  puffs: number | null;
  flavors: number;
  batteryPrice: number | null;
  cartridgePrice: number | null;
  /** Cartridge price for every 1,000 puffs, rounded to cents. */
  per1000: number | null;
  /** Lowest price to start: battery + one cartridge (with its kit), or the sealed kit. */
  start: number | null;
  /** That lowest price is a kit price (a kit promotion or the sealed kit): from the data. */
  startIsKit: boolean;
  /** Battery + one cartridge with a kit of the app, priced by the engine; null when no kit can be built today. */
  kitTotal: number | null;
}

type PriceItems = (items: readonly CartItemInput[]) => CartPricing;

function cheapest(model: ModelView | null, basePrice: (p: Product) => number): Product | null {
  return model?.variants.filter(isAvailable).sort((a, b) => basePrice(a) - basePrice(b) || a.id - b.id)[0] ?? null;
}

export function lifePodColumns(models: readonly ModelView[], priceItems: PriceItems, basePrice: (p: Product) => number): LifePodColumn[] {
  return LIFE_POD_LINES.map(line => {
    const cartridge = modelByName(models, line.cartridge);
    const battery = modelByName(models, line.battery);
    const puffs = cartridge?.duration ?? null;
    const cartridgeProduct = cheapest(cartridge, basePrice);
    const batteryProduct = cheapest(battery, basePrice);
    const cartridgePrice = cartridge?.available ? cartridge.price : null;

    const starts: { total: number; kit: boolean }[] = [];
    let kitTotal: number | null = null;
    if (cartridgeProduct && batteryProduct) {
      const pricing = priceItems([
        { productId: batteryProduct.id, listPrice: batteryProduct.price, quantity: 1 },
        { productId: cartridgeProduct.id, listPrice: cartridgeProduct.price, quantity: 1 },
      ]);
      const kit = pricing.kits.some(k => k.type === 'kit');
      starts.push({ total: pricing.total, kit });
      if (kit) kitTotal = pricing.total;
    }
    const kitModel = line.starterKit ? modelByName(models, line.starterKit) : null;
    if (kitModel?.available) starts.push({ total: kitModel.price, kit: true });
    const best = starts.sort((a, b) => a.total - b.total)[0] ?? null;

    return {
      label: line.label,
      cartridge,
      battery,
      puffs,
      flavors: cartridge ? cartridge.variants.filter(isAvailable).length : 0,
      batteryPrice: battery?.available ? battery.price : null,
      cartridgePrice,
      per1000: cartridgePrice !== null && puffs ? roundCents(cartridgePrice / (puffs / 1000)) : null,
      start: best?.total ?? null,
      startIsKit: best?.kit ?? false,
      kitTotal,
    };
  });
}

export interface EcoIIIKits {
  sealed: { model: ModelView; price: number; flavors: number } | null;
  withAdapter: { price: number; flavors: number } | null;
}

/** "Kit Life Pod Eco III": sealed (no adapter) and the battery-with-adapter kit of the promotions. */
export function ecoIIIKits(models: readonly ModelView[], kits: readonly Promotion[]): EcoIIIKits {
  const sealedModel = modelByName(models, 'Kit Life Pod Eco III');
  const battery = modelByName(models, 'Batería Life Pod Eco III + Adaptador Eco II');
  const batteryIds = new Set(battery?.variants.map(v => v.id) ?? []);
  const promotion = kits.find(k => k.groups.some(g => g.productIds.some(id => batteryIds.has(id))));
  let withAdapter: EcoIIIKits['withAdapter'] = null;
  if (promotion && battery?.available) {
    const cartridgeIds = new Set<number>();
    promotion.groups
      .filter(g => !g.productIds.some(id => batteryIds.has(id)))
      .forEach(g => g.productIds.forEach(id => cartridgeIds.add(id)));
    let flavors = 0;
    models.forEach(m => m.variants.forEach(v => (flavors += cartridgeIds.has(v.id) && isAvailable(v) ? 1 : 0)));
    withAdapter = { price: promotion.kitPrice!, flavors };
  }
  return {
    sealed: sealedModel?.available
      ? { model: sealedModel, price: sealedModel.price, flavors: sealedModel.variants.filter(isAvailable).length }
      : null,
    withAdapter,
  };
}
