// "Encuentra el tuyo" (spec 09, 9.68): two questions, results calculated from the
// database and the pricing engine. Nothing is written by hand.

import { sortModels } from '../core/catalog-data/catalog-filters';
import { kitBatteryIds, kitCartridgeIds } from '../core/catalog-data/kit-parts';
import { isAvailable } from '../core/catalog-data/model-grouping';
import { ModelView } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { CartItemInput, CartPricing, HALF_CENT } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { COMPLETE_KITS, compatibilityOf } from '../product/content/compatibility';
import { DISPOSABLE_CATEGORY_ID, REFILLABLE_CATEGORY_ID } from '../product/content/model-content';
import { modelByName } from '../product/product-view';

export { DISPOSABLE_CATEGORY_ID };

export type FinderUse = 'disposable' | 'cartridge' | 'refill';
export const FINDER_USES: readonly FinderUse[] = ['disposable', 'cartridge', 'refill'];

/** Budgets: up to 150, more than 150 up to 300, more than 300 (no gaps with cents). */
export const BUDGET_LIMITS: readonly [number, number] = [150, 300];
export type Budget = 0 | 1 | 2;
export const BUDGETS: readonly Budget[] = [0, 1, 2];

export function budgetOf(price: number): Budget {
  if (price <= BUDGET_LIMITS[0] + HALF_CENT) return 0;
  if (price <= BUDGET_LIMITS[1] + HALF_CENT) return 1;
  return 2;
}

export interface FinderOption {
  model: ModelView;
  /** What it costs to start: with a swappable cartridge, battery and first cartridge. */
  start: number;
  /** Product it opens, and the battery marked there. */
  productId: number;
  batteryId: number | null;
}

type PriceItems = (items: readonly CartItemInput[]) => CartPricing;

export interface FinderContext {
  priceItems: PriceItems;
  /** Price of a product with its promotion (not counting kits). */
  basePrice: (p: Product) => number;
  kits: readonly Promotion[];
}

const one = (p: Product): CartItemInput => ({ productId: p.id, listPrice: p.price, quantity: 1 });

/** Battery models that work with a cartridge: confirmed ones and the kits of the app. */
function batteriesFor(cartridge: ModelView, models: readonly ModelView[], kits: readonly Promotion[]): ModelView[] {
  const names = new Set((compatibilityOf(cartridge.name)?.batteries ?? []).map(b => b.battery));
  const fromKits = kitBatteryIds(new Set(cartridge.variants.map(v => v.id)), kits);
  const list = Array.from(names)
    .map(n => modelByName(models, n))
    .filter((m): m is ModelView => !!m);
  for (const m of models) if (!list.includes(m) && m.variants.some(v => fromKits.has(v.id))) list.push(m);
  return list;
}

/** Lowest total of one battery and one cartridge, both available, priced by the engine. */
function cartridgeStart(cartridge: ModelView, models: readonly ModelView[], ctx: FinderContext): FinderOption | null {
  let best: FinderOption | null = null;
  const cartridges = cartridge.variants.filter(isAvailable);
  for (const batteryModel of batteriesFor(cartridge, models, ctx.kits)) {
    for (const battery of batteryModel.variants.filter(isAvailable)) {
      for (const variant of cartridges) {
        const total = ctx.priceItems([one(battery), one(variant)]).total;
        const better = !best || total < best.start - HALF_CENT || (Math.abs(total - best.start) <= HALF_CENT && variant.id < best.productId);
        if (better) best = { model: cartridge, start: total, productId: variant.id, batteryId: battery.id };
      }
    }
  }
  return best;
}

/** Every option of one use, available, in the "Recomendados" order. */
export function finderOptions(use: FinderUse, models: readonly ModelView[], ctx: FinderContext): FinderOption[] {
  const available = sortModels(models, 'recommended').filter(m => m.available);
  const complete = new Set(COMPLETE_KITS.map(n => modelByName(models, n)).filter((m): m is ModelView => !!m));
  const own = (m: ModelView): FinderOption => ({ model: m, start: m.price, productId: m.productId, batteryId: null });

  if (use === 'disposable') return available.filter(m => m.categoryId === DISPOSABLE_CATEGORY_ID && !complete.has(m)).map(own);
  if (use === 'refill') return available.filter(m => m.categoryId === REFILLABLE_CATEGORY_ID).map(own);

  const fromKits = kitCartridgeIds(ctx.kits);
  const options: FinderOption[] = [];
  for (const m of available) {
    if (complete.has(m)) {
      options.push(own(m));
      continue;
    }
    const isCartridge = !!compatibilityOf(m.name) || m.variants.some(v => fromKits.has(v.id));
    if (!isCartridge) continue;
    const start = cartridgeStart(m, models, ctx);
    if (start) options.push(start);
  }
  return options;
}

export interface FinderResult {
  options: FinderOption[];
  /** Lowest start of this use, and its budget: "se empieza desde Bs. X". */
  lowest: { start: number; budget: Budget } | null;
}

export function finderResult(all: readonly FinderOption[], budget: Budget | null): FinderResult {
  const lowestStart = all.length ? Math.min(...all.map(o => o.start)) : null;
  return {
    options: budget === null ? [...all] : all.filter(o => budgetOf(o.start) === budget),
    lowest: lowestStart === null ? null : { start: lowestStart, budget: budgetOf(lowestStart) },
  };
}

/** The budget in the address, by name and not by its internal number (spec 09, 4.2). */
export const BUDGET_SLUGS: Record<Budget, string> = { 0: 'hasta-150', 1: 'de-150-a-300', 2: 'mas-de-300' };

/**
 * `/finder?use=cartridge&budget=de-150-a-300`: anything else is ignored. The numbers of
 * before (`budget=1`) are still read.
 */
export function parseFinder(use: string | null, budget: string | null): { use: FinderUse | null; budget: Budget | null } {
  const u = FINDER_USES.find(x => x === use) ?? null;
  const named = BUDGETS.find(b => BUDGET_SLUGS[b] === budget);
  const b = named ?? (budget !== null && /^[012]$/.test(budget) ? (Number(budget) as Budget) : null);
  return { use: u, budget: b };
}
