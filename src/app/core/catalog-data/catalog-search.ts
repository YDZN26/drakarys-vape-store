// Catalog search (spec 09, 4.6 and 9.42), in the browser over the catalog in memory.
// The rules are the sales app's, written here from their description (not copied):
// - every word must match, in any order;
// - a word matches the START of a word of the name, or several words written together
//   ("lifepod" → "Life Pod", "mipod" → "Mi-Pod"); never the middle of a word;
// - words of 1 or 2 letters must be whole words, except the last one while typing;
// - numbers are exact (15k = 15000, II = 2), with or without their unit (30ml);
// - a translation replaces one word, never skips another.
// The web adds: both languages (product glossary), and, only when nothing matches
// exactly, a tolerance of one repeated or missing letter, with a notice.

import { searchAlternatives, searchPhrases } from '../i18n/product-glossary';
import { Product } from '../models/product.model';
import { isAvailable, splitName } from './model-grouping';
import { ModelView } from './model-view';

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
const UNITS = ['ml', 'mg', 'puffs'];
const NUMBER = /^\d+(\.\d+)?$/;

/** Lowercase, no accents; punctuation and the hyphen are spaces; "30ml" → "30 ml". */
export function fragments(text: string): string[] {
  return (text ?? '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/(^|[^\d])\.|\.(?!\d)/g, '$1 ')
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
}

interface NumberItem {
  value: number;
  unit?: string;
  text: string;
}

function numbersOf(parts: string[]): { numbers: NumberItem[]; used: Set<number> } {
  const numbers: NumberItem[] = [];
  const used = new Set<number>();
  parts.forEach((part, i) => {
    if (used.has(i)) return;
    if (ROMAN[part] !== undefined) {
      numbers.push({ value: ROMAN[part], text: part });
      return;
    }
    if (!NUMBER.test(part)) return;
    const next = parts[i + 1];
    if (next === 'k') {
      numbers.push({ value: parseFloat(part) * 1000, text: part });
      used.add(i + 1);
    } else if (next && UNITS.includes(next)) {
      numbers.push({ value: parseFloat(part), unit: next, text: part });
      used.add(i + 1);
    } else {
      numbers.push({ value: parseFloat(part), text: part });
    }
  });
  return { numbers, used };
}

interface Target {
  joined: string;
  starts: number[];
  ends: Set<number>;
  words: string[];
  numbers: NumberItem[];
}

function analyzeTarget(text: string): Target {
  const parts = fragments(text);
  const starts: number[] = [];
  const ends = new Set<number>();
  let joined = '';
  for (const part of parts) {
    starts.push(joined.length);
    joined += part;
    ends.add(joined.length);
  }
  return { joined, starts, ends, words: parts, numbers: numbersOf(parts).numbers };
}

type QueryItem = { kind: 'number'; number: NumberItem; roman: boolean } | { kind: 'word'; text: string };

function analyzeQuery(text: string): QueryItem[] {
  const parts = fragments(text);
  const { numbers, used } = numbersOf(parts);
  const items: QueryItem[] = [];
  let n = 0;
  parts.forEach((part, i) => {
    if (used.has(i)) return;
    if (ROMAN[part] !== undefined || NUMBER.test(part)) {
      items.push({ kind: 'number', number: numbers[n++], roman: ROMAN[part] !== undefined });
    } else {
      items.push({ kind: 'word', text: part });
    }
  });
  return items;
}

/** 0: matches a whole word; 1: matches the start of a word; null: no match. */
function segmentQuality(segment: string, target: Target, typing: boolean): number | null {
  if (!segment) return null;
  let best: number | null = null;
  for (const start of target.starts) {
    if (!target.joined.startsWith(segment, start)) continue;
    if (target.ends.has(start + segment.length)) return 0;
    if (segment.length > 2 || typing) best = 1;
  }
  return best;
}

function numberQuality(item: { number: NumberItem; roman: boolean }, target: Target, typing: boolean): number | null {
  const { number } = item;
  if (target.numbers.some(t => t.value === number.value && (number.unit === undefined || t.unit === number.unit))) return 0;
  // "i" of "ice" while typing: a roman numeral may also be the start of a word.
  if (item.roman && typing) return segmentQuality(number.text, target, true);
  return null;
}

/** All one-letter deletions: covers a repeated letter in the search ("mentthol"). */
function deletions(word: string): string[] {
  const out = new Set<string>();
  for (let i = 0; i < word.length; i++) out.add(word.slice(0, i) + word.slice(i + 1));
  return [...out];
}

/** One repeated or missing letter, words of 4 letters or more, from the start of a word. */
function similarQuality(word: string, target: Target): number | null {
  if (word.length < 4) return null;
  const searched = [word, ...deletions(word)].filter(w => w.length >= 3);
  for (const candidate of target.words) {
    // Missing letter in the search ("mentol" for "menthol"): delete one from the name.
    const names = [candidate, ...(candidate.length >= 4 ? deletions(candidate) : [])];
    if (searched.some(s => names.some(n => n.startsWith(s)))) return 3;
  }
  return null;
}

export type Alternatives = (term: string) => string[];

export interface SearchOptions {
  /** Forms in the other language; the glossary by default. */
  alternatives?: Alternatives;
  /** Known phrases kept together ("mango passion"); the glossary by default. */
  phrases?: (words: string[]) => string[][];
  /** Allow one repeated or missing letter. */
  similar?: boolean;
}

/**
 * Score of a text for a search: null if it does not match; lower is better (what was
 * written, together and whole, without translations, goes first).
 */
export function scoreText(search: string, text: string, options: SearchOptions = {}): number | null {
  const items = analyzeQuery(search);
  if (!items.length) return 0;
  const alternatives = options.alternatives ?? searchAlternatives;
  const target = analyzeTarget(text);
  const typingLast = !/\s$/.test(search);
  const last = items.length - 1;
  const quality: (number | null)[] = items.map(() => null);
  const improve = (i: number, q: number | null) => {
    if (q !== null && (quality[i] === null || q < quality[i]!)) quality[i] = q;
  };

  items.forEach((item, a) => {
    const typing = typingLast && a === last;
    if (item.kind === 'number') {
      improve(a, numberQuality(item, target, typing));
      return;
    }
    // The word alone, and joined to the next ones ("mi pod" → "mipod"), up to 4 words.
    let segment = '';
    for (let b = a; b < items.length && b < a + 4; b++) {
      const next = items[b];
      if (next.kind !== 'word') break;
      segment += next.text;
      const q = segmentQuality(segment, target, typingLast && b === last);
      if (q !== null) for (let i = a; i <= b; i++) improve(i, q);
    }
    // Translations: instead of this word (they never cover another one).
    for (const form of alternatives(item.text)) {
      const q = segmentQuality(fragments(form).join(''), target, typing);
      improve(a, q === null ? null : q + 2);
    }
    if (options.similar && quality[a] === null) improve(a, similarQuality(item.text, target));
  });

  // Known phrases ("mango passion" → "Maracumango"): their translation covers all their words.
  const words = items.map(i => (i.kind === 'word' ? i.text : null));
  const phrases = options.phrases ?? (options.alternatives ? () => [] : searchPhrases);
  let index = 0;
  for (const group of phrases(words.filter((w): w is string => w !== null))) {
    if (group.length > 1) {
      const phrase = group.join(' ');
      for (const form of alternatives(phrase)) {
        const q = segmentQuality(fragments(form).join(''), target, typingLast);
        if (q !== null) {
          let seen = -1;
          items.forEach((item, i) => {
            if (item.kind === 'word' && ++seen >= index && seen < index + group.length) improve(i, q + 2);
          });
        }
      }
    }
    index += group.length;
  }

  if (quality.some(q => q === null)) return null;
  const sum = (quality as number[]).reduce((t, q) => t + q, 0);
  // Everything written together, from the start of a word: first.
  const together = segmentQuality(fragments(search).join(''), target, typingLast) !== null;
  return (together ? 0 : 100) + sum;
}

export function hasSearchWords(search: string): boolean {
  return analyzeQuery(search).length > 0;
}

// ── Search over the catalog, grouped by model ────────────────────────────────

export interface SearchHit {
  model: ModelView;
  /** Variants that matched when the model name alone does not ("Grape Ice", "Grape"...). */
  matchedVariants: Product[];
  /** The model name matched (all its variants count). */
  byName: boolean;
  /** Variant the card opens: the matched flavor when the search was a flavor. */
  productId: number;
  score: number;
}

export interface SearchResult {
  hits: SearchHit[];
  /** No exact match: these are similar ones (one letter of tolerance). */
  similar: boolean;
  /** Only sold-out models match: "Agotado por ahora". */
  soldOutOnly: boolean;
}

const SPARE_PARTS = 4;

function rank(hit: SearchHit): number {
  // As the mockup: name matches first, with photo before, spare parts last.
  return (hit.byName ? 0 : 2) + (hit.model.photo ? 0 : 1) + (hit.model.categoryId === SPARE_PARTS ? 4 : 0);
}

function hitsFor(models: readonly ModelView[], search: string, options: SearchOptions): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const model of models) {
    const nameScore = scoreText(search, model.name, options);
    const scored = model.variants
      .map(v => ({ v, score: scoreText(search, v.name, options) }))
      .filter((s): s is { v: Product; score: number } => s.score !== null);
    if (nameScore === null && !scored.length) continue;
    const byName = nameScore !== null;
    const matched = byName ? [] : scored.map(s => s.v);
    const inStock = matched.filter(isAvailable);
    const productId = byName ? model.productId : (inStock[0] ?? matched[0]).id;
    const score = Math.min(...(byName ? [nameScore!] : []), ...scored.map(s => s.score));
    hits.push({ model, matchedVariants: matched, byName, productId, score });
  }
  return hits;
}

function sortHits(hits: SearchHit[]): SearchHit[] {
  return hits
    .map((hit, i) => ({ hit, i }))
    .sort((a, b) => rank(a.hit) - rank(b.hit) || a.hit.score - b.hit.score || a.i - b.i)
    .map(x => x.hit);
}

/** A hit is in stock when its model is, and (for a flavor match) one of its matched variants. */
function inStock(hit: SearchHit): boolean {
  return hit.model.available && (hit.byName || hit.matchedVariants.some(isAvailable));
}

/**
 * Searches the catalog: exact matches first; only if there are none, similar ones
 * (one letter). Sold-out models appear only when nothing in stock matches.
 */
/**
 * How many search words appear anywhere in a text, even inside another word (the
 * app's "parecidos"). Numbers still have to be exact.
 */
export function containedWordCount(search: string, text: string, options: SearchOptions = {}): number {
  const alternatives = options.alternatives ?? searchAlternatives;
  const target = analyzeTarget(text);
  return analyzeQuery(search).filter(item => {
    if (item.kind === 'number') return numberQuality(item, target, false) !== null;
    return [item.text, ...alternatives(item.text)].some(term => {
      const joined = fragments(term).join('');
      return !!joined && target.joined.includes(joined);
    });
  }).length;
}

/**
 * Last resort, as the app: models whose name has enough of the search words anywhere
 * (1 word for a search of 1 or 2 words, half of them otherwise); more words first.
 */
function containedHits(models: readonly ModelView[], search: string, options: SearchOptions): SearchHit[] {
  const total = analyzeQuery(search).length;
  const minimum = total <= 2 ? 1 : Math.ceil(total / 2);
  const hits: SearchHit[] = [];
  for (const model of models) {
    const counted = model.variants.map(v => ({ v, n: containedWordCount(search, v.name, options) }));
    const best = Math.max(0, ...counted.map(c => c.n));
    if (best < minimum) continue;
    const byName = containedWordCount(search, model.name, options) === best;
    const matched = byName ? [] : counted.filter(c => c.n === best).map(c => c.v);
    const productId = byName ? model.productId : (matched.filter(isAvailable)[0] ?? matched[0]).id;
    // Lower score is better: more words found first.
    hits.push({ model, matchedVariants: matched, byName, productId, score: total - best });
  }
  return hits;
}

/**
 * Searches the catalog, in this order: exact matches; if none, one repeated or missing
 * letter; if none, the app's "parecidos" (words found anywhere). The last two say so.
 * Sold-out models appear only when nothing in stock matches.
 */
export function searchCatalog(models: readonly ModelView[], search: string, options: SearchOptions = {}): SearchResult {
  if (!hasSearchWords(search)) return { hits: [], similar: false, soldOutOnly: false };
  let similar = false;
  let contained = false;
  let hits = hitsFor(models, search, { ...options, similar: false });
  if (!hits.length) {
    hits = hitsFor(models, search, { ...options, similar: true });
    similar = hits.length > 0;
  }
  if (!hits.length) {
    hits = containedHits(models, search, options);
    similar = contained = hits.length > 0;
  }
  const available = hits.filter(inStock);
  const soldOutOnly = hits.length > 0 && available.length === 0;
  const shown = soldOutOnly ? hits : available;
  return { hits: contained ? sortByWords(shown) : sortHits(shown), similar, soldOutOnly };
}

/** "Parecidos": more words found first, then as the other results. */
function sortByWords(hits: SearchHit[]): SearchHit[] {
  return hits
    .map((hit, i) => ({ hit, i }))
    .sort((a, b) => a.hit.score - b.hit.score || rank(a.hit) - rank(b.hit) || a.i - b.i)
    .map(x => x.hit);
}

/** "Grape Ice, Grape y 3 más": the matched variants, for the result line. */
export function matchedVariantNames(hit: SearchHit): string[] {
  return hit.matchedVariants.map(v => splitName(v.name).variant).filter((v): v is string => !!v);
}
