import {
  GLOSSARY,
  englishProductName,
  localizedProductName,
  searchAlternatives,
  searchPhrases,
  spanishWords,
  spanishLine,
  colorSwatch,
} from './product-glossary';

describe('product glossary (spec 09, 4.9)', () => {
  describe('English names: the type goes after the model and before the measures', () => {
    const cases: [string, string][] = [
      ['Batería Life Pod Eco II', 'Life Pod Eco II Battery'],
      ['Batería Life Pod Eco III + Adaptador Eco II', 'Life Pod Eco III Battery + Eco II Adapter'],
      ['Sal BTV 30ml 20mg', 'BTV Nic Salt 30ml 20mg'],
      ['Papelillo OCB Cañamo Orgánico 1 1/4', 'OCB Organic Hemp Rolling Papers 1 1/4'],
      ['Kit Papelillo Moon 1 1/4 + Filtro', 'Moon Rolling Papers Kit 1 1/4 + Filter'],
      ['Papelillo OCB Premium Slim', 'OCB Premium Slim Rolling Papers'],
      ['Cartucho Life Pod Eco II 10000 Puffs', 'Life Pod Eco II Cartridge 10000 Puffs'],
      ['Esencia Zomo 60ml Kit 3mg', 'Zomo E-liquid Kit 60ml 3mg'],
      ['Resistencia Geekvape 0.8 ohmios', 'Geekvape Coil 0.8 ohm'],
      ['Batería Sony 3000 mAh', 'Sony Battery 3000 mAh'],
      ['Bolsitas de Nicotina IGNITE 18mg', 'IGNITE Nicotine Pouches 18mg'],
      ['Hojitas de nicotina Waka', 'Waka Nicotine Strips'],
      ['Kit Pipa de Vidrio + Filtros', 'Glass Pipe Kit + Filters'],
      ['Kit Life Pod Eco III', 'Life Pod Eco III Kit'],
      ['Sale Vaplucky 5ml Sabores Variados', 'Vaplucky Nic Salt 5ml Assorted Flavors'],
      ['Filtros OCB Virgin Slim 6mm bolsa x150', 'OCB Virgin Slim Filters 6mm Bag x150'],
      ['Algodón COTN Paquete', 'COTN Cotton Pack'],
      ['Tabaco Tres Cruces 40grs', 'Tres Cruces Tobacco 40grs'],
      ['Repuesto para zippo', 'Zippo Replacement Part'],
      ['Papelillos Zomo + Filtro Perfect Pack Large', 'Zomo Rolling Papers + Filter Perfect Pack Large'],
      ['Liquido Zippo', 'Zippo Lighter Fluid'],
    ];
    for (const [spanish, english] of cases) {
      it(`${spanish} → ${english}`, () => expect(englishProductName(spanish)).toBe(english));
    }
  });

  it('words that describe the type move with it', () => {
    expect(englishProductName('Encendedor Recargable I-LIGHTER')).toBe('I-LIGHTER Refillable Lighter');
    expect(englishProductName('Encendedor Soplete Recargable')).toBe('Refillable Torch Lighter');
    expect(englishProductName('Papelillos Saborizados Fumanchu')).toBe('Fumanchu Flavored Rolling Papers');
    expect(englishProductName('Grinders pequeños de Colores')).toBe('Small Colored Grinders');
    expect(englishProductName('Cartucho Life Pod Eco III Recargable')).toBe('Life Pod Eco III Refillable Cartridge');
  });

  it('a one-word brand in lowercase gets its usual spelling; other spellings stay', () => {
    expect(englishProductName('Repuesto para zippo')).toBe('Zippo Replacement Part');
    expect(englishProductName('Resistencia SMOK LP1 Coil Meshed 0.8 ohm')).toBe('SMOK LP1 Coil Meshed 0.8 ohm');
    expect(englishProductName('Resistencias Mi-pod Pro')).toBe('Mi-pod Pro Coils');
  });

  it('lanyards: "Colgantes" and "Colgante"', () => {
    expect(englishProductName('Colgantes')).toBe('Lanyards');
    expect(englishProductName('Colgante')).toBe('Lanyard');
  });

  it('the English word is not repeated when the name already has it', () => {
    expect(englishProductName('Resistencia SMOK LP1 Coil Meshed 0.8 ohm')).toBe('SMOK LP1 Coil Meshed 0.8 ohm');
    expect(englishProductName('Algodon Cotton Bacon')).toBe('Cotton Bacon');
  });

  it('ignores accents and capital letters', () => {
    expect(englishProductName('BATERIA Life Pod Eco II')).toBe('Life Pod Eco II Battery');
    expect(englishProductName('bateria Life Pod Eco II')).toBe('Life Pod Eco II Battery');
    expect(englishProductName('Waka Pocket 6000 Puffs (SANDÍA)')).toBe('Waka Pocket 6000 Puffs (Watermelon)');
  });

  it('translates flavors and colors of the variant, keeping English ones as they are', () => {
    expect(englishProductName('Waka Pocket 6000 Puffs (Fresa Uva)')).toBe('Waka Pocket 6000 Puffs (Strawberry Grape)');
    expect(englishProductName('Smok Pen V2 Kit (Azul)')).toBe('Smok Pen V2 Kit (Blue)');
    expect(englishProductName('Smok Pen V2 Kit (7-Colores)')).toBe('Smok Pen V2 Kit (7 Colors)');
    expect(englishProductName('Waka Smash Air 10000 Puffs (Limonada Rosa)')).toBe('Waka Smash Air 10000 Puffs (Pink Lemonade)');
    expect(englishProductName('Waka Smash Air 10000 Puffs (Maracumango)')).toBe('Waka Smash Air 10000 Puffs (Mango Passion)');
    expect(englishProductName('Esencia Mr. Freeze Menthol 100ml (Tutti Fruity Chiclete)')).toBe(
      'Mr. Freeze Menthol E-liquid 100ml (Tutti Frutti Bubblegum)',
    );
    expect(englishProductName('Batería Maxbar Jupiter By Vapengin (Sin Boton)')).toBe('Maxbar Jupiter By Vapengin Battery (No Button)');
    expect(englishProductName('Mr. Kool The Lazy 60ml (Pie de Manzana)')).toBe('Mr. Kool The Lazy 60ml (Apple Pie)');
    expect(englishProductName('Life Pod Fit 30000 Puffs (Strawberry Kiwi)')).toBe('Life Pod Fit 30000 Puffs (Strawberry Kiwi)');
  });

  it('brands and proper names are never translated', () => {
    expect(englishProductName('Myon 1000 Puffs (Piña Colada)')).toBe('Myon 1000 Puffs (Piña Colada)');
    expect(englishProductName('Sal Migo 30ml 35mg (Mentinha Doce Mint)')).toBe('Migo Nic Salt 30ml 35mg (Mentinha Doce Mint)');
    expect(englishProductName('Sal Kings Crest 30ml 35mg (Don Juan Supra Reserve)')).toBe(
      'Kings Crest Nic Salt 30ml 35mg (Don Juan Supra Reserve)',
    );
    expect(englishProductName('Black Sheep Cyber Tank 55000 Puffs (Passion Fruit)')).toBe(
      'Black Sheep Cyber Tank 55000 Puffs (Passion Fruit)',
    );
    expect(englishProductName('Life Pod SK (Love 66)')).toBe('Life Pod SK (Love 66)');
  });

  it('pending words decided by Daniel: Platino, Habano and Cristal', () => {
    expect(englishProductName('Blunt Wrap Double Platino 2x (Wet Cherry)')).toBe('Blunt Wrap Double Platinum 2x (Wet Cherry)');
    expect(englishProductName('Habano (Bombaianinho)')).toBe('Habano (Bombaianinho)');
    // "Cristal" is part of the model name, not a color: it stays as it is.
    expect(englishProductName('Cartucho Waka Creator Cristal 15000 Puffs (Blueberry Frost)')).toBe(
      'Waka Creator Cristal Cartridge 15000 Puffs (Blueberry Frost)',
    );
  });

  it('English names and unknown words stay as they are', () => {
    expect(englishProductName('Smok Nord 50W Kit (7-Color Armor)')).toBe('Smok Nord 50W Kit (7-Color Armor)');
    expect(englishProductName('Waka Creator Pro Kit 15000 Puffs (Grape Ice)')).toBe('Waka Creator Pro Kit 15000 Puffs (Grape Ice)');
    expect(englishProductName('Cartucho Waka Creator Cristal 15000 Puffs')).toBe('Waka Creator Cristal Cartridge 15000 Puffs');
  });

  it('the Spanish page shows the name exactly as in the app', () => {
    expect(localizedProductName('Batería Life Pod Eco II', 'es')).toBe('Batería Life Pod Eco II');
    expect(localizedProductName('Batería Life Pod Eco II', 'en')).toBe('Life Pod Eco II Battery');
  });

  it('English to Spanish, for the search and the Spanish line of phase 4', () => {
    expect(spanishWords('Frost')).toBe('helado');
    expect(spanishWords('Honeydew')).toBe('melón verde');
    expect(spanishWords('Strawberry Kiwi')).toBe('fresa Kiwi');
    expect(spanishWords('Love 66')).toBe('Love 66');
  });

  describe('search dictionary', () => {
    it('finds the other language, with and without accents', () => {
      expect(searchAlternatives('fresa')).toEqual(jasmine.arrayContaining(['frutilla', 'strawberry']));
      expect(searchAlternatives('Strawberry')).toEqual(jasmine.arrayContaining(['fresa', 'frutilla']));
      expect(searchAlternatives('sandía')).toEqual(jasmine.arrayContaining(['sandia', 'watermelon']));
      expect(searchAlternatives('colgante')).toContain('lanyard');
      expect(searchAlternatives('lanyard')).toContain('colgante');
      expect(searchAlternatives('maracumango')).toContain('mango passion');
      expect(searchAlternatives('mango passion')).toContain('maracumango');
      expect(searchAlternatives('menta')).toEqual(jasmine.arrayContaining(['mint', 'menthol']));
    });

    it('keeps known phrases together', () => {
      expect(searchPhrases(['mango', 'passion', 'ice'])).toEqual([['mango', 'passion'], ['ice']]);
      expect(searchPhrases(['bolsitas', 'de', 'nicotina', 'blvk'])).toEqual([['bolsitas', 'de', 'nicotina'], ['blvk']]);
      expect(searchPhrases(['life', 'pod'])).toEqual([['life'], ['pod']]);
    });

    it('one-letter words are not search words ("y" would match every name)', () => {
      expect(searchAlternatives('y')).toEqual([]);
    });
  });

  it('every entry has both languages', () => {
    for (const entry of GLOSSARY) {
      expect(entry.es.length).toBeGreaterThan(0);
      expect(entry.en.length).toBeGreaterThan(0);
    }
  });
});

describe('Spanish line and color swatches (spec 09, 9.52 and 9.6)', () => {
  it('translates every word of an English variant, separated by "·"', () => {
    expect(spanishLine('Watermelon Ice')).toBe('Sandía · Helado');
    expect(spanishLine('Grape Bubblegum')).toBe('Uva · Chicle');
    expect(spanishLine('Pink Lemonade')).toBe('Limonada rosa');
  });

  it('nothing when a word is unknown, for proper names and for Spanish names', () => {
    expect(spanishLine('Love 66')).toBeNull();
    expect(spanishLine('Miami Mint')).toBeNull();
    expect(spanishLine('Fresa')).toBeNull();
    expect(spanishLine(null)).toBeNull();
  });

  it('a double flavor keeps its "/"', () => {
    expect(spanishLine('Sour Apple Ice/Grape Ice')).toBe('Ácido · Manzana · Helado / Uva · Helado');
    expect(spanishLine('Strawberry Kiwi Ice/Sakura Grape Ice')).toBe('Fresa · Kiwi · Helado / Flor de cerezo · Uva · Helado');
    expect(spanishLine('Sour Apple Ice/Love 66')).toBeNull();
  });

  it('words written the same in both languages count as known', () => {
    expect(spanishLine('Strawberry Kiwi')).toBe('Fresa · Kiwi');
    expect(spanishLine('Mango Ice')).toBe('Mango · Helado');
    expect(spanishLine('Triple Berry')).toBe(`Triple · ${spanishLine('Berry')}`);
    expect(spanishLine('Mango')).toBeNull();
    expect(spanishLine('Tropical Papaya')).toBeNull();
  });

  it('cool and fresh = fresco, icy = helado, mixed = surtido', () => {
    expect(spanishLine('Cool Mint')).toBe(`Fresco · ${spanishLine('Mint')}`);
    expect(spanishLine('Fresh Lemon')).toBe('Fresco · Limón');
    expect(spanishLine('Icy Grape')).toBe('Helado · Uva');
    expect(spanishLine('Mixed Berry')).toBe(`Surtido · ${spanishLine('Berry')}`);
  });

  it('a swatch only for a whole known color', () => {
    expect(colorSwatch('Negro')).toBe('#22252C');
    expect(colorSwatch('Light Blue')).toBe('#7EC8E3');
    expect(colorSwatch('Plomo')).toBe('#8A8F99');
    expect(colorSwatch('Black Carbon Fiber')).toBeNull();
    expect(colorSwatch('7-Color Armor')).toBeNull();
  });
});
