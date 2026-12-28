// Catalog state in the page address, so it can be shared (spec 09, phase 3 and 4.2).
// Example: /catalog/desechables?puffs=6000-12000&brand=waka,life-pod&flavor=ice&max=300&promo=1&soldout=1&sort=price-asc
// The category is in the path (category-address.ts); /catalog?categoryId=2 is the old form,
// still read and then corrected. A badly written filter is ignored, never an error (9.48).

import { UrlTree } from '@angular/router';
import { BRANDS, FlavorType, FLAVOR_TYPES } from '../config/product-attributes';
import { CatalogFilters, DURATION_RANGES, DurationKey, NO_FILTERS, SORT_KEYS, SortKey } from './catalog-filters';
import { categoryIdFromAddress } from './category-address';

export interface CatalogQuery {
  categoryId: number | null;
  /** The address names a category (path or old ?categoryId=); with categoryId null it does not exist. */
  categoryAsked?: boolean;
  search: string;
  filters: CatalogFilters;
  sort: SortKey;
}

export const MAX_SEARCH_LENGTH = 100;

/** "Life Pod" → "life-pod", "Mr. Freeze" → "mr-freeze". */
export function brandSlug(brand: string): string {
  return brand
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const BRAND_BY_SLUG = new Map(BRANDS.map(b => [brandSlug(b.name), b.name] as [string, string]));
const DURATION_KEYS = DURATION_RANGES.map(r => r.key);

type Params = Record<string, string | string[] | null | undefined>;

function single(value: string | string[] | null | undefined): string {
  return (Array.isArray(value) ? value[0] : value ?? '').toString();
}

function list<T extends string>(value: string | string[] | null | undefined, valid: (v: string) => T | null): T[] {
  const out: T[] = [];
  for (const part of single(value).split(',')) {
    const ok = valid(part.trim().toLowerCase());
    if (ok && !out.includes(ok)) out.push(ok);
  }
  return out;
}

function positiveInt(value: string): number | null {
  if (!/^\d{1,7}$/.test(value.trim())) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

/**
 * The catalog state of the address. `segment` is the part after /catalog/ (null for /catalog);
 * without it, the old ?categoryId= is read.
 */
export function parseCatalogQuery(params: Params, segment: string | null = null): CatalogQuery {
  const sort = single(params['sort']) as SortKey;
  const oldCategory = single(params['categoryId']);
  return {
    categoryId: segment !== null ? categoryIdFromAddress(segment) : oldCategory ? positiveInt(oldCategory) : null,
    categoryAsked: segment !== null || !!oldCategory,
    search: single(params['search']).trim().slice(0, MAX_SEARCH_LENGTH),
    filters: {
      durations: list<DurationKey>(params['puffs'], v => (DURATION_KEYS.includes(v as DurationKey) ? (v as DurationKey) : null)),
      brands: list<string>(params['brand'], v => BRAND_BY_SLUG.get(v) ?? null),
      flavors: list<FlavorType>(params['flavor'], v => (FLAVOR_TYPES.includes(v as FlavorType) ? (v as FlavorType) : null)),
      maxPrice: positiveInt(single(params['max'])),
      promotion: single(params['promo']) === '1',
      soldOut: single(params['soldout']) === '1',
    },
    sort: SORT_KEYS.includes(sort) ? sort : 'recommended',
  };
}

/**
 * Query params for the router (the category goes in the path, `categoryPath`); null removes
 * a param. Defaults are left out of the address.
 */
export function catalogQueryParams(query: CatalogQuery): Record<string, string | null> {
  const f = query.filters;
  const joined = (values: string[]) => (values.length ? values.join(',') : null);
  return {
    search: query.search || null,
    puffs: joined(f.durations),
    brand: joined(f.brands.map(brandSlug)),
    flavor: joined(f.flavors),
    max: f.maxPrice !== null ? String(f.maxPrice) : null,
    promo: f.promotion ? '1' : null,
    soldout: f.soldOut ? '1' : null,
    sort: query.sort !== 'recommended' ? query.sort : null,
  };
}

export function emptyQuery(categoryId: number | null = null): CatalogQuery {
  return { categoryId, categoryAsked: categoryId !== null, search: '', filters: { ...NO_FILTERS }, sort: 'recommended' };
}

export interface CatalogAddress {
  /** The part after /catalog/, or null for /catalog. */
  segment: string | null;
  params: Record<string, string>;
}

/** The catalog part of an address, or null when the address is not the catalog. */
export function catalogAddressOf(tree: UrlTree): CatalogAddress | null {
  const segments = tree.root.children['primary']?.segments.map(s => s.path) ?? [];
  if (segments[0] !== 'catalog' || segments.length > 2) return null;
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree.queryParams)) params[key] = single(value);
  return { segment: segments[1] ?? null, params };
}

/** The category of a catalog address (for the menu), or null. */
export function catalogCategoryIdOf(tree: UrlTree): number | null {
  const address = catalogAddressOf(tree);
  return address ? parseCatalogQuery(address.params, address.segment).categoryId : null;
}
