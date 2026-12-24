import { Product } from '../models/product.model';
import { containedWordCount, fragments, matchedVariantNames, scoreText, searchCatalog } from './catalog-search';
import { groupByModel } from './model-grouping';
import { buildModelViews } from './model-view';

const match = (search: string, name: string, similar = false) => scoreText(search, name, { similar }) !== null;
const noTranslations = { alternatives: () => [] as string[] };

function product(id: number, name: string, stock = 3, categoryId = 2, imageUrl: string | null = null): Product {
  return {
    id, categoryId, name, description: null, price: 100, stock, isActive: true, imageUrl, images: [],
    flavor: null, nicotineMg: null, productType: null, featured: false,
  };
}

const PRODUCTS = [
  product(1, 'Mi-Pod', 3, 1),
  product(2, 'Resistencias Mi-pod Pro', 3, 4),
  product(3, 'Cartucho Mi-Pod 2ml', 3, 4),
  product(4, 'Waka Smash Air 10000 Puffs (Mint Ice)'),
  product(5, 'Batería Life Pod Eco II', 3, 23, 'eco2.png'),
  product(6, 'Batería Life Pod Eco III + Adaptador Eco II', 3, 23),
  product(7, 'Cartucho Waka Creator 15000 Puffs (Fresa)', 3, 23),
  product(8, 'Waka Creator Pro Kit 15000 Puffs (Uva)', 3, 23),
  product(9, 'Life Pod Fit 30000 Puffs (Grape Ice)'),
  product(10, 'Life Pod Fit 30000 Puffs (Mint Bubblegum)'),
  product(11, 'Gippro 600 Puffs (Grape)', 0),
  product(12, 'Waka Smash Air 10000 Puffs (Maracumango)'),
  product(13, 'Life Pod SK (Passion Mango Frost)'),
  product(14, 'Elfbar Ice King 40000 Puffs (Grape Ice)'),
  product(15, 'Resistencia 0.8 ohmios', 3, 4),
  product(16, 'Sal BTV 30ml 20mg (Grape)', 3, 5),
  product(17, 'Esencia Mr. Freeze Menthol 100ml 3mg (Lime)', 3, 5),
  product(18, 'Colgantes', 0, 4),
];

describe('catalog search (spec 09, 4.6 and 9.42)', () => {
  it('splits like the app: accents, hyphens and glued units', () => {
    expect(fragments('Mi-Pod 2ml (Fresa/Uva) 0.8 OHMIOS')).toEqual(['mi', 'pod', '2', 'ml', 'fresa', 'uva', '0.8', 'ohmios']);
  });

  it('"Mi-Pod" brings only Mi-Pod, its coils and its cartridge; hyphen and spaces do not matter', () => {
    for (const search of ['mi-pod', 'mi pod', 'mipod']) {
      expect(PRODUCTS.filter(p => match(search, p.name)).map(p => p.id)).withContext(search).toEqual([1, 2, 3]);
    }
  });

  it('every word must match, from the start of a word, in any order', () => {
    expect(match('crea', 'Cartucho Waka Creator 15000 Puffs (Fresa)')).toBeTrue();
    expect(match('eator', 'Cartucho Waka Creator 15000 Puffs (Fresa)')).toBeFalse();
    expect(match('eco life', 'Batería Life Pod Eco II')).toBeTrue();
    expect(match('eco life fit', 'Batería Life Pod Eco II')).toBeFalse();
    expect(match('cartucho creator 15k', 'Waka Creator Pro Kit 15000 Puffs (Uva)')).toBeFalse();
    expect(match('cartucho creator 15k', 'Cartucho Waka Creator 15000 Puffs (Fresa)')).toBeTrue();
  });

  it('short words must be whole, except the last one while typing', () => {
    expect(match('mi', 'Waka Smash Air 10000 Puffs (Mint Ice)')).toBeTrue(); // still typing
    expect(match('mi ', 'Waka Smash Air 10000 Puffs (Mint Ice)')).toBeFalse();
    expect(match('mi air', 'Waka Smash Air 10000 Puffs (Mint Ice)')).toBeFalse();
    expect(match('mi ', 'Resistencia 0.8 ohmios')).toBeFalse();
  });

  it('numbers are exact: 15k = 15000, II = 2, "eco 2" is not "eco 3", units are optional', () => {
    expect(match('15k', 'Cartucho Waka Creator 15000 Puffs (Fresa)')).toBeTrue();
    expect(match('eco 2', 'Batería Life Pod Eco II')).toBeTrue();
    expect(match('eco ii', 'Batería Life Pod Eco II')).toBeTrue();
    expect(match('eco 3', 'Batería Life Pod Eco II')).toBeFalse();
    expect(match('30ml', 'Sal BTV 30ml 20mg (Grape)')).toBeTrue();
    expect(match('30 mg', 'Sal BTV 30ml 20mg (Grape)')).toBeFalse();
    expect(match('0.8', 'Resistencia 0.8 ohmios')).toBeTrue();
    expect(match('1500', 'Cartucho Waka Creator 15000 Puffs (Fresa)')).toBeFalse();
  });

  it('"elf bar" finds "Elfbar" and "lifepod" finds "Life Pod"', () => {
    expect(match('elf bar', 'Elfbar Ice King 40000 Puffs (Grape Ice)')).toBeTrue();
    expect(match('lifepod fit', 'Life Pod Fit 30000 Puffs (Grape Ice)')).toBeTrue();
  });

  it('both languages: "uva" finds Grape, "strawberry" finds Fresa, "battery" finds Batería', () => {
    expect(match('uva', 'Gippro 600 Puffs (Grape)')).toBeTrue();
    expect(match('strawberry', 'Cartucho Waka Creator 15000 Puffs (Fresa)')).toBeTrue();
    expect(match('battery eco 2', 'Batería Life Pod Eco II')).toBeTrue();
    expect(match('lanyard', 'Colgantes')).toBeTrue();
    expect(match('mango passion', 'Waka Smash Air 10000 Puffs (Maracumango)')).toBeTrue();
    expect(match('mango passion', 'Life Pod SK (Passion Mango Frost)')).toBeTrue();
    expect(scoreText('uva', 'Gippro 600 Puffs (Grape)', noTranslations)).toBeNull();
  });

  it('a translation replaces one word, never skips another', () => {
    expect(match('uva menta', 'Gippro 600 Puffs (Grape)')).toBeFalse();
  });

  it('one repeated or missing letter only with the tolerance on, words of 4 letters or more', () => {
    expect(match('menthhol', 'Esencia Mr. Freeze Menthol 100ml 3mg (Lime)')).toBeFalse();
    expect(match('menthhol', 'Esencia Mr. Freeze Menthol 100ml 3mg (Lime)', true)).toBeTrue();
    expect(match('mentol', 'Esencia Mr. Freeze Menthol 100ml 3mg (Lime)', true)).toBeTrue();
    expect(match('grap', 'Gippro 600 Puffs (Grape)', true)).toBeTrue();
    expect(match('gip 601', 'Gippro 600 Puffs (Grape)', true)).toBeFalse();
    expect(match('ics', 'Waka Smash Air 10000 Puffs (Mint Ice)', true)).toBeFalse();
  });

  describe('over the catalog, grouped by model', () => {
    const models = buildModelViews(groupByModel(PRODUCTS), { prices: null, kits: [] }, PRODUCTS);

    it('a flavor search groups by model and opens the matched flavor', () => {
      const result = searchCatalog(models, 'grape');
      const names = result.hits.map(h => h.model.name);
      // "Uva" (the Spanish word) also matches, after the exact English ones.
      expect(names).toEqual([
        'Life Pod Fit 30000 Puffs', 'Elfbar Ice King 40000 Puffs', 'Sal BTV 30ml 20mg', 'Waka Creator Pro Kit 15000 Puffs',
      ]);
      const fit = result.hits[0];
      expect(fit.byName).toBeFalse();
      expect(matchedVariantNames(fit)).toEqual(['Grape Ice']);
      expect(fit.productId).toBe(9);
      expect(result.similar).toBeFalse();
    });

    it('name matches first, with photo before, spare parts last', () => {
      const names = searchCatalog(models, 'eco').hits.map(h => h.model.name);
      expect(names).toEqual(['Batería Life Pod Eco II', 'Batería Life Pod Eco III + Adaptador Eco II']);
      const pod = searchCatalog(models, 'mi pod').hits.map(h => h.model.categoryId);
      expect(pod[pod.length - 1]).toBe(4);
    });

    it('similar ones only when nothing matches exactly, and it says so', () => {
      expect(searchCatalog(models, 'grape').similar).toBeFalse();
      const similar = searchCatalog(models, 'graape');
      expect(similar.similar).toBeTrue();
      expect(similar.hits.length).toBeGreaterThan(0);
      expect(searchCatalog(models, 'zzzz').hits).toEqual([]);
    });

    it('sold-out models only when nothing in stock matches: "Agotado por ahora"', () => {
      const lanyard = searchCatalog(models, 'colgantes');
      expect(lanyard.soldOutOnly).toBeTrue();
      expect(lanyard.hits.map(h => h.model.name)).toEqual(['Colgantes']);
      // Gippro (Grape) is sold out: "grape" shows the models in stock only.
      expect(searchCatalog(models, 'grape').hits.some(h => h.model.name.startsWith('Gippro'))).toBeFalse();
    });

    it('last resort, as the app: words found anywhere ("parecidos"), more words first, with the notice', () => {
      // "eco 10": "10" is not exact anywhere, so there is no exact match; "eco" is found.
      const eco = searchCatalog(models, 'eco 10');
      expect(eco.similar).toBeTrue();
      expect(eco.hits.map(h => h.model.name)).toEqual(['Batería Life Pod Eco II', 'Batería Life Pod Eco III + Adaptador Eco II']);
      // "wa cre": "wa" is a short word that is not the last one, so no exact match; both words are found in the Waka Creator models.
      const creator = searchCatalog(models, 'wa cre');
      expect(creator.similar).toBeTrue();
      expect(creator.hits.slice(0, 2).map(h => h.model.name)).toEqual([
        'Cartucho Waka Creator 15000 Puffs', 'Waka Creator Pro Kit 15000 Puffs',
      ]);
      // The one-letter tolerance goes before: "graape" never reaches the last resort.
      expect(searchCatalog(models, 'graape').hits.every(h => /grape/i.test(h.matchedVariants.map(v => v.name).join() + h.model.name))).toBeTrue();
      // Nothing anywhere: "Producto no encontrado".
      expect(searchCatalog(models, 'iqos').hits).toEqual([]);
    });

    it('counts the words found anywhere; numbers stay exact', () => {
      expect(containedWordCount('cre wa', 'Cartucho Waka Creator 15000 Puffs (Fresa)')).toBe(2);
      expect(containedWordCount('eco 10', 'Batería Life Pod Eco II')).toBe(1);
      expect(containedWordCount('eco 10000', 'Waka Smash Air 10000 Puffs (Mint Ice)')).toBe(1);
      expect(containedWordCount('iqos', 'Waka Smash Air 10000 Puffs (Mint Ice)')).toBe(0);
    });

    it('an empty search finds nothing', () => {
      expect(searchCatalog(models, '   ')).toEqual({ hits: [], similar: false, soldOutOnly: false });
    });
  });
});
