import { BRANDS } from '../config/product-attributes';

// Spanish–English glossary for product names (spec 09, 4.9 and 9.34).
// The names in the database are never changed: they are translated only when shown
// in English. The same glossary is the search dictionary, so there is one list to keep.
//
// Each entry links Spanish and English forms. The FIRST form of each language is the
// one shown; the others are only recognized (plurals, missing accents, typos in the
// database). Lookups ignore accents and capital letters.

export type GlossaryKind = 'type' | 'adjective' | 'flavor' | 'color' | 'other' | 'search';

export interface GlossaryEntry {
  es: readonly string[];
  en: readonly string[];
  /**
   * type: product type; in English it moves after the model and before the measures.
   * adjective: describes the type and moves with it ("Refillable Lighter").
   * flavor / color / other: translated where they are.
   * search: only widens the search, never shown.
   */
  kind: GlossaryKind;
}

/** Brands and proper names: never translated, even with glossary words inside. Checked first. */
export const GLOSSARY_EXCEPTIONS: readonly string[] = [
  'Black Sheep', 'Kings Crest', 'Moon', 'Life Pod', 'Love 66', 'Monster Drink', 'Miami Mint', 'Blue Razz',
  'Piña Colada', 'Don Juan', 'Scandalo', 'Mentinha Doce', 'Manga Brisa', 'Manga Vibe', 'Bombaianinho',
  'Mery Berry', 'Cotton Bacon', 'Tres Cruces',
  // Not translated by Daniel's decision (24 Dec 2026).
  'Habano',
];

const t = (es: string[], en: string[]): GlossaryEntry => ({ es, en, kind: 'type' });
const a = (es: string[], en: string[]): GlossaryEntry => ({ es, en, kind: 'adjective' });
const f = (es: string[], en: string[]): GlossaryEntry => ({ es, en, kind: 'flavor' });
const c = (es: string[], en: string[]): GlossaryEntry => ({ es, en, kind: 'color' });
const o = (es: string[], en: string[]): GlossaryEntry => ({ es, en, kind: 'other' });
const s = (es: string[], en: string[]): GlossaryEntry => ({ es, en, kind: 'search' });

export const GLOSSARY: readonly GlossaryEntry[] = [
  // ── Product types ──────────────────────────────────────────────────────────
  t(['cartucho'], ['Cartridge']),
  t(['cartuchos'], ['Cartridges']),
  t(['batería', 'bateria'], ['Battery']),
  t(['baterías', 'baterias'], ['Batteries']),
  t(['esencia'], ['E-liquid']),
  t(['esencias'], ['E-liquids']),
  // "Sale" is a typo in the database ("Sale Vaplucky").
  t(['sal', 'sales', 'sale'], ['Nic Salt', 'salt']),
  t(['resistencia'], ['Coil']),
  t(['resistencias'], ['Coils']),
  t(['papelillo', 'papelillos'], ['Rolling Papers']),
  t(['filtro'], ['Filter']),
  t(['filtros'], ['Filters']),
  t(['bolsitas de nicotina'], ['Nicotine Pouches']),
  t(['hojitas de nicotina'], ['Nicotine Strips']),
  t(['atomizador'], ['Atomizer']),
  t(['encendedor soplete'], ['Torch Lighter']),
  t(['encendedor'], ['Lighter']),
  t(['pipa de vidrio'], ['Glass Pipe']),
  t(['vidrio', 'vidrios'], ['Glass']),
  t(['pipa'], ['Pipe']),
  t(['pipas'], ['Pipes']),
  t(['algodón', 'algodon'], ['Cotton']),
  t(['celulosa'], ['Cellulose Papers']),
  t(['líquido', 'liquido'], ['Lighter Fluid']),
  t(['tabaco'], ['Tobacco']),
  t(['malla pipa'], ['Pipe Screens']),
  t(['repuesto para', 'repuesto'], ['Replacement Part']),
  t(['adaptador'], ['Adapter']),
  t(['colgante'], ['Lanyard']),
  t(['colgantes'], ['Lanyards']),
  t(['kit'], ['Kit']),
  t(['grinder'], ['Grinder']),
  t(['grinders'], ['Grinders']),

  // ── Words that describe the type and move with it ───────────────────────────
  a(['recargable', 'recargables'], ['Refillable']),
  a(['saborizado', 'saborizados', 'saborizada', 'saborizadas'], ['Flavored']),
  a(['biodegradable', 'biodegradables'], ['Biodegradable']),
  a(['pequeño', 'pequeños', 'pequeña', 'pequeñas'], ['Small']),
  a(['de colores', 'colores'], ['Colored']),
  a(['de alambre'], ['Wire']),

  // ── Flavors ────────────────────────────────────────────────────────────────
  // "Strawerry" and "Pineaple" are typos in the database.
  f(['fresa', 'frutilla'], ['Strawberry', 'strawerry']),
  f(['sandía', 'sandia'], ['Watermelon']),
  f(['uva'], ['Grape']),
  f(['menta'], ['Mint']),
  f(['mentolado'], ['Menthol']),
  f(['cereza'], ['Cherry']),
  f(['arándano', 'arandano', 'arándanos', 'arandanos'], ['Blueberry']),
  f(['manzana'], ['Apple']),
  f(['piña', 'pina'], ['Pineapple', 'pineaple']),
  f(['coco'], ['Coconut']),
  f(['limonada'], ['Lemonade']),
  f(['maracuyá', 'maracuya'], ['Passion Fruit', 'passion']),
  f(['plátano', 'platano'], ['Banana']),
  f(['durazno'], ['Peach']),
  f(['mora'], ['Blackberry']),
  f(['frambuesa'], ['Raspberry']),
  f(['limón', 'limon'], ['Lemon']),
  f(['ácido', 'acido'], ['Sour']),
  f(['helado'], ['Ice']),
  f(['helado'], ['Frost']),
  // Added by Daniel's decision (24 Dec 2026).
  f(['helado'], ['Icy']),
  f(['fresco'], ['Cool']),
  f(['fresco'], ['Fresh']),
  f(['surtido'], ['Mixed']),
  f(['flor de cerezo'], ['Sakura']),
  f(['hielo'], ['Ice']),
  f(['chicle', 'chiclete'], ['Bubblegum']),
  f(['carambola'], ['Star Fruit']),
  f(['maracumango'], ['Mango Passion']),
  f(['pie de manzana'], ['Apple Pie']),
  f(['limonada rosa'], ['Pink Lemonade']),
  f(['tutti fruity chiclete', 'tutti frutti chicle'], ['Tutti Frutti Bubblegum']),
  f(['frutos rojos'], ['Berry', 'berries']),
  f(['natilla'], ['Custard']),
  f(['pitahaya'], ['Dragon Fruit', 'dragonfruit']),
  f(['guayaba'], ['Guava']),
  f(['melón', 'melon'], ['Melon']),
  f(['agua de coco'], ['Coconut Water']),
  f(['hierbabuena'], ['Spearmint']),
  f(['gomita', 'gomitas'], ['Gummy']),
  f(['caramelo'], ['Caramel']),
  f(['café', 'cafe'], ['Coffee']),
  f(['moca'], ['Mocha']),
  f(['cítrico', 'citrico'], ['Citrus']),
  f(['grosella negra'], ['Blackcurrant']),
  f(['naranja'], ['Orange']),
  f(['lima'], ['Lime']),
  f(['pera'], ['Pear']),
  f(['mandarina'], ['Tangerine']),
  f(['lichi'], ['Lychee']),
  f(['granada'], ['Pomegranate']),
  f(['arándano rojo'], ['Cranberry']),
  f(['melón verde'], ['Honeydew']),
  f(['granizado'], ['Slush', 'slushy']),
  f(['capuchino'], ['Capuccino', 'cappuccino']),
  f(['galletas'], ['Cookies']),

  // ── Colors ─────────────────────────────────────────────────────────────────
  c(['negro'], ['Black']),
  c(['blanco', 'blanca'], ['White']),
  c(['rojo', 'roja'], ['Red']),
  c(['azul'], ['Blue']),
  c(['verde'], ['Green']),
  c(['gris', 'plomo'], ['Grey', 'gray']),
  c(['plateado'], ['Silver']),
  c(['dorado'], ['Gold', 'golden']),
  c(['rosado'], ['Pink']),
  c(['lila'], ['Lilac']),
  c(['celeste'], ['Light Blue']),
  c(['morado'], ['Purple']),
  c(['amarillo'], ['Yellow']),
  c(['fibra de carbono'], ['Carbon Fiber']),
  c(['madera'], ['Wood']),
  c(['arcoíris', 'arcoiris'], ['Rainbow']),
  c(['7 colores'], ['7 Colors']),

  // ── Other words ────────────────────────────────────────────────────────────
  o(['varios colores'], ['Assorted Colors']),
  o(['varios modelos'], ['Assorted Models']),
  o(['sabores variados'], ['Assorted Flavors']),
  o(['sin botón', 'sin boton'], ['No Button']),
  o(['botón', 'boton'], ['Button']),
  o(['sin resistencia'], ['No Coil']),
  o(['hoja blanca'], ['White Paper']),
  o(['caja roja'], ['Red Box']),
  o(['prefabricada'], ['Prebuilt']),
  o(['platino'], ['Platinum']),
  o(['cáñamo orgánico', 'cañamo orgánico'], ['Organic Hemp']),
  o(['formato español'], ['Spanish Size']),
  o(['bolsa'], ['Bag']),
  o(['paquete'], ['Pack']),
  o(['ohmios'], ['ohm']),
  o(['y'], ['and']),

  // ── Search only (kept from the previous search dictionary) ──────────────────
  s(['menta', 'mentolado'], ['mint', 'menthol']),
  s(['mora', 'moras'], ['berry', 'blueberry']),
  s(['plomo', 'gris'], ['silver']),
  s(['helado'], ['ice cream']),
  s(['calada', 'caladas'], ['puffs']),
  s(['fruta', 'frutas'], ['fruit']),
  s(['dulce'], ['sweet', 'candy']),
  s(['crema'], ['cream']),
  s(['vainilla'], ['vanilla']),
  s(['energizante'], ['energy drink', 'energy']),
  s(['yogur'], ['yogurt']),
  s(['explosión', 'explosion', 'estallido'], ['blast']),
  s(['mezcla'], ['mix', 'blend']),
  s(['bebida'], ['drink']),
];

// ── Lookup helpers ───────────────────────────────────────────────────────────

/** Lowercase, without accents, trimmed. Inner punctuation (hyphens, slashes) is kept. */
export function glossaryKey(text: string): string {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const MAX_PHRASE_WORDS = 4;

interface Translation {
  key: string;
  words: number;
  text: string;
}

function buildIndex(kinds: GlossaryKind[], from: 'es' | 'en'): Map<string, Translation> {
  const to = from === 'es' ? 'en' : 'es';
  const index = new Map<string, Translation>();
  for (const entry of GLOSSARY) {
    if (!kinds.includes(entry.kind)) continue;
    for (const form of entry[from]) {
      const key = glossaryKey(form);
      // The first entry for a form wins ("helado" is shown as "Ice").
      if (!index.has(key)) index.set(key, { key, words: key.split(' ').length, text: entry[to][0] });
    }
  }
  return index;
}

const ES_TYPES = buildIndex(['type'], 'es');
const ES_ADJECTIVES = buildIndex(['adjective'], 'es');
const ES_IN_PLACE = buildIndex(['flavor', 'color', 'other'], 'es');
const EN_IN_PLACE = buildIndex(['type', 'flavor', 'color', 'other'], 'en');
const EXCEPTION_KEYS = GLOSSARY_EXCEPTIONS.map(glossaryKey);

// ── Translating text in place (flavors, colors, other words) ─────────────────

const WORD_OR_GAP = /[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu;

interface Piece {
  text: string;
  word: boolean;
}

function piecesOf(text: string): Piece[] {
  return (text.match(WORD_OR_GAP) ?? []).map(piece => ({ text: piece, word: /[\p{L}\p{N}]/u.test(piece) }));
}

/** Phrases can join words separated by spaces or hyphens, never by "/", "," or "+". */
function phraseAt(pieces: Piece[], start: number, words: number): { key: string; end: number } | null {
  const keys: string[] = [];
  let i = start;
  for (;;) {
    if (!pieces[i]?.word) return null;
    keys.push(glossaryKey(pieces[i].text));
    if (keys.length === words) return { key: keys.join(' '), end: i };
    const gap = pieces[i + 1];
    if (!gap || !/^[\s-]+$/.test(gap.text)) return null;
    i += 2;
  }
}

function translateInPlace(text: string, index: Map<string, Translation>): string {
  const pieces = piecesOf(text);
  const out: string[] = [];
  for (let i = 0; i < pieces.length; ) {
    if (!pieces[i].word) {
      out.push(pieces[i].text);
      i++;
      continue;
    }
    let done = false;
    for (let words = MAX_PHRASE_WORDS; words >= 1 && !done; words--) {
      const phrase = phraseAt(pieces, i, words);
      if (!phrase) continue;
      if (EXCEPTION_KEYS.includes(phrase.key)) {
        out.push(pieces.slice(i, phrase.end + 1).map(p => p.text).join(''));
        i = phrase.end + 1;
        done = true;
        continue;
      }
      const translation = index.get(phrase.key);
      if (!translation) continue;
      const original = pieces.slice(i, phrase.end + 1).map(p => p.text).join('');
      // Same word in both languages ("Melon"): keep it exactly as written.
      out.push(glossaryKey(translation.text) === phrase.key ? original : translation.text);
      i = phrase.end + 1;
      done = true;
    }
    if (!done) {
      out.push(pieces[i].text);
      i++;
    }
  }
  return out.join('');
}

// ── Model names: the type moves after the model and before the measures ──────

const UNIT = '(?:ml|mg|ohms?|ohmios|mah|grs?|g|mm|mts|w|%)';
const NUMBER = '\\d+(?:[.,]\\d+)?';
const GLUED_MEASURE = new RegExp(`^${NUMBER}${UNIT}(?:-${NUMBER}${UNIT}?)?$`, 'i');
const BARE_NUMBER = new RegExp(`^${NUMBER}(?:-${NUMBER})?$`);
const UNIT_WORDS = ['puffs', 'ml', 'mg', 'ohm', 'ohms', 'ohmios', 'mah', 'watts', 'w'];
const PACKAGING = ['bolsa', 'paquete'];

/** Token key: lowercase, no accents, without punctuation at its ends ("Drag3," → "drag3"). */
function tokenKey(token: string): string {
  return glossaryKey(token).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '');
}

function startsMeasure(keys: string[], i: number): boolean {
  const key = keys[i];
  const next = keys[i + 1] ?? '';
  return (
    GLUED_MEASURE.test(key) ||
    (BARE_NUMBER.test(key) && UNIT_WORDS.includes(next)) ||
    (key === '1' && next === '1/4') ||
    key === '1/4' ||
    ((key === 'king' || key === 'long') && next === 'size') ||
    (key === 'perfect' && next === 'pack') ||
    /^x\d+$/.test(key) ||
    PACKAGING.includes(key)
  );
}

interface Match {
  start: number;
  end: number;
  translation: Translation;
}

function matchAt(keys: string[], i: number, index: Map<string, Translation>): Match | null {
  for (let words = Math.min(MAX_PHRASE_WORDS, keys.length - i); words >= 1; words--) {
    const translation = index.get(keys.slice(i, i + words).join(' '));
    if (translation) return { start: i, end: i + words - 1, translation };
  }
  return null;
}

function exceptionAt(keys: string[], i: number): number {
  for (const exception of EXCEPTION_KEYS) {
    const words = exception.split(' ');
    if (words.every((word, k) => keys[i + k] === word)) return words.length;
  }
  return 0;
}

/** Whole words only: "I-LIGHTER" does not contain "Lighter", "SMOK LP1 Coil" contains "Coil". */
function containsPhrase(text: string, phrase: string): boolean {
  const words = text.split(' ').map(tokenKey).filter(Boolean);
  const wanted = glossaryKey(phrase).split(' ');
  return words.some((_, i) => wanted.every((word, k) => words[i + k] === word));
}

function translateModelPart(part: string): string {
  const tokens = part.split(' ').filter(Boolean);
  const keys = tokens.map(tokenKey);
  const types: Match[] = [];
  const adjectives: Match[] = [];
  const used = new Set<number>();

  for (let i = 0; i < tokens.length; ) {
    const skip = exceptionAt(keys, i);
    if (skip) {
      i += skip;
      continue;
    }
    const type = matchAt(keys, i, ES_TYPES);
    const adjective = type ? null : matchAt(keys, i, ES_ADJECTIVES);
    const match = type ?? adjective;
    if (!match) {
      i++;
      continue;
    }
    (type ? types : adjectives).push(match);
    for (let k = match.start; k <= match.end; k++) used.add(k);
    i = match.end + 1;
  }

  // Only Spanish words change the order; an English name with "Kit" stays as it is,
  // unless it starts with "Kit" (Spanish order: "Kit Life Pod Eco III").
  const spanishType =
    types.some(m => glossaryKey(m.translation.text) !== m.translation.key) || adjectives.length > 0 || keys[0] === 'kit';
  if (!spanishType) return translateInPlace(part, ES_IN_PLACE);

  const rest = tokens.map((token, i) => ({ token, i })).filter(({ i }) => !used.has(i));
  const restKeys = rest.map(({ i }) => keys[i]);
  let measureAt = restKeys.findIndex((_, k) => startsMeasure(restKeys, k));
  if (measureAt < 0) measureAt = rest.length;

  const model = translateInPlace(rest.slice(0, measureAt).map(r => r.token).join(' '), ES_IN_PLACE);
  const measures = translateInPlace(rest.slice(measureAt).map(r => r.token).join(' '), ES_IN_PLACE);
  const typeWords = [
    ...types.filter(m => m.translation.key !== 'kit'),
    ...types.filter(m => m.translation.key === 'kit'),
  ]
    .map(m => m.translation.text)
    // Already in the name ("SMOK LP1 Coil Meshed"): not repeated.
    .filter(text => !containsPhrase(`${model} ${measures}`, text));

  return [model, ...adjectives.map(m => m.translation.text), ...typeWords, measures].filter(Boolean).join(' ');
}

/** One-word brands written in lowercase in the database get their usual spelling ("zippo" → "Zippo"). */
const BRAND_SPELLING = new Map(
  BRANDS.filter(brand => !brand.name.includes(' ')).map(brand => [brand.name.toLowerCase(), brand.name] as [string, string]),
);

function spellBrands(text: string): string {
  return text
    .split(' ')
    .map(token => (token === token.toLowerCase() && BRAND_SPELLING.get(token)) || token)
    .join(' ');
}

function translateModel(model: string): string {
  return model
    .split(/\s*\+\s*/)
    .map(part => spellBrands(translateModelPart(part)))
    .join(' + ');
}

const TRAILING_VARIANT = /^(.*)\(([^()]*)\)\s*$/s;
const englishCache = new Map<string, string>();

/**
 * Name shown with the English page. "Batería Life Pod Eco II (Fresa)" →
 * "Life Pod Eco II Battery (Strawberry)". Words that are not in the glossary stay
 * as they are. The Spanish page always shows the name exactly as in the app.
 */
export function englishProductName(name: string): string {
  const clean = (name ?? '').replace(/\s+/g, ' ').trim();
  const cached = englishCache.get(clean);
  if (cached !== undefined) return cached;
  const match = clean.match(TRAILING_VARIANT);
  const result = match && match[1].trim()
    ? `${translateModel(match[1].trim())} (${translateInPlace(match[2].trim(), ES_IN_PLACE)})`
    : translateModel(clean);
  englishCache.set(clean, result);
  return result;
}

export function localizedProductName(name: string, lang: string): string {
  return lang === 'en' ? englishProductName(name) : name;
}

/** Spanish words for an English text (flavors, colors, types). For search and phase 4. */
export function spanishWords(text: string): string {
  return translateInPlace(text, EN_IN_PLACE);
}

// ── Search ───────────────────────────────────────────────────────────────────

const SEARCH_FORMS = new Map<string, Set<string>>();
for (const entry of GLOSSARY) {
  const forms = [...entry.es, ...entry.en].map(form => form.toLowerCase());
  // One-letter words ("y") would match almost every name.
  if (forms.some(form => form.length < 2)) continue;
  for (const form of forms) {
    const key = glossaryKey(form);
    const set = SEARCH_FORMS.get(key) ?? new Set<string>();
    for (const other of forms) {
      set.add(other);
      set.add(glossaryKey(other));
    }
    SEARCH_FORMS.set(key, set);
  }
}

/** Every form, in both languages, that a search word or phrase should also find. */
export function searchAlternatives(term: string): string[] {
  const key = glossaryKey(term);
  const forms = SEARCH_FORMS.get(key);
  if (!forms) return [];
  // Without accents too: "sandía" also finds "Sandia", as written in the database.
  return [...forms].filter(form => form !== term.toLowerCase());
}

/** Search words grouped: a known phrase ("mango passion") stays together. */
export function searchPhrases(words: string[]): string[][] {
  const groups: string[][] = [];
  for (let i = 0; i < words.length; ) {
    let size = 1;
    for (let n = Math.min(MAX_PHRASE_WORDS, words.length - i); n > 1; n--) {
      if (SEARCH_FORMS.has(glossaryKey(words.slice(i, i + n).join(' ')))) {
        size = n;
        break;
      }
    }
    groups.push(words.slice(i, i + size));
    i += size;
  }
  return groups;
}

const COLOR_WORDS = new Set<string>();
for (const entry of GLOSSARY) {
  if (entry.kind !== 'color') continue;
  for (const form of [...entry.es, ...entry.en]) {
    glossaryKey(form).split(/[^\p{L}\p{N}]+/u).filter(Boolean).forEach(word => COLOR_WORDS.add(word));
  }
}

/** True when a variant is a color ("Negro", "Light Blue", "7-Colores"), in either language. */
export function isColorName(text: string | null): boolean {
  const words = glossaryKey(text ?? '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.length > 0 && words.some(w => COLOR_WORDS.has(w)) && words.every(w => COLOR_WORDS.has(w) || /^\d+$/.test(w));
}

/** All words known to the glossary or its exceptions (for the missing words check). */
export function knownGlossaryWords(): Set<string> {
  const known = new Set<string>();
  const add = (text: string) => glossaryKey(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean).forEach(w => known.add(w));
  GLOSSARY.forEach(entry => [...entry.es, ...entry.en].forEach(add));
  GLOSSARY_EXCEPTIONS.forEach(add);
  return known;
}

// ── Spanish line under an English variant, and color swatches (spec 09, 9.52 and 9.6) ──

const EN_TO_ES_DISPLAY = buildIndex(['flavor', 'color', 'other'], 'en');

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}

/** Words written the same in both languages: known, shown as they are (Daniel, 24 Dec 2026). */
const SAME_IN_BOTH = new Set(['kiwi', 'mango', 'cola', 'chocolate', 'tropical', 'papaya', 'triple']);

/**
 * "Watermelon Ice" → "Sandía · Helado"; a double flavor keeps its "/":
 * "Sour Apple Ice/Grape Ice" → "Ácido · Manzana · Helado / Uva · Helado". Only when every
 * word is known; null otherwise (and for names already in Spanish or proper names such as
 * "Love 66").
 */
export function spanishLine(variant: string | null): string | null {
  if (!variant) return null;
  const pieces = piecesOf(variant);
  const groups: string[][] = [[]];
  let parts = groups[0];
  for (let i = 0; i < pieces.length; ) {
    if (!pieces[i].word) {
      if (pieces[i].text.includes('/') && parts.length) {
        parts = [];
        groups.push(parts);
      }
      i++;
      continue;
    }
    let found: { text: string; end: number } | null = null;
    for (let words = MAX_PHRASE_WORDS; words >= 1 && !found; words--) {
      const phrase = phraseAt(pieces, i, words);
      if (!phrase) continue;
      if (EXCEPTION_KEYS.includes(phrase.key)) return null;
      const translation = EN_TO_ES_DISPLAY.get(phrase.key);
      if (translation) found = { text: translation.text, end: phrase.end };
    }
    if (!found && SAME_IN_BOTH.has(glossaryKey(pieces[i].text))) found = { text: pieces[i].text, end: i };
    if (!found) return null;
    parts.push(capitalize(found.text));
    i = found.end + 1;
  }
  const filled = groups.filter(g => g.length);
  const line = filled.map(g => g.join(' · ')).join(' / ');
  const plain = (text: string) => glossaryKey(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return filled.length && plain(line) !== plain(variant) ? line : null;
}

/** Swatch colors approved by Daniel (24 Dec 2026), by the English name of the color. */
export const COLOR_SWATCHES: Readonly<Record<string, string>> = {
  Black: '#22252C',
  White: '#F2F2F2',
  Red: '#C4202B',
  Blue: '#2456C9',
  Green: '#2E8B57',
  Grey: '#8A8F99',
  Silver: '#A9AEB8',
  Gold: '#C9A54A',
  Pink: '#E68AB0',
  Lilac: '#B79BD9',
  'Light Blue': '#7EC8E3',
  Purple: '#6A4BA8',
  Yellow: '#F2C94C',
};

/** A swatch only when the whole variant is one known color ("Negro", "Light Blue"); else null. */
export function colorSwatch(variant: string | null): string | null {
  const key = glossaryKey(variant ?? '');
  if (!key) return null;
  const entry = GLOSSARY.find(e => e.kind === 'color' && [...e.es, ...e.en].some(form => glossaryKey(form) === key));
  return entry ? COLOR_SWATCHES[entry.en[0]] ?? null : null;
}
