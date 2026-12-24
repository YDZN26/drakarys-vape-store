import { splitName } from '../../core/catalog-data/model-grouping';
import { CATALOG_2026_12_24 } from '../../core/catalog-data/testing/catalog-2026-12-24.fixture';
import { BATTERY_CARTRIDGES, CARTRIDGE_COMPATIBILITY, compatibilityOf } from './compatibility';
import { MODEL_CONTENT, contentOf } from './model-content';

const MODEL_NAMES = new Set(CATALOG_2026_12_24.map(([, , , , name]) => splitName(name).model));

describe('product content and compatibility (spec 09, 9.54)', () => {
  it('every model in the content file exists with that exact name in the app', () => {
    for (const name of Object.keys(MODEL_CONTENT)) expect(MODEL_NAMES.has(name)).withContext(name).toBeTrue();
  });

  it('every cartridge, battery and sealed kit of the compatibility exists in the app', () => {
    for (const [cartridge, c] of Object.entries(CARTRIDGE_COMPATIBILITY)) {
      expect(MODEL_NAMES.has(cartridge)).withContext(cartridge).toBeTrue();
      c.batteries.forEach(b => expect(MODEL_NAMES.has(b.battery)).withContext(b.battery).toBeTrue());
      if (c.sealedKit) expect(MODEL_NAMES.has(c.sealedKit)).withContext(c.sealedKit).toBeTrue();
    }
  });

  it('never shows ml, and every text has both languages', () => {
    for (const content of Object.values(MODEL_CONTENT)) {
      for (const text of [content.includes, content.worksWith, content.howItWorks, content.liquid]) {
        if (!text) continue;
        expect(text.es).not.toMatch(/\d\s*ml/i);
        expect(text.en).not.toMatch(/\d\s*ml/i);
        expect(text.es.length).toBeGreaterThan(0);
        expect(text.en.length).toBeGreaterThan(0);
      }
    }
  });

  it('the Eco Pro cartridge works with Eco I, and with Eco II using the adapter ring', () => {
    expect(compatibilityOf('Cartucho Life Pod Eco Pro 8000 Puffs')!.batteries).toEqual([
      { battery: 'Batería Life Pod Eco I', fitting: null },
      { battery: 'Batería Life Pod Eco II', fitting: 'ring' },
    ]);
    expect(contentOf('Batería Life Pod Eco II').includes!.es).toContain('gomita adaptadora');
    expect(compatibilityOf('Cartucho Life Pod Eco III 20000 Puffs')!.sealedKit).toBe('Kit Life Pod Eco III');
  });

  it('battery pages link first to the cartridges made for them', () => {
    expect(BATTERY_CARTRIDGES['Batería Life Pod Eco II']).toEqual([
      'Cartucho Life Pod Eco II 10000 Puffs', 'Cartucho Life Pod Eco Pro 8000 Puffs',
    ]);
    expect(BATTERY_CARTRIDGES['Batería Life Pod Eco I']).toEqual(['Cartucho Life Pod Eco Pro 8000 Puffs']);
  });

  it('a model without confirmed content has none', () => {
    expect(contentOf('Life Pod SK')).toEqual({});
    expect(contentOf('Cartucho Life Pod Eco III Recargable').howItWorks).toBeUndefined();
  });
});
