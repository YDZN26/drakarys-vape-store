import { CATEGORY_SLUGS, canonicalCategoryUrl, categoryIdFromAddress, categoryPath } from './category-address';

describe('category addresses (spec 09, 4.2)', () => {
  const SIX: [number, string][] = [
    [2, '/catalog/desechables'],
    [23, '/catalog/cartuchos-y-baterias'],
    [5, '/catalog/esencias'],
    [4, '/catalog/repuestos'],
    [1, '/catalog/recargables'],
    [3, '/catalog/tabaqueria'],
  ];

  it('the six categories have a fixed name, whatever their name in the app', () => {
    for (const [id, path] of SIX) {
      expect(categoryPath(id)).toBe(path);
      expect(categoryPath(id, 'Otro nombre puesto en la app')).toBe(path);
    }
    expect(CATEGORY_SLUGS.size).toBe(6);
  });

  it('and each one is read back to its id', () => {
    for (const [id, path] of SIX) expect(categoryIdFromAddress(path.replace('/catalog/', ''))).toBe(id);
    expect(categoryIdFromAddress('Desechables')).toBe(2);
    expect(categoryIdFromAddress('tabaquer%C3%ADa')).toBe(3); // written by hand, then corrected
  });

  it('a category created in the app: its name and its number, without touching code', () => {
    expect(categoryPath(24, 'Accesorios')).toBe('/catalog/accesorios-24');
    expect(categoryPath(25, 'Pods & Coils / Ñandú (Nuevo)')).toBe('/catalog/pods-coils-nandu-nuevo-25');
    expect(categoryPath(26, '')).toBe('/catalog/26');
    expect(categoryIdFromAddress('accesorios-24')).toBe(24);
    expect(categoryIdFromAddress('pods-coils-nandu-nuevo-25')).toBe(25);
    expect(categoryIdFromAddress('nombre-viejo-24')).toBe(24); // only the number counts
    expect(categoryIdFromAddress('desechables-2')).toBe(2);
  });

  it('the whole catalog has no category part', () => {
    expect(categoryPath(null)).toBe('/catalog');
    expect(categoryPath(undefined)).toBe('/catalog');
  });

  it('text that is neither a fixed name nor ends in a number: null (page not found)', () => {
    for (const text of ['', 'no-existe', 'desechable', 'esencias-x', '0', 'algo-0', null, undefined]) {
      expect(categoryIdFromAddress(text)).withContext(String(text)).toBeNull();
    }
  });

  it('the canonical address has the real domain and no filters', () => {
    expect(canonicalCategoryUrl(2)).toBe('https://drakarysvapestore.com/catalog/desechables');
    expect(canonicalCategoryUrl(24, 'Accesorios')).toBe('https://drakarysvapestore.com/catalog/accesorios-24');
  });
});
