// Catalog state in the page address, so it can be shared (spec 09, phase 3).
// Example: /catalog?categoryId=2&puffs=6000-12000&brand=waka,life-pod&flavor=ice&max=300&promo=1&soldout=1&sort=price-asc
// Anything badly written is ignored, never an error (9.48).

import { BRANDS, FlavorType, FLAVOR_TYPES } from '../config/product-attributes';
import { CatalogFilters, DURATION_RANGES, DurationKey, NO_FILTERS, SORT_KEYS, SortKey } from './catalog-filters';

export interface CatalogQuery {
  categoryId: number | null;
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

export function parseCatalogQuery(params: Params): CatalogQuery {
  const sort = single(params['sort']) as SortKey;
  return {
    categoryId: positiveInt(single(params['categoryId'])),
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

/** Query params for the router; null removes a param. Defaults are left out of the address. */
export function catalogQueryParams(query: CatalogQuery): Record<string, string | null> {
  const f = query.filters;
  const joined = (values: string[]) => (values.length ? values.join(',') : null);
  return {
    categoryId: query.categoryId ? String(query.categoryId) : null,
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
  return { categoryId, search: '', filters: { ...NO_FILTERS }, sort: 'recommended' };
}
