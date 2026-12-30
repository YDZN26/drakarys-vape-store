// The category texts in both languages, as Daniel approved them (spec 09, 9.84).
type Texts = Record<string, any>;

async function load(lang: 'es' | 'en'): Promise<Texts> {
  const response = await fetch(`/assets/i18n/${lang}.json`);
  return response.json();
}

describe('category texts (spec 09, 9.84)', () => {
  let es: Texts;
  let en: Texts;

  beforeAll(async () => {
    [es, en] = await Promise.all([load('es'), load('en')]);
  });

  it('a description for each of the seven categories, in Spanish and English', () => {
    expect(es['catalog'].description).toEqual({
      2: 'Listos para usar. Cuando se acaban, los cambias por otro.',
      23: 'Guardas la batería y cambias solo el cartucho.',
      5: 'Para equipos de más potencia.',
      24: 'Para pods y equipos de baja potencia.',
      4: 'Pods, resistencias y algodón para tu equipo.',
      1: 'Los llenas tú con esencia y los vuelves a usar. La esencia se compra aparte.',
      3: 'Blunts, papelillos y más.',
    });
    expect(en['catalog'].description).toEqual({
      2: 'Ready to use. When they run out, you replace them.',
      23: 'Keep the battery and change only the cartridge.',
      5: 'For higher-power devices.',
      24: 'For pods and low-power devices.',
      4: 'Pods, coils and cotton for your device.',
      1: 'You fill them with e-liquid and use them again. E-liquid is sold separately.',
      3: 'Blunts, rolling papers and more.',
    });
  });

  it('the home cards say the same, shorter; Recargables says the e-liquid goes apart; no "hojitas"', () => {
    const help = (t: Texts) => t['home'].categories.help;
    expect(Object.keys(help(es)).sort()).toEqual(['cartridges', 'disposables', 'freebase', 'parts', 'refillables', 'salts', 'tobacco']);
    expect(Object.keys(help(en)).sort()).toEqual(Object.keys(help(es)).sort());
    expect(help(es).refillables).toContain('La esencia va aparte');
    expect(help(en).refillables).toContain('E-liquid sold separately');
    expect(help(es).tobacco).toBe('Blunts, papelillos y más');
    expect(help(en).tobacco).toBe('Blunts, rolling papers and more');
    expect(JSON.stringify(help(es))).not.toMatch(/hojitas/i);
    // Each card text is the beginning of the description, or the same idea in fewer words.
    expect(es['catalog'].description[2]).toContain(help(es).disposables);
    expect(es['catalog'].description[4]).toContain(help(es).parts);
    expect(es['catalog'].description[5]).toContain(help(es).freebase);
    expect(es['catalog'].description[24]).toContain(help(es).salts);
    expect(es['catalog'].description[3]).toContain(help(es).tobacco);
  });

  it('disposables are not confused with refillables', () => {
    expect(es['catalog'].related).toEqual({
      disposableNotice: 'Algunos tienen entrada de carga: es solo para la batería. No se les puede poner más esencia.',
      toRefillables: { question: '¿Buscas uno que se llene?', link: 'Ver Recargables' },
      toDisposables: { question: '¿Prefieres uno listo para usar?', link: 'Ver Desechables' },
    });
    expect(en['catalog'].related.disposableNotice).toBe("Some have a charging port: it only charges the battery. You can't refill them with e-liquid.");
    expect(es['product'].refillable).toEqual({
      title: '¿Se puede recargar?',
      text: 'El líquido no: cuando se acaba, lo cambias por otro. Si trae entrada de carga, es solo para la batería.',
    });
    expect(en['product'].refillable).toEqual({
      title: 'Can it be refilled?',
      text: 'Not the e-liquid: when it runs out, you replace it. If it has a charging port, it only charges the battery.',
    });
  });

  it('/finder: "Desechable" says no e-liquid goes in; "Recargable: lo lleno yo" says it is sold apart', () => {
    expect(es['finder'].use.disposable.help).toContain('No se le pone esencia.');
    expect(en['finder'].use.disposable.help).toContain("You can't add e-liquid to it.");
    expect(es['finder'].use.refill.name).toBe('Recargable: lo lleno yo');
    expect(en['finder'].use.refill.name).toBe('Refillable: I fill it myself');
    expect(es['finder'].use.refill.help).toContain('La esencia se compra aparte.');
    expect(en['finder'].use.refill.help).toContain('E-liquid is sold separately.');
  });
});
