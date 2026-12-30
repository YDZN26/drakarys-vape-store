import { PRODUCTS, catalogOf } from '../core/catalog-data/testing/phase6.fixture';
import { Category } from '../core/models/category.model';
import { brandCards, categoryCards, durationCards, featuredModels, homeCover, sealedKit } from './home-view';

// Categories in the order of the database (orden), not the mockup order.
const CATEGORIES: Category[] = [
  { id: 2, name: 'Desechable' }, { id: 23, name: 'Cartuchos y baterías' }, { id: 5, name: 'Base libre' },
  { id: 24, name: 'Sales' }, { id: 4, name: 'Repuesto' }, { id: 1, name: 'Recargable' }, { id: 3, name: 'Tabaqueria' },
];
const models = (products = PRODUCTS) => catalogOf(products).models;

describe('home (spec 09, 9.65)', () => {
  it('cover: the Eco II cartridge with its available flavors and price', () => {
    const cover = homeCover(models())!;
    expect(cover.model.name).toBe('Cartucho Life Pod Eco II 10000 Puffs');
    expect([cover.flavors, cover.model.price, cover.isCover]).toEqual([2, 185, true]);
  });

  it('cover: without Eco II flavors, the first featured model available', () => {
    const soldOut = PRODUCTS.map(p => (/Eco II 10000/.test(p.name) ? { ...p, stock: 0 } : p));
    const cover = homeCover(models(soldOut))!;
    expect(cover.isCover).toBeFalse();
    expect(cover.model.featured).toBeTrue();
  });

  it('categories in the order of the database, each with a different photo, none from the section before', () => {
    const cards = categoryCards(CATEGORIES, models(), ['https://example.test/eco-ii.webp']);
    expect(cards.map(c => c.category.id)).toEqual([2, 23, 5, 24, 4, 1, 3]);
    const photos = cards.map(c => c.photo).filter(Boolean);
    expect(new Set(photos).size).toBe(photos.length);
    expect(photos).not.toContain('https://example.test/eco-ii.webp');
    expect(cards.map(c => c.helpKey)).toEqual(['disposables', 'cartridges', 'freebase', 'salts', 'parts', 'refillables', 'tobacco']);
    expect(cards.find(c => c.category.id === 3)!.photo).toBeNull(); // no product: the color card
  });

  it('disposables by how long they last, with the ranges of 9.38, the count and "desde"', () => {
    expect(durationCards(models()).map(c => [c.key, c.count, c.from])).toEqual([
      ['up-to-5000', 1, 45],
      ['6000-12000', 1, 175],
      ['13000-28000', 1, 255],
      ['30000-plus', 1, 335],
    ]);
  });

  it('brands with more available models first, with the catalog link', () => {
    const brands = brandCards(models());
    expect(brands[0]).toEqual({ name: 'Life Pod', slug: 'life-pod', count: jasmine.any(Number) as unknown as number });
    expect(brands.length).toBeLessThanOrEqual(8);
    expect(brands.map(b => b.count)).toEqual([...brands.map(b => b.count)].sort((a, b) => b - a));
  });

  it('featured: every featured model available, grouped; none hides the section', () => {
    expect(featuredModels(models()).map(m => m.name)).toEqual(['Kit Life Pod Eco III', 'Rifbar MixPro 40000 Puffs']);
    expect(featuredModels(models(PRODUCTS.map(p => ({ ...p, featured: false }))))).toEqual([]);
  });

  it('the sealed Eco III kit only when available', () => {
    expect(sealedKit(models())!.price).toBe(405);
    expect(sealedKit(models(PRODUCTS.map(p => (p.id === 617 ? { ...p, stock: 0 } : p))))).toBeNull();
  });
});
