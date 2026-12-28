/**
 * The name part of the addresses with a name (spec 09, 4.2): products and categories.
 * Lower case, no accents or ñ, hyphens for spaces and symbols, never two together or at
 * the ends; longer than 80 characters it is cut at a whole word.
 */

/** Longest name part (characters). */
export const SLUG_MAX_LENGTH = 80;

const slugs = new Map<string, string>();

/** "Cartucho Life Pod Eco II 10000 Puffs (Grape Ice)" → "cartucho-life-pod-eco-ii-10000-puffs-grape-ice". */
export function addressSlug(name: string | null | undefined): string {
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

/** The address part as written by people: "%C3%B1" becomes "ñ"; a broken "%" is kept as it is. */
export function decodeSegment(segment: string | null | undefined): string {
  const text = segment ?? '';
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The number at the end ("…-20000-puffs-38" → 38, "38" → 38), or null. Only the last number counts. */
export function idAtEnd(segment: string | null | undefined): number | null {
  const match = decodeSegment(segment).match(/(?:^|-)(\d{1,9})$/);
  if (!match) return null;
  const id = Number(match[1]);
  return id > 0 ? id : null;
}
