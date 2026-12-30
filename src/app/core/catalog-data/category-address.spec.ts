import { CATEGORY_SLUGS, canonicalCategoryUrl, categoryIdFromAddress, categoryPath } from './category-address';

describe('category addresses (spec 09, 4.2)', () => {
  const SEVEN: [number, string][] = [
    [2, '/catalog/desechables'],
    [23, '/catalog/cartuchos-y-baterias'],
    [5, '/catalog/bases-libres'],
    [24, '/catalog/sales'],
    [4, '/catalog/repuestos'],
    [1, '/catalog/recargables'],
    [3, '/catalog/tabaqueria'],
  ];

  it('the seven categories have a fixed name, whatever their name in the app', () => {
    for (const [id, path] of SEVEN) {
      expect(categoryPath(id)).toBe(path);
      expect(categoryPath(id, 'Otro nombre puesto en la app')).toBe(path);
    }
    expect(CATEGORY_SLUGS.size).toBe(7);
  });

  it('and each one is read back to its id', () => {
    for (const [id, path] of SEVEN) expect(categoryIdFromAddress(path.replace('/catalog/', ''))).toBe(id);
    expect(categoryIdFromAddress('Desechables')).toBe(2);
    expect(categoryIdFromAddress('tabaquer%C3%ADa')).toBe(3); // written by hand, then corrected
  });

  it('old and numbered addresses: esencias and base-libre open Bases libres, sales-24 opens Sales', () => {
    expect(categoryIdFromAddress('esencias')).toBe(5);
    expect(categoryIdFromAddress('Esencias')).toBe(5);
    expect(categoryIdFromAddress('sales-24')).toBe(24);
    expect(categoryIdFromAddress('base-libre')).toBe(5);
    expect(categoryIdFromAddress('bases-libres-5')).toBe(5);
    // Never built again: the category shows its own address.
    expect(categoryPath(5, 'Base libre')).toBe('/catalog/bases-libres');
  });

  it('a category created in the app: its name and its number, without touching code', () => {
    expect(categoryPath(99, 'Accesorios')).toBe('/catalog/accesorios-99');
    expect(categoryPath(25, 'Pods & Coils / Ñandú (Nuevo)')).toBe('/catalog/pods-coils-nandu-nuevo-25');
    expect(categoryPath(26, '')).toBe('/catalog/26');
    expect(categoryIdFromAddress('accesorios-99')).toBe(99);
    expect(categoryIdFromAddress('pods-coils-nandu-nuevo-25')).toBe(25);
    expect(categoryIdFromAddress('nombre-viejo-99')).toBe(99); // only the number counts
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
    expect(canonicalCategoryUrl(99, 'Accesorios')).toBe('https://drakarysvapestore.com/catalog/accesorios-99');
  });
});
