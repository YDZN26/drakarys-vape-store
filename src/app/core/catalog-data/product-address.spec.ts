import { SLUG_MAX_LENGTH, addressSlug as productSlug } from './address-slug';
import { canonicalProductUrl, productIdFromAddress, productPath } from './product-address';

describe('product addresses (spec 09, 4.2)', () => {
  describe('productPath', () => {
    it('name with its variant, then the id', () => {
      expect(productPath(38, 'Cartucho Life Pod Eco II 10000 Puffs (Grape Ice)')).toBe('/product/cartucho-life-pod-eco-ii-10000-puffs-grape-ice-38');
    });

    it('lower case, without accents or ñ', () => {
      expect(productPath(36, 'Batería Life Pod Eco II')).toBe('/product/bateria-life-pod-eco-ii-36');
      expect(productPath(5, 'PIÑA Colada Ácida (Limón Ñandú)')).toBe('/product/pina-colada-acida-limon-nandu-5');
    });

    it('hyphens for spaces and symbols, never two together or at the ends', () => {
      expect(productPath(60, 'Batería Life Pod Eco III + Adaptador Eco II')).toBe('/product/bateria-life-pod-eco-iii-adaptador-eco-ii-60');
      expect(productPath(7, 'Papel 1 1/4 "King" & Co. (Mango/Ice)')).toBe('/product/papel-1-1-4-king-co-mango-ice-7');
      expect(productPath(8, '  -- Resistencia 0.8 ohm (Pack x5) --  ')).toBe('/product/resistencia-0-8-ohm-pack-x5-8');
      expect(productPath(9, "Vaper's ¡Ultra!  Mix")).toBe('/product/vaper-s-ultra-mix-9');
    });

    it('a name that ends in a number keeps it, and the id goes after it', () => {
      expect(productPath(147, 'Maxbar 20000')).toBe('/product/maxbar-20000-147');
    });

    it('a long name is cut at a whole word; the id is never cut', () => {
      const name = 'Kit Ultra Largo ' + 'Sabor Extraordinario '.repeat(10) + '(Uva)';
      const path = productPath(123456, name);
      const slug = path.replace('/product/', '').replace(/-123456$/, '');
      expect(path).toMatch(/-123456$/);
      expect(slug.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
      expect(slug).toMatch(/-sabor$|-extraordinario$/);
      expect(name.toLowerCase()).toContain(slug.split('-').slice(-2).join(' '));
    });

    it('without a name (or only symbols): the number alone', () => {
      expect(productPath(38)).toBe('/product/38');
      expect(productPath(38, '')).toBe('/product/38');
      expect(productPath(38, '¿?')).toBe('/product/38');
    });

    it('the canonical address has the real domain', () => {
      expect(canonicalProductUrl(38, 'Cartucho Life Pod Eco II 10000 Puffs (Grape Ice)')).toBe(
        'https://drakarysvapestore.com/product/cartucho-life-pod-eco-ii-10000-puffs-grape-ice-38',
      );
    });
  });

  describe('productIdFromAddress', () => {
    it('the old address and the address with the name', () => {
      expect(productIdFromAddress('38')).toBe(38);
      expect(productIdFromAddress('cartucho-life-pod-eco-ii-10000-puffs-grape-ice-38')).toBe(38);
    });

    it('only the last number counts, never a number of the name', () => {
      expect(productIdFromAddress('maxbar-jupiter-20000-puffs-147')).toBe(147);
      expect(productIdFromAddress('papel-1-1-4-7')).toBe(7);
      expect(productIdFromAddress('resistencia-0-8-ohm-8')).toBe(8);
      expect(productIdFromAddress('eco-ii-10000-puffs')).toBeNull(); // "puffs" at the end: no id
    });

    it('a wrong or old name still gives the id', () => {
      expect(productIdFromAddress('otro-nombre-38')).toBe(38);
      expect(productIdFromAddress('cartucho-vi%C3%B1a-38')).toBe(38);
      expect(productIdFromAddress('cartucho-%E0%A4%A-38')).toBe(38); // broken "%"
    });

    it('no valid number at the end: null', () => {
      for (const text of ['', 'cartucho', 'cartucho-', 'cartucho-38x', 'cartucho38', 'cartucho-0', '0', '-', 'cartucho-1234567890', null, undefined]) {
        expect(productIdFromAddress(text)).withContext(String(text)).toBeNull();
      }
    });

    it('every address it builds opens the same product', () => {
      const names = ['Cartucho Life Pod Eco II 10000 Puffs (Grape Ice)', 'Batería Life Pod Eco III + Adaptador Eco II', 'Maxbar 20000', 'Papel 1 1/4', '¿?', ''];
      names.forEach((name, i) => {
        const id = 1000 + i;
        const segment = productPath(id, name).replace('/product/', '');
        expect(productIdFromAddress(segment)).withContext(name).toBe(id);
      });
    });
  });

  it('productSlug never has double hyphens or hyphens at the ends', () => {
    for (const name of ['a -- b', '-a-', '(a)(b)', 'a/+/&b', '   ']) {
      expect(productSlug(name)).not.toMatch(/--|^-|-$/);
    }
  });
});
