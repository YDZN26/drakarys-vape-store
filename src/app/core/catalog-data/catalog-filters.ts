// Catalog filters, options with counts, and sort (spec 09, phase 3 and 9.38–9.48).
// Pure functions over the model views of one category (or the whole catalog).

import { FlavorType, FLAVOR_TYPES } from '../config/product-attributes';
import { ModelView } from './model-view';

export type DurationKey = 'up-to-5000' | '6000-12000' | '13000-28000' | '30000-plus';

/** Labels "Hasta 5.000", "6.000 a 12.000", "13.000 a 28.000", "30.000 o más"; no gaps between them. */
export const DURATION_RANGES: readonly { key: DurationKey; min: number; max: number }[] = [
  { key: 'up-to-5000', min: 0, max: 5000 },
  { key: '6000-12000', min: 5001, max: 12000 },
  { key: '13000-28000', min: 12001, max: 28000 },
  { key: '30000-plus', min: 28001, max: Number.POSITIVE_INFINITY },
];

export type SortKey = 'recommended' | 'flavors' | 'price-asc' | 'price-desc' | 'puffs';
export const SORT_KEYS: readonly SortKey[] = ['recommended', 'flavors', 'price-asc', 'price-desc', 'puffs'];

export interface CatalogFilters {
  durations: DurationKey[];
  brands: string[];
  flavors: FlavorType[];
  /** Highest price shown (Bs.); null: any price. */
  maxPrice: number | null;
  /** Only models with a promotion or a kit notice. */
  promotion: boolean;
  /** Also show models with no variant in stock. */
  soldOut: boolean;
}

export const NO_FILTERS: CatalogFilters = {
  durations: [], brands: [], flavors: [], maxPrice: null, promotion: false, soldOut: false,
};

/** How many brands the filter lists before "Ver todas". */
export const TOP_BRANDS = 8;

type FilterPart = 'duration' | 'brand' | 'flavor' | 'price' | 'promotion' | 'soldOut';

export function durationRangeOf(duration: number | null): DurationKey | null {
  if (!duration) return null;
  return DURATION_RANGES.find(r => duration >= r.min && duration <= r.max)?.key ?? null;
}

export function hasPromotion(model: ModelView): boolean {
  return model.onPromotion || model.kit !== null || model.combo !== null;
}

/** Does the model pass the filters? `skip` leaves one filter out (to count its own options). */
function passes(model: ModelView, f: CatalogFilters, skip?: FilterPart): boolean {
  if (skip !== 'soldOut' && !f.soldOut && !model.available) return false;
  if (skip !== 'duration' && f.durations.length && !f.durations.includes(durationRangeOf(model.duration)!)) return false;
  if (skip !== 'brand' && f.brands.length && !f.brands.includes(model.brand!)) return false;
  if (skip !== 'flavor' && f.flavors.length && !model.flavorTypes.some(t => f.flavors.includes(t))) return false;
  if (skip !== 'price' && f.maxPrice !== null && model.price > f.maxPrice) return false;
  if (skip !== 'promotion' && f.promotion && !hasPromotion(model)) return false;
  return true;
}

export function applyFilters(models: readonly ModelView[], filters: CatalogFilters): ModelView[] {
  return models.filter(m => passes(m, filters));
}

export interface FacetOption<T> {
  value: T;
  /** Models this option leaves, with the other filters applied. */
  count: number;
  active: boolean;
}

export interface Facets {
  durations: FacetOption<DurationKey>[];
  /** Brands with more models first; `topBrands` are the first 8 (active ones always included). */
  brands: FacetOption<string>[];
  topBrands: FacetOption<string>[];
  flavors: FacetOption<FlavorType>[];
  /** Price bar limits, or null when every model costs the same. */
  price: { min: number; max: number } | null;
  promotionCount: number;
  soldOutCount: number;
  show: Record<FilterPart, boolean>;
}

function options<T>(values: readonly T[], counts: Map<T, number>, active: readonly T[]): FacetOption<T>[] {
  // An active option never disappears, even with 0 (the customer must be able to remove it).
  return values
    .map(value => ({ value, count: counts.get(value) ?? 0, active: active.includes(value) }))
    .filter(o => o.count > 0 || o.active);
}

/** A filter shows when it has at least 2 options with results, or when it is in use. */
function useful<T>(opts: FacetOption<T>[]): boolean {
  return opts.filter(o => o.count > 0).length >= 2 || opts.some(o => o.active);
}

function countBy<T>(models: ModelView[], keys: (m: ModelView) => readonly T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const m of models) new Set(keys(m)).forEach(k => counts.set(k, (counts.get(k) ?? 0) + 1));
  return counts;
}

export function buildFacets(models: readonly ModelView[], f: CatalogFilters): Facets {
  const without = (part: FilterPart) => models.filter(m => passes(m, f, part));

  const durations = options(
    DURATION_RANGES.map(r => r.key),
    countBy(without('duration'), m => (durationRangeOf(m.duration) ? [durationRangeOf(m.duration)!] : [])),
    f.durations,
  );

  const brandCounts = countBy(without('brand'), m => (m.brand ? [m.brand] : []));
  const brandNames = [...new Set([...brandCounts.keys(), ...f.brands])].sort(
    (a, b) => (brandCounts.get(b) ?? 0) - (brandCounts.get(a) ?? 0) || a.localeCompare(b, 'es'),
  );
  const brands = options(brandNames, brandCounts, f.brands);
  const topBrands = brands.filter((o, i) => i < TOP_BRANDS || o.active);

  const flavors = options(FLAVOR_TYPES, countBy(without('flavor'), m => m.flavorTypes), f.flavors);

  const priced = without('price');
  const prices = priced.map(m => m.price);
  const min = prices.length ? Math.floor(Math.min(...prices)) : 0;
  const max = prices.length ? Math.ceil(Math.max(...prices)) : 0;
  const price = max > min ? { min, max } : f.maxPrice !== null ? { min, max: Math.max(max, f.maxPrice) } : null;

  const promotionCount = without('promotion').filter(hasPromotion).length;
  const soldOutCount = without('soldOut').filter(m => !m.available).length;

  return {
    durations,
    brands,
    topBrands,
    flavors,
    price,
    promotionCount,
    soldOutCount,
    show: {
      duration: useful(durations),
      brand: useful(brands),
      flavor: useful(flavors),
      price: price !== null,
      promotion: promotionCount > 0 || f.promotion,
      soldOut: soldOutCount > 0 || f.soldOut,
    },
  };
}

export function activeFilterCount(f: CatalogFilters): number {
  return f.durations.length + f.brands.length + f.flavors.length + (f.maxPrice !== null ? 1 : 0) + (f.promotion ? 1 : 0) + (f.soldOut ? 1 : 0);
}

// ── Sort ─────────────────────────────────────────────────────────────────────

/** "Recomendados": featured, then with photo, then more variants in stock, then by name (9.40). */
function recommended(a: ModelView, b: ModelView): number {
  return (
    Number(b.featured) - Number(a.featured) ||
    Number(!!b.photo) - Number(!!a.photo) ||
    b.variantCount - a.variantCount ||
    a.name.localeCompare(b.name, 'es')
  );
}

const SORTS: Record<SortKey, (a: ModelView, b: ModelView) => number> = {
  recommended,
  flavors: (a, b) => b.variantCount - a.variantCount || recommended(a, b),
  'price-asc': (a, b) => a.price - b.price || recommended(a, b),
  'price-desc': (a, b) => b.price - a.price || recommended(a, b),
  puffs: (a, b) => (b.duration ?? -1) - (a.duration ?? -1) || recommended(a, b),
};

/** Sold-out models always go last, sorted the same way among them. */
export function sortModels(models: readonly ModelView[], sort: SortKey): ModelView[] {
  const compare = SORTS[sort] ?? recommended;
  return [...models].sort((a, b) => Number(b.available) - Number(a.available) || compare(a, b));
}

/** "Más puffs" only makes sense where models have a duration. */
export function sortOptionsFor(models: readonly ModelView[]): SortKey[] {
  return models.some(m => m.duration) ? [...SORT_KEYS] : SORT_KEYS.filter(k => k !== 'puffs');
}
