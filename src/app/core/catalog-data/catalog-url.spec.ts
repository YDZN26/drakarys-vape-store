import { NO_FILTERS } from './catalog-filters';
import { UrlTree, DefaultUrlSerializer } from '@angular/router';
import { brandSlug, catalogAddressOf, catalogCategoryIdOf, catalogQueryParams, emptyQuery, parseCatalogQuery } from './catalog-url';

const tree = (url: string): UrlTree => new DefaultUrlSerializer().parse(url);

describe('catalog address', () => {
  it('the category comes from the path (4.2); the old ?categoryId= is still read', () => {
    expect(parseCatalogQuery({}, 'desechables')).toEqual(emptyQuery(2));
    expect(parseCatalogQuery({}, 'accesorios-99')).toEqual(emptyQuery(99));
    expect(parseCatalogQuery({ categoryId: '5' }, 'desechables').categoryId).toBe(2); // the path wins
    expect(parseCatalogQuery({}, 'no-existe')).toEqual({ ...emptyQuery(), categoryAsked: true });
    expect(parseCatalogQuery({ categoryId: '2' })).toEqual({ ...emptyQuery(2) });
    expect(parseCatalogQuery({ search: '  uva ' }).search).toBe('uva');
    expect(parseCatalogQuery({})).toEqual(emptyQuery());
  });

  it('reads and writes every filter and the sort', () => {
    const params = {
      puffs: '6000-12000,30000-plus',
      brand: 'waka,life-pod,mr-freeze',
      flavor: 'ice,fruity',
      max: '300',
      promo: '1',
      soldout: '1',
      sort: 'price-asc',
    };
    const query = parseCatalogQuery(params, 'desechables');
    expect(query.categoryId).toBe(2);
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
    expect(parseCatalogQuery(catalogQueryParams(query) as Record<string, string>, 'desechables')).toEqual(query);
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
    expect(query.categoryAsked).toBeTrue(); // the page shows "not found"
    expect(query.filters).toEqual({ ...NO_FILTERS, durations: ['6000-12000'], brands: ['Waka'] });
    expect(query.sort).toBe('recommended');
    expect(parseCatalogQuery({ max: '1e9' }).filters.maxPrice).toBeNull();
    expect(parseCatalogQuery({ search: 'x'.repeat(500) }).search.length).toBe(100);
  });

  it('defaults are left out of the address', () => {
    expect(catalogQueryParams(emptyQuery(5))).toEqual({
      search: null, puffs: null, brand: null, flavor: null, max: null, promo: null, soldout: null, sort: null,
    });
  });

  it('the catalog part of an address, and its category for the menu', () => {
    expect(catalogAddressOf(tree('/catalog/desechables?brand=waka'))).toEqual({ segment: 'desechables', params: { brand: 'waka' } });
    expect(catalogAddressOf(tree('/catalog?categoryId=2'))).toEqual({ segment: null, params: { categoryId: '2' } });
    expect(catalogAddressOf(tree('/product/x-38'))).toBeNull();
    expect(catalogAddressOf(tree('/catalog/a/b'))).toBeNull();
    expect(catalogCategoryIdOf(tree('/catalog/esencias'))).toBe(5); // old names of Bases libres
    expect(catalogCategoryIdOf(tree('/catalog/base-libre'))).toBe(5);
    expect(catalogCategoryIdOf(tree('/catalog/bases-libres'))).toBe(5);
    expect(catalogCategoryIdOf(tree('/catalog/sales'))).toBe(24);
    expect(catalogCategoryIdOf(tree('/catalog?categoryId=23'))).toBe(23);
    expect(catalogCategoryIdOf(tree('/catalog'))).toBeNull();
    expect(catalogCategoryIdOf(tree('/promotions'))).toBeNull();
  });

  it('brand slugs', () => {
    expect(['Life Pod', 'Mr. Freeze', '7 Clouds', 'G-Pulse'].map(brandSlug)).toEqual(['life-pod', 'mr-freeze', '7-clouds', 'g-pulse']);
  });
});
