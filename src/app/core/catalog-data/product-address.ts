/**
 * Product addresses with the name (spec 09, 4.2): /product/<name-with-variant>-<producto_id>.
 * - `productPath` is the only function that builds them, `productIdFromAddress` the only one
 *   that reads them. No page builds a product address on its own.
 * - The name is the Spanish name of the app, also on the English page: one address per product.
 * - Only the number at the end counts; the name is for people. A wrong or old name still
 *   opens the product, and the product page corrects the address.
 */

/** The real domain, for the canonical address. */
export const SITE_ORIGIN = 'https://drakarysvapestore.com';

/** Longest name part (characters); longer names are cut at a whole word. */
export const SLUG_MAX_LENGTH = 80;

const slugs = new Map<string, string>();

/** "Cartucho Life Pod Eco II 10000 Puffs (Grape Ice)" → "cartucho-life-pod-eco-ii-10000-puffs-grape-ice". */
export function productSlug(name: string | null | undefined): string {
  const key = name ?? '';
  const cached = slugs.get(key);
  if (cached !== undefined) return cached;
  const words = key
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // accents and the tilde of ñ
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[æ]/g, 'ae')
    .replace(/[ø]/g, 'o')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let slug = '';
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word;
    // Never cut inside a word; the first word always stays.
    if (slug && next.length > SLUG_MAX_LENGTH) break;
    slug = next;
  }
  slugs.set(key, slug);
  return slug;
}

/** "/product/cartucho-life-pod-eco-ii-10000-puffs-grape-ice-38"; "/product/38" without a name. */
export function productPath(id: number, name?: string | null): string {
  const slug = productSlug(name);
  return slug ? `/product/${slug}-${id}` : `/product/${id}`;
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
  let text = segment ?? '';
  try {
    text = decodeURIComponent(text);
  } catch {
    // An address with a broken "%" is read as it is.
  }
  const match = text.match(/(?:^|-)(\d{1,9})$/);
  if (!match) return null;
  const id = Number(match[1]);
  return id > 0 ? id : null;
}
