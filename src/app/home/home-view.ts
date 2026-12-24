// What the new home shows (spec 09, 9.65–9.66; mockups Main and InicioWeb). Every number
// and price comes from the database and the pricing engine: the mockup numbers were old
// examples. Pure functions, so they are tested without Angular.

import { DURATION_RANGES, DurationKey, TOP_BRANDS, durationRangeOf, sortModels } from '../core/catalog-data/catalog-filters';
import { brandSlug } from '../core/catalog-data/catalog-url';
import { isAvailable } from '../core/catalog-data/model-grouping';
import { ModelView } from '../core/catalog-data/model-view';
import { PriceOffer } from '../core/catalog-data/promotion-list';
import { Category } from '../core/models/category.model';
import { DISPOSABLE_CATEGORY_ID } from '../finder/finder-view';
import { modelByName } from '../product/product-view';

/** The cover: the Life Pod Eco II cartridge (spec 09, 9.65). */
export const COVER_MODEL = 'Cartucho Life Pod Eco II 10000 Puffs';
/** How the cover calls it: "Life Pod Eco II en 36 sabores". */
export const COVER_LABEL = 'Life Pod Eco II';
export const SEALED_KIT_MODEL = 'Kit Life Pod Eco III';

export interface HomeCover {
  model: ModelView;
  /** Flavors (or variants) available today. */
  flavors: number;
  /** It is the Eco II cartridge (its own texts) or the first featured model. */
  isCover: boolean;
}

export function homeCover(models: readonly ModelView[]): HomeCover | null {
  const cover = modelByName(models, COVER_MODEL);
  const model = cover?.available ? cover : sortModels(models, 'recommended').find(m => m.featured && m.available) ?? null;
  if (!model) return null;
  return { model, flavors: model.variants.filter(isAvailable).length, isCover: model === cover };
}

/** The short help under each category, by its id in the database; unknown ids get none. */
export const CATEGORY_HELP: Readonly<Record<number, string>> = {
  2: 'disposables',
  23: 'cartridges',
  1: 'refillables',
  5: 'liquids',
  4: 'parts',
  3: 'tobacco',
};

export interface CategoryCard {
  category: Category;
  helpKey: string | null;
  /** A photo of the database no other category uses (null: color card). */
  photo: string | null;
}

/**
 * Categories in the order of the database, each with a different photo: the first model
 * ("Recomendados" order) whose photo is not used yet. `used` are the photos of the
 * section just before, so two sections in a row never repeat an image.
 */
export function categoryCards(categories: readonly Category[], models: readonly ModelView[], used: readonly (string | null)[] = []): CategoryCard[] {
  const taken = new Set(used.filter((p): p is string => !!p));
  const sorted = sortModels(models, 'recommended').filter(m => m.available && m.photo);
  return categories.map(category => {
    const photo = sorted.find(m => m.categoryId === category.id && !taken.has(m.photo!))?.photo ?? null;
    if (photo) taken.add(photo);
    return { category, helpKey: CATEGORY_HELP[category.id] ?? null, photo };
  });
}

export interface DurationCard {
  key: DurationKey;
  count: number;
  from: number;
  /** Bar length in the mockup: the share of the longest range. */
  share: number;
}

/** Disposables by how long they last (ranges of 9.38); an empty range is left out. */
export function durationCards(models: readonly ModelView[]): DurationCard[] {
  const disposables = models.filter(m => m.available && m.categoryId === DISPOSABLE_CATEGORY_ID);
  return DURATION_RANGES.map((range, index) => {
    const inRange = disposables.filter(m => durationRangeOf(m.duration) === range.key);
    return {
      key: range.key,
      count: inRange.length,
      from: inRange.length ? Math.min(...inRange.map(m => m.price)) : 0,
      share: Math.round(((index + 1) / DURATION_RANGES.length) * 100),
    };
  }).filter(c => c.count > 0);
}

export interface BrandCard {
  name: string;
  slug: string;
  count: number;
}

/** The 8 brands with more available models, as in the catalog filter (9.44). */
export function brandCards(models: readonly ModelView[]): BrandCard[] {
  const counts = new Map<string, number>();
  models.filter(m => m.available && m.brand).forEach(m => counts.set(m.brand!, (counts.get(m.brand!) ?? 0) + 1));
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .slice(0, TOP_BRANDS)
    .map(([name, count]) => ({ name, slug: brandSlug(name), count }));
}

/** Every featured model of the app, available, grouped by model (9.12). */
export function featuredModels(models: readonly ModelView[]): ModelView[] {
  return sortModels(models, 'recommended').filter(m => m.featured && m.available);
}

/** The sealed Eco III kit, only when it is available. */
export function sealedKit(models: readonly ModelView[]): ModelView | null {
  const kit = modelByName(models, SEALED_KIT_MODEL);
  return kit?.available ? kit : null;
}

/** "Por tiempo limitado": the offer that ends first, and how many there are. */
export function timedStrip(timed: readonly PriceOffer[]): { first: PriceOffer; count: number } | null {
  return timed.length ? { first: timed[0], count: timed.length } : null;
}
