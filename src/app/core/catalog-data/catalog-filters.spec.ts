import { Product } from '../models/product.model';
import {
  CatalogFilters,
  NO_FILTERS,
  applyFilters,
  buildFacets,
  durationRangeOf,
  sortModels,
  sortOptionsFor,
} from './catalog-filters';
import { groupByModel, isHiddenTestProduct } from './model-grouping';
import { ModelView, buildModelViews } from './model-view';
import { CATALOG_2026_12_30 } from './testing/catalog-2026-12-30.fixture';
import { searchCatalog } from './catalog-search';

function model(name: string, extra: Partial<ModelView> = {}): ModelView {
  return {
    key: name.toLowerCase(), name, categoryId: 2, brand: null, duration: null, flavorTypes: [], variantCount: 1,
    variantWord: 'flavors', photo: null, available: true, featured: false, price: 100, from: false, was: null,
    partialPromotion: false, onPromotion: false, kit: null, combo: null, offer: null, productId: 1, variants: [], ...extra,
  };
}

const filters = (f: Partial<CatalogFilters>): CatalogFilters => ({ ...NO_FILTERS, ...f });

const MODELS = [
  model('Waka Pocket', { brand: 'Waka', duration: 6000, flavorTypes: ['fruity'], price: 175 }),
  model('Life Pod SK', { brand: 'Life Pod', duration: null, flavorTypes: ['ice', 'fruity'], price: 225, photo: 'sk.png' }),
  model('Gippro 600', { brand: 'Gippro', duration: 600, flavorTypes: ['fruity', 'ice'], price: 45 }),
  model('Black Sheep Dual', { brand: 'Black Sheep', duration: 40000, flavorTypes: ['bubblegum'], price: 335, variantCount: 6 }),
  model('Maxbar Jupiter', { brand: 'Maxbar', duration: 20000, flavorTypes: ['ice'], price: 199, onPromotion: true, was: 285 }),
  model('Waka Smash Air', { brand: 'Waka', duration: 10000, flavorTypes: ['drink'], price: 215, available: false }),
];

describe('catalog filters', () => {
  it('duration ranges have no gaps (9.38)', () => {
    expect([5000, 5001, 12000, 12001, 28000, 28001, 55000].map(durationRangeOf)).toEqual([
      'up-to-5000', '6000-12000', '6000-12000', '13000-28000', '13000-28000', '30000-plus', '30000-plus',
    ]);
    expect(durationRangeOf(null)).toBeNull();
  });

  it('without filters: only available models', () => {
    expect(applyFilters(MODELS, NO_FILTERS).length).toBe(5);
    expect(applyFilters(MODELS, filters({ soldOut: true })).length).toBe(6);
  });

  it('options of one filter add up; different filters must all be met', () => {
    expect(applyFilters(MODELS, filters({ brands: ['Waka', 'Gippro'] })).map(m => m.name)).toEqual(['Waka Pocket', 'Gippro 600']);
    expect(applyFilters(MODELS, filters({ brands: ['Waka', 'Gippro'], flavors: ['ice'] })).map(m => m.name)).toEqual(['Gippro 600']);
    expect(applyFilters(MODELS, filters({ durations: ['13000-28000', '30000-plus'] })).map(m => m.name)).toEqual([
      'Black Sheep Dual', 'Maxbar Jupiter',
    ]);
    expect(applyFilters(MODELS, filters({ maxPrice: 200 })).map(m => m.name)).toEqual(['Waka Pocket', 'Gippro 600', 'Maxbar Jupiter']);
    expect(applyFilters(MODELS, filters({ promotion: true })).map(m => m.name)).toEqual(['Maxbar Jupiter']);
  });

  it('each option counts the models it leaves with the other filters applied', () => {
    const facets = buildFacets(MODELS, filters({ flavors: ['ice'] }));
    expect(facets.brands.map(o => [o.value, o.count])).toEqual([['Gippro', 1], ['Life Pod', 1], ['Maxbar', 1]]);
    // Its own options are counted without itself.
    expect(facets.flavors.map(o => [o.value, o.count, o.active])).toEqual([
      ['fruity', 3, false], ['ice', 3, true], ['bubblegum', 1, false],
    ]);
  });

  it('options without results are not offered, but an active one stays even with 0', () => {
    const facets = buildFacets(MODELS, filters({ brands: ['Black Sheep'], flavors: ['drink'] }));
    expect(facets.flavors.find(o => o.value === 'drink')).toEqual({ value: 'drink', count: 0, active: true });
    expect(facets.brands.find(o => o.value === 'Black Sheep')).toEqual({ value: 'Black Sheep', count: 0, active: true });
    expect(facets.brands.some(o => o.value === 'Waka')).toBeFalse();
    expect(facets.show.flavor).toBeTrue();
  });

  it('a filter shows only with 2 options with results, or when in use', () => {
    const essences = [
      model('BTV', { categoryId: 5, brand: 'BTV', flavorTypes: ['fruity'], price: 165 }),
      model('Hypnos', { categoryId: 5, brand: 'Hypnos', flavorTypes: ['fruity'], price: 145 }),
    ];
    const facets = buildFacets(essences, NO_FILTERS);
    expect(facets.show).toEqual({ duration: false, brand: true, flavor: false, price: true, promotion: false, soldOut: false });
  });

  it('price bar limits come from the models; the promotion and sold-out counts too', () => {
    const facets = buildFacets(MODELS, NO_FILTERS);
    expect(facets.price).toEqual({ min: 45, max: 335 });
    expect(facets.promotionCount).toBe(1);
    expect(facets.soldOutCount).toBe(1);
  });

  it('lists the 8 brands with more models first, and keeps an active brand among them', () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      Array.from({ length: 10 - i }, (_, k) => model(`M${i}-${k}`, { brand: `Brand ${String.fromCharCode(65 + i)}` })),
    ).reduce((all, group) => all.concat(group), [] as ModelView[]);
    const facets = buildFacets(many, filters({ brands: ['Brand J'] }));
    expect(facets.topBrands.map(o => o.value)).toEqual([
      'Brand A', 'Brand B', 'Brand C', 'Brand D', 'Brand E', 'Brand F', 'Brand G', 'Brand H', 'Brand J',
    ]);
    expect(facets.brands.length).toBe(10);
  });

  describe('sort', () => {
    it('recommended: featured, photo, more variants, name; sold out always last', () => {
      const sorted = sortModels([...MODELS, model('Zeta', { featured: true })], 'recommended').map(m => m.name);
      expect(sorted).toEqual(['Zeta', 'Life Pod SK', 'Black Sheep Dual', 'Gippro 600', 'Maxbar Jupiter', 'Waka Pocket', 'Waka Smash Air']);
    });

    it('price, flavors and puffs, with sold out last', () => {
      expect(sortModels(MODELS, 'price-asc').map(m => m.price)).toEqual([45, 175, 199, 225, 335, 215]);
      expect(sortModels(MODELS, 'price-desc').map(m => m.price)).toEqual([335, 225, 199, 175, 45, 215]);
      expect(sortModels(MODELS, 'flavors')[0].name).toBe('Black Sheep Dual');
      expect(sortModels(MODELS, 'puffs').map(m => m.duration)).toEqual([40000, 20000, 6000, 600, null, 10000]);
    });

    it('"Más puffs" only where models have a duration', () => {
      expect(sortOptionsFor(MODELS)).toContain('puffs');
      expect(sortOptionsFor([model('Filtros Moon')])).not.toContain('puffs');
    });
  });

  it('models shown per category with the data of 30 Dec 2026 (Esencia split into Base libre and Sales)', () => {
    const products: Product[] = CATALOG_2026_12_30.map(([id, categoryId, price, inStock, name]) => ({
      id, categoryId, name, price, stock: inStock, description: null, isActive: true, imageUrl: null, images: [],
      flavor: null, nicotineMg: null, productType: null, featured: false,
    })).filter(p => !isHiddenTestProduct(p.name));
    const views = buildModelViews(groupByModel(products), { prices: null, kits: [] }, products);
    const count = (categoryId: number | null, soldOut = false) =>
      applyFilters(views.filter(v => categoryId === null || v.categoryId === categoryId), filters({ soldOut })).length;
    const table: [string, number, number, number][] = [
      ['Desechables', 2, 34, 56],
      ['Cartuchos y baterías', 23, 19, 20],
      ['Base libre', 5, 26, 27],
      ['Sales', 24, 15, 21],
      ['Repuestos', 4, 34, 39],
      ['Recargables', 1, 14, 17],
      ['Tabaquería', 3, 47, 48],
    ];
    for (const [name, id, available, all] of table) {
      expect([count(id), count(id, true)]).withContext(name).toEqual([available, all]);
    }
    expect([count(null), count(null, true)]).toEqual([189, 228]);
  });

  describe('Base libre (5) and Sales (24), as Esencias before (spec 09, 9.83)', () => {
    const products: Product[] = CATALOG_2026_12_30.map(([id, categoryId, price, inStock, name]) => ({
      id, categoryId, name, price, stock: inStock, description: null, isActive: true, imageUrl: null, images: [],
      flavor: null, nicotineMg: null, productType: null, featured: false,
    })).filter(p => !isHiddenTestProduct(p.name));
    const views = buildModelViews(groupByModel(products), { prices: null, kits: [] }, products);
    const of = (id: number) => views.filter(v => v.categoryId === id);

    it('their variants are called flavors, never "options"', () => {
      for (const id of [5, 24]) {
        const words = new Set(of(id).filter(m => m.variantCount > 1).map(m => m.variantWord));
        expect([...words]).withContext(String(id)).toEqual(['flavors']);
      }
    });

    it('brand filter, and no puff ranges (only disposables have them)', () => {
      for (const id of [5, 24]) {
        expect(of(id).some(m => !!m.brand)).withContext(String(id)).toBeTrue();
        const brand = of(id).find(m => m.brand && m.available)!.brand!;
        expect(applyFilters(of(id), filters({ brands: [brand] })).length).withContext(String(id)).toBeGreaterThan(0);
      }
    });

    it('searching "esencia" finds Base libre, "sales" and "sal" find Sales', () => {
      const categories = (search: string) => new Set(searchCatalog(views, search).hits.map(h => h.model.categoryId));
      expect(categories('esencia').has(5)).toBeTrue();
      expect(categories('sales').has(24)).toBeTrue();
      expect(categories('sal').has(24)).toBeTrue();
    });
  });
});
