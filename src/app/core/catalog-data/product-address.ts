/**
 * Product addresses with the name (spec 09, 4.2): /product/<name-with-variant>-<producto_id>.
 * - `productPath` is the only function that builds them, `productIdFromAddress` the only one
 *   that reads them. No page builds a product address on its own.
 * - The name is the Spanish name of the app, also on the English page: one address per product.
 * - Only the number at the end counts; the name is for people. A wrong or old name still
 *   opens the product, and the product page corrects the address.
 */
import { addressSlug, idAtEnd } from './address-slug';

/** The real domain, for the canonical addresses. */
export const SITE_ORIGIN = 'https://drakarysvapestore.com';

/** "/product/cartucho-life-pod-eco-ii-10000-puffs-grape-ice-38"; "/product/38" without a name. */
export function productPath(id: number, name?: string | null): string {
  return `/product/${productSegment(id, name)}`;
}

/** The last part of the address: "cartucho-life-pod-eco-ii-10000-puffs-grape-ice-38". */
export function productSegment(id: number, name?: string | null): string {
  const slug = addressSlug(name);
  return slug ? `${slug}-${id}` : String(id);
}

/** The address with the real domain, for <link rel="canonical">. */
export function canonicalProductUrl(id: number, name?: string | null): string {
  return SITE_ORIGIN + productPath(id, name);
}

/**
 * The product id of the last part of the address ("…-20000-puffs-38" → 38, "38" → 38),
 * or null when it does not end in a valid number. Only the last number counts.
 */
export function productIdFromAddress(segment: string | null | undefined): number | null {
  return idAtEnd(segment);
}
