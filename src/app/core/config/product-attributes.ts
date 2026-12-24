// Brand, duration and flavor type come from the product name (the database has no
// such fields). Everything is configured in this one file (spec 09, 4.4).

/** Lowercase, no accents, punctuation as spaces: "Mr. Freeze" → "mr freeze". */
export function normalizeWords(text: string): string {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface BrandConfig {
  /** Name shown on the page. */
  name: string;
  /** Extra words that identify the brand in a name (a product line of that brand). */
  aliases?: string[];
}

/** Known brands. A model that matches none has no brand: nothing is made up. */
export const BRANDS: readonly BrandConfig[] = [
  { name: 'Life Pod' },
  { name: 'Waka' },
  { name: 'Smok', aliases: ['NOVO'] },
  { name: 'Black Sheep' },
  { name: 'Kings Crest' },
  { name: 'Mr. Freeze' },
  { name: 'Maxbar' },
  { name: 'Elfbar' },
  { name: 'Geekbar' },
  { name: 'Ignite' },
  { name: 'Hypnos' },
  { name: 'Migo' },
  { name: 'BTV' },
  { name: 'BLVK' },
  { name: 'Zomo' },
  { name: 'Lion Rolling Circus' },
  { name: 'OCB' },
  { name: 'Moon' },
  { name: 'Fumanchu' },
  { name: 'Mantra' },
  { name: 'Vaplucky' },
  { name: 'Vaporesso', aliases: ['Xros', 'Luxe Q', 'Gtx', 'GT Core', 'Gt Cores', 'Sky Solo'] },
  { name: 'Voopoo', aliases: ['Vinci', 'Drag', 'Pnp', 'TPP'] },
  { name: 'Uwell', aliases: ['Caliburn'] },
  { name: 'GeekVape', aliases: ['Wenax'] },
  { name: 'Oxva' },
  { name: 'Relx' },
  { name: 'Dinner Lady' },
  { name: 'Just Juice' },
  { name: 'Monster' },
  { name: 'Nasty' },
  { name: 'Vgod' },
  { name: 'UMO' },
  { name: 'Gippro' },
  { name: 'Myon' },
  { name: 'Mosso' },
  { name: 'Nexbar' },
  { name: 'Flonq' },
  { name: 'Supbar' },
  { name: 'Rifbar' },
  { name: 'Maskking' },
  { name: 'Oxbar' },
  { name: 'Instabar' },
  { name: 'Vplay' },
  { name: 'Zippo' },
  { name: 'Efest' },
  { name: 'Drakarys' },
  { name: 'Lost Angel' },
  { name: 'SWFT' },
  { name: 'Nexa' },
  { name: 'Doze' },
  { name: 'Funky Lands' },
  { name: 'One Use' },
  { name: 'Mi-Pod' },
  { name: 'Hiiio' },
  { name: 'Zenn' },
  { name: 'G-Pulse' },
  { name: 'Vape IQ' },
  { name: 'Ade' },
  { name: 'Augvape' },
  { name: 'Sony' },
  { name: 'Ewtto' },
  { name: 'Aspect' },
  { name: 'Cotton Bacon' },
  { name: 'Tres Cruces' },
  { name: 'Clipper', aliases: ['Clippers'] },
  { name: 'Steam Machine' },
  { name: '7 Clouds' },
  { name: 'Mad Man' },
  { name: 'Hero' },
  { name: 'Mr. Yoop' },
  { name: 'Mr. Kool' },
  { name: 'Montreal' },
];

export type FlavorType = 'fruity' | 'ice' | 'menthol' | 'bubblegum' | 'drink';

/** Words of the variant that mark each flavor type, in both languages, without accents. */
export const FLAVOR_TYPE_WORDS: Readonly<Record<FlavorType, readonly string[]>> = {
  fruity: [
    'fruit', 'fruits', 'fruity', 'strawberry', 'strawerry', 'watermelon', 'grape', 'cherry', 'blueberry',
    'apple', 'pineapple', 'pineaple', 'coconut', 'passion', 'banana', 'peach', 'blackberry', 'raspberry',
    'lemon', 'mango', 'kiwi', 'berry', 'berries', 'guava', 'melon', 'dragonfruit', 'dragon', 'orange',
    'lime', 'pear', 'lychee', 'pomegranate', 'cranberry', 'honeydew', 'papaya', 'tangerine', 'citrus',
    'blackcurrant', 'acai', 'tropical', 'waterberry', 'strawnana', 'strawmelon', 'grapemango',
    'fresa', 'frutilla', 'sandia', 'uva', 'cereza', 'arandano', 'arandanos', 'manzana', 'pina', 'coco',
    'maracuya', 'platano', 'durazno', 'mora', 'frambuesa', 'limon', 'carambola', 'maracumango', 'frutti',
  ],
  ice: ['ice', 'iced', 'icy', 'frost', 'freeze', 'frozen', 'freezy', 'cool', 'chill', 'polar', 'hielo', 'helado'],
  menthol: ['mint', 'menthol', 'spearmint', 'wintergreen', 'menta', 'mentolado', 'mentinha'],
  bubblegum: ['bubblegum', 'gum', 'chicle', 'chiclete'],
  drink: [
    'drink', 'cola', 'lemonade', 'limonada', 'energy', 'coffee', 'mocha', 'capuccino', 'juice', 'slush',
    'slushy', 'bebida',
  ],
};

export const FLAVOR_TYPES = Object.keys(FLAVOR_TYPE_WORDS) as FlavorType[];

function containsWords(haystack: string, needle: string): boolean {
  return ` ${haystack} `.includes(` ${needle} `);
}

interface BrandMatcher {
  brand: string;
  words: string;
}

const BRAND_MATCHERS: BrandMatcher[] = BRANDS.reduce<BrandMatcher[]>(
  (all, brand) =>
    all.concat([brand.name, ...(brand.aliases ?? [])].map(word => ({ brand: brand.name, words: normalizeWords(word) }))),
  [],
).sort((a, b) => b.words.length - a.words.length);

/** Brand of a model, or null. Whole words only, the longest name first. */
export function brandOf(model: string): string | null {
  const words = normalizeWords(model);
  return BRAND_MATCHERS.find(matcher => containsWords(words, matcher.words))?.brand ?? null;
}

const PUFFS = /(\d[\d.,]*)\s*puffs\b/i;

/** Number of puffs written before "Puffs", or null (Life Pod SK has none). */
export function durationOf(name: string): number | null {
  const match = (name ?? '').match(PUFFS);
  if (!match) return null;
  const value = Number(match[1].replace(/[.,]/g, ''));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Flavor types found in a variant name; empty when none applies (colors, sizes...). */
export function flavorTypesOf(variant: string | null): FlavorType[] {
  if (!variant) return [];
  const words = new Set(normalizeWords(variant).split(' '));
  return FLAVOR_TYPES.filter(type => FLAVOR_TYPE_WORDS[type].some(word => words.has(word)));
}
