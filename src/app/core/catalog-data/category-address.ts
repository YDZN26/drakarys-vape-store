/**
 * Category addresses (spec 09, 4.2): /catalog/desechables, /catalog/cartuchos-y-baterias…
 * - `categoryPath` is the only function that builds them, `categoryIdFromAddress` the only
 *   one that reads them. No page builds a category address on its own.
 * - Always in Spanish, also on the English page.
 * - The seven categories of today have a fixed name here, by id: renaming a category in the
 *   app does not change its address. Old names still open their category and are corrected
 *   ("esencias" was category 5 before it became Bases libres, 30 Dec 2026; "base-libre" was
 *   its address for a day).
 * - A category created later in the app works without code: its name and its number at the
 *   end (/catalog/accesorios-99). There, as with products, only the number counts.
 * - The whole catalog stays at /catalog, the search at /catalog?search=.
 */
import { addressSlug, decodeSegment, idAtEnd } from './address-slug';
import { SITE_ORIGIN } from './product-address';

/** The only place with the fixed names (categoria_id → address). */
export const CATEGORY_SLUGS: ReadonlyMap<number, string> = new Map([
  [2, 'desechables'],
  [23, 'cartuchos-y-baterias'],
  [5, 'bases-libres'],
  [24, 'sales'],
  [4, 'repuestos'],
  [1, 'recargables'],
  [3, 'tabaqueria'],
]);

/** Names used before: they open their category, which then shows its own address. */
const OLD_SLUGS: ReadonlyMap<string, number> = new Map([
  ['esencias', 5],
  ['base-libre', 5],
]);

const ID_BY_SLUG = new Map([...OLD_SLUGS, ...[...CATEGORY_SLUGS].map(([id, slug]) => [slug, id] as [string, number])]);

/** "/catalog/desechables"; "/catalog/accesorios-99" for a new one; "/catalog" without a category. */
export function categoryPath(id: number | null | undefined, name?: string | null): string {
  if (!id) return '/catalog';
  const fixed = CATEGORY_SLUGS.get(id);
  if (fixed) return `/catalog/${fixed}`;
  const slug = addressSlug(name);
  return `/catalog/${slug ? `${slug}-${id}` : id}`;
}

/** The address with the real domain and without filters, for <link rel="canonical">. */
export function canonicalCategoryUrl(id: number | null | undefined, name?: string | null): string {
  return SITE_ORIGIN + categoryPath(id, name);
}

/**
 * The category id of the part after /catalog/: a fixed name ("desechables" → 2), or the
 * number at the end ("accesorios-99" → 99). Null when it is neither (page not found).
 */
export function categoryIdFromAddress(segment: string | null | undefined): number | null {
  // "Tabaquería" or "DESECHABLES" written by hand are read as the fixed name.
  const text = decodeSegment(segment);
  return ID_BY_SLUG.get(addressSlug(text)) ?? idAtEnd(text);
}
