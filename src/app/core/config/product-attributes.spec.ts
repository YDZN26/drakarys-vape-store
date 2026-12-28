import { BRANDS, FLAVOR_TYPE_WORDS, brandOf, durationOf, flavorTypesOf, normalizeWords } from './product-attributes';

describe('product attributes (spec 09, 4.4)', () => {
  it('finds the brand by whole words, longest first, in any case and with punctuation', () => {
    expect(brandOf('Cartucho Life Pod Eco II 10000 Puffs')).toBe('Life Pod');
    expect(brandOf('Esencia Mr. Freeze Menthol 100ml 3mg')).toBe('Mr. Freeze');
    expect(brandOf('Sal BTV 30ml 20mg')).toBe('BTV');
    expect(brandOf('Smok Nord 50W Kit')).toBe('Smok');
    expect(brandOf('Resistencia SMOK LP1 Coil Meshed 0.8 ohm')).toBe('Smok');
    expect(brandOf('Papelillos Lion Rolling Circus 1 1/4 Duko')).toBe('Lion Rolling Circus');
    expect(brandOf('Cartucho Caliburn G')).toBe('Uwell');
    expect(brandOf('Maxbar Jupiter By Vapengin 20000 Puffs')).toBe('Maxbar');
  });

  it('brands added on 24 Dec 2026', () => {
    const cases: [string, string][] = [
      ['Esencias Drakarys Premium 10ml', 'Drakarys'],
      ['Lost Angel 30000 Puffs', 'Lost Angel'],
      ['SWFT Meta 25000 Puffs', 'SWFT'],
      ['Nexa Ultra 50000 Puffs', 'Nexa'],
      ['Doze Up 12000 Puffs', 'Doze'],
      ['Funky Lands 15000 Puffs', 'Funky Lands'],
      ['One Use 9000 Puffs', 'One Use'],
      ['Cartucho Mi-Pod 2ml', 'Mi-Pod'],
      ['Resistencias Mi-pod Pro', 'Mi-Pod'],
      ['Bolsitas de nicotina Hiiio Masking', 'Hiiio'],
      ['Bolsitas de nicotina Zenn Masking', 'Zenn'],
      ['Bolsitas de nicotina G-Pulse', 'G-Pulse'],
      ['Vape IQ', 'Vape IQ'],
      ['Ade Nano Kit', 'Ade'],
    ];
    for (const [model, brand] of cases) expect(brandOf(model)).withContext(model).toBe(brand);
    expect(brandOf('Resistencia Smok Vape Pen')).toBe('Smok');
  });

  it('brands decided on 24 Dec 2026 (product lines and own names)', () => {
    const cases: [string, string][] = [
      ['Vinci Pod Royal Edition', 'Voopoo'],
      ['Resistencia Drag3, Drag X, Drag x plus', 'Voopoo'],
      ['Resistencia Pnp 80W', 'Voopoo'],
      ['Wenax K1', 'GeekVape'],
      ['Resistencia NOVO 2S', 'Smok'],
      ['Resistencia Xros 1.2ohm POD', 'Vaporesso'],
      ['Resistencia Luxe Q', 'Vaporesso'],
      ['Resistencia Gtx 60w-75w', 'Vaporesso'],
      ['Resistencia GT Core', 'Vaporesso'],
      ['Resistencia Gt Cores 50-85 Watts', 'Vaporesso'],
      ['Vidrio Sky Solo Plus', 'Vaporesso'],
      ['Resistencia Augvape Aio', 'Augvape'],
      ['Batería Sony 3000 mAh', 'Sony'],
      ['Batería Ewtto 3000mAh Li-ion', 'Ewtto'],
      ['Aspect K1 Pod', 'Aspect'],
      ['Algodon Cotton Bacon', 'Cotton Bacon'],
      ['Tabaco Tres Cruces 40grs', 'Tres Cruces'],
      ['Clippers', 'Clipper'],
      ['Esencias Steam Machine', 'Steam Machine'],
      ['Esencia 7 Clouds', '7 Clouds'],
      ['Esencia Mad Man 100ml 3mg', 'Mad Man'],
      ['Esencia Hero 100ml 3mg', 'Hero'],
      ['Esencia Mr. Yoop 60ml 3mg', 'Mr. Yoop'],
      ['Mr. Kool The Lazy 60ml', 'Mr. Kool'],
      ['Sal Montreal 30ml 35mg', 'Montreal'],
    ];
    for (const [model, brand] of cases) expect(brandOf(model)).withContext(model).toBe(brand);
    expect(brandOf('Mod Thor Pro')).toBeNull();
    expect(brandOf('Blunt Wrap 4X')).toBeNull();
  });

  it('a model without a known brand has none (nothing is made up)', () => {
    expect(brandOf('Colgantes')).toBeNull();
    expect(brandOf('Pipas Pequeñas')).toBeNull();
    // "Moon" only as a whole word.
    expect(brandOf('Honeymoon Pod')).toBeNull();
  });

  it('the duration is the number before "Puffs"', () => {
    expect(durationOf('Cartucho Life Pod Eco II 10000 Puffs')).toBe(10000);
    expect(durationOf('Waka 42000 Puffs (Grape)')).toBe(42000);
    expect(durationOf('Life Pod Xtra 800 puffs')).toBe(800);
    expect(durationOf('Modelo 20.000 Puffs')).toBe(20000);
    expect(durationOf('Life Pod SK (Monster Drink)')).toBeNull();
  });

  it('flavor types come from the variant words, in both languages', () => {
    expect(flavorTypesOf('Strawberry Kiwi Ice')).toEqual(['fruity', 'ice']);
    expect(flavorTypesOf('Mentinha Doce Mint')).toEqual(['menthol']);
    expect(flavorTypesOf('Watermelon Bubblegum')).toEqual(['fruity', 'bubblegum']);
    expect(flavorTypesOf('Monster Drink')).toEqual(['drink']);
    expect(flavorTypesOf('Sandía')).toEqual(['fruity']);
    expect(flavorTypesOf('Blue Raspberry Frost')).toEqual(['fruity', 'ice']);
    expect(flavorTypesOf('Negro')).toEqual([]);
    expect(flavorTypesOf(null)).toEqual([]);
  });

  it('the configuration has no accents or duplicates that would never match', () => {
    for (const words of Object.values(FLAVOR_TYPE_WORDS)) {
      for (const word of words) expect(normalizeWords(word)).toBe(word);
      expect(new Set(words).size).toBe(words.length);
    }
    expect(new Set(BRANDS.map(b => b.name)).size).toBe(BRANDS.length);
  });
});
