import { NO_FILTERS } from './catalog-filters';
import { brandSlug, catalogQueryParams, emptyQuery, parseCatalogQuery } from './catalog-url';

describe('catalog address', () => {
  it('the current addresses keep working', () => {
    expect(parseCatalogQuery({ categoryId: '2' })).toEqual({ ...emptyQuery(2) });
    expect(parseCatalogQuery({ search: '  uva ' }).search).toBe('uva');
    expect(parseCatalogQuery({})).toEqual(emptyQuery());
  });

  it('reads and writes every filter and the sort', () => {
    const params = {
      categoryId: '2',
      puffs: '6000-12000,30000-plus',
      brand: 'waka,life-pod,mr-freeze',
      flavor: 'ice,fruity',
      max: '300',
      promo: '1',
      soldout: '1',
      sort: 'price-asc',
    };
    const query = parseCatalogQuery(params);
    expect(query.filters).toEqual({
      durations: ['6000-12000', '30000-plus'],
      brands: ['Waka', 'Life Pod', 'Mr. Freeze'],
      flavors: ['ice', 'fruity'],
      maxPrice: 300,
      promotion: true,
      soldOut: true,
    });
    expect(query.sort).toBe('price-asc');
    expect(catalogQueryParams(query)).toEqual({ ...params, search: null });
    expect(parseCatalogQuery(catalogQueryParams(query) as Record<string, string>)).toEqual(query);
  });

  it('badly written values are ignored, never an error (9.48)', () => {
    const query = parseCatalogQuery({
      categoryId: 'abc',
      puffs: 'mucho,6000-12000,,6000-12000',
      brand: 'no-such-brand,WAKA',
      flavor: 'salty',
      max: '-5',
      promo: 'yes',
      sort: 'random',
    });
    expect(query.categoryId).toBeNull();
    expect(query.filters).toEqual({ ...NO_FILTERS, durations: ['6000-12000'], brands: ['Waka'] });
    expect(query.sort).toBe('recommended');
    expect(parseCatalogQuery({ max: '1e9' }).filters.maxPrice).toBeNull();
    expect(parseCatalogQuery({ search: 'x'.repeat(500) }).search.length).toBe(100);
  });

  it('defaults are left out of the address', () => {
    expect(catalogQueryParams(emptyQuery(5))).toEqual({
      categoryId: '5', search: null, puffs: null, brand: null, flavor: null, max: null, promo: null, soldout: null, sort: null,
    });
  });

  it('brand slugs', () => {
    expect(['Life Pod', 'Mr. Freeze', '7 Clouds', 'G-Pulse'].map(brandSlug)).toEqual(['life-pod', 'mr-freeze', '7-clouds', 'g-pulse']);
  });
});
