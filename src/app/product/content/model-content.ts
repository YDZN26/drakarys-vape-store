// Content of the product page that the database does not have (spec 09, 9.4 and 9.54).
// Only what Daniel confirmed on 24 Dec 2026, in Spanish and English. A section without
// confirmed text does not appear, and nothing here may be made up. Never show ml.
// Keys are the exact model names of the app (the name without the variant).

export interface Text {
  es: string;
  en: string;
}

export interface ModelContent {
  /** "Qué incluye". */
  includes?: Text;
  /** "Con qué batería funciona" (cartridges) / "Con qué cartuchos funciona" (batteries). */
  worksWith?: Text;
  /** "Cómo funciona". */
  howItWorks?: Text;
  /** "Líquido" (refillable cartridge). */
  liquid?: Text;
  /** Nicotine, as shown: "5%". */
  nicotine?: string;
  /** Battery facts. */
  charging?: 'USB-C';
  ledIndicator?: boolean;
  capacity?: string;
}

const SEALED_CARTRIDGE: Text = {
  es: 'Se activa al inhalar, sin botones. Viene sellado: cuando se acaba, lo cambias por otro.',
  en: 'It turns on when you inhale, no buttons. It comes sealed: when it runs out, you replace it with a new one.',
};

export const MODEL_CONTENT: Readonly<Record<string, ModelContent>> = {
  'Cartucho Life Pod Eco Pro 8000 Puffs': {
    worksWith: {
      es: 'Con la batería Eco I. También con la batería Eco II, usando la gomita adaptadora que viene con ella.',
      en: 'With the Eco I battery. Also with the Eco II battery, using the adapter ring that comes with it.',
    },
    nicotine: '5%',
    howItWorks: SEALED_CARTRIDGE,
  },
  'Cartucho Life Pod Eco II 10000 Puffs': {
    worksWith: {
      es: 'Con la batería Eco II. También con la batería Eco III, usando el adaptador.',
      en: 'With the Eco II battery. Also with the Eco III battery, using the adapter.',
    },
    nicotine: '5%',
    howItWorks: SEALED_CARTRIDGE,
  },
  'Cartucho Life Pod Eco III 20000 Puffs': {
    worksWith: { es: 'Con la batería Eco III.', en: 'With the Eco III battery.' },
    nicotine: '5%',
    howItWorks: SEALED_CARTRIDGE,
  },
  'Cartucho Life Pod Eco III Recargable': {
    liquid: { es: 'Se llena con sales de nicotina.', en: 'You fill it with nicotine salts.' },
  },
  'Kit Life Pod Eco III': {
    includes: { es: 'Batería y un cartucho de 20.000 puffs.', en: 'A battery and a 20,000-puff cartridge.' },
    worksWith: {
      es: 'No trae adaptador: usa solo cartuchos Eco III.',
      en: 'No adapter included: it only takes Eco III cartridges.',
    },
    charging: 'USB-C',
  },
  'Batería Life Pod Eco I': {
    worksWith: { es: 'Con los cartuchos Eco Pro de 8.000 puffs.', en: 'With Eco Pro 8,000-puff cartridges.' },
    charging: 'USB-C',
    ledIndicator: true,
  },
  'Batería Life Pod Eco II': {
    includes: {
      es: 'Trae la gomita adaptadora para usar cartuchos Eco Pro de 8.000 puffs.',
      en: 'Comes with the adapter ring to use Eco Pro 8,000-puff cartridges.',
    },
    worksWith: {
      es: 'Con los cartuchos Eco II. También con los cartuchos Eco Pro, usando la gomita adaptadora que trae.',
      en: 'With Eco II cartridges. Also with Eco Pro cartridges, using the adapter ring it comes with.',
    },
    charging: 'USB-C',
    ledIndicator: true,
    capacity: '650 mAh',
  },
  'Batería Life Pod Eco III + Adaptador Eco II': {
    includes: { es: 'Incluye el adaptador.', en: 'Includes the adapter.' },
    worksWith: {
      es: 'Con los cartuchos Eco III. También con los cartuchos Eco II, usando el adaptador que trae.',
      en: 'With Eco III cartridges. Also with Eco II cartridges, using the adapter it comes with.',
    },
    charging: 'USB-C',
  },
  'Batería Waka Creator': {
    worksWith: {
      es: 'Con todos los cartuchos Waka Creator: 15.000, 15.000 de 5%, 20.000 y Cristal.',
      en: 'With all Waka Creator cartridges: 15,000, 15,000 5%, 20,000 and Cristal.',
    },
  },
  'Batería Relx Essential': {
    worksWith: { es: 'Con los cartuchos Relx Pod.', en: 'With Relx Pod cartridges.' },
  },
  'Maxbar Jupiter By Vapengin 20000 Puffs': {
    includes: {
      es: 'Viene completo, con una batería y dos cartuchos de 10.000 puffs.',
      en: 'Complete set: one battery and two 10,000-puff cartridges.',
    },
  },
  'Cartucho Waka Creator 15000 Puffs': { nicotine: '3%' },
  'Cartucho Waka Creator 15000 Puffs 5%': { nicotine: '5%' },
  // From the database (descripción), approved to show.
  'UMO 7000 Puffs': { nicotine: '2%' },
  'Waka Pro 30000 Puffs': { nicotine: '7%' },
};

/** For every product (approved 24 Dec 2026). */
export const WARRANTY: Text = {
  es: 'Cubre desperfectos de fábrica. No cubre mal uso.',
  en: 'Covers factory defects. It does not cover misuse.',
};

/** Every disposable (category "Desechable") says it cannot be refilled (9.84, texts in i18n). */
export const DISPOSABLE_CATEGORY_ID = 2;

/** For every refillable vape (category "Recargable"). */
export const REFILLABLE_CATEGORY_ID = 1;
export const NEEDS_E_LIQUID: Text = {
  es: 'Para usarlo necesitas esencia. No viene con líquido.',
  en: 'You need e-liquid to use it. It does not come with liquid.',
};

export function contentOf(modelName: string): ModelContent {
  return MODEL_CONTENT[modelName.replace(/\s+/g, ' ').trim()] ?? {};
}
