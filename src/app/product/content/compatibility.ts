// Which battery works with which cartridge (confirmed by Daniel on 24 Dec 2026).
// Working together does NOT mean there is a kit: the price always comes from the
// pricing service (spec 09, 9.53).

import { Text } from './model-content';

/** Something the customer has to use for that battery: told before adding it. */
export type Fitting = 'ring' | 'adapter';

export interface BatteryOption {
  /** Exact model name of the battery in the app. */
  battery: string;
  fitting: Fitting | null;
}

export interface CartridgeCompatibility {
  /** In the order to name them; the one offered is the cheapest total among the available ones. */
  batteries: BatteryOption[];
  /** A sealed kit with the same flavors (Eco III), offered too when that flavor is available. */
  sealedKit?: string;
}

export const CARTRIDGE_COMPATIBILITY: Readonly<Record<string, CartridgeCompatibility>> = {
  'Cartucho Life Pod Eco Pro 8000 Puffs': {
    batteries: [
      { battery: 'Batería Life Pod Eco I', fitting: null },
      { battery: 'Batería Life Pod Eco II', fitting: 'ring' },
    ],
  },
  'Cartucho Life Pod Eco II 10000 Puffs': {
    batteries: [
      { battery: 'Batería Life Pod Eco II', fitting: null },
      { battery: 'Batería Life Pod Eco III + Adaptador Eco II', fitting: 'adapter' },
    ],
  },
  'Cartucho Life Pod Eco III 20000 Puffs': {
    batteries: [{ battery: 'Batería Life Pod Eco III + Adaptador Eco II', fitting: null }],
    sealedKit: 'Kit Life Pod Eco III',
  },
  'Cartucho Waka Creator 15000 Puffs': { batteries: [{ battery: 'Batería Waka Creator', fitting: null }] },
  'Cartucho Waka Creator 15000 Puffs 5%': { batteries: [{ battery: 'Batería Waka Creator', fitting: null }] },
  'Cartucho Waka Creator 20000 Puffs': { batteries: [{ battery: 'Batería Waka Creator', fitting: null }] },
  'Cartucho Waka Creator Cristal 15000 Puffs': { batteries: [{ battery: 'Batería Waka Creator', fitting: null }] },
  'Cartucho Relx Pod': { batteries: [{ battery: 'Batería Relx Essential', fitting: null }] },
};

/**
 * Products that already bring battery and cartridge (confirmed by Daniel on 24 Dec 2026).
 * /finder shows them under "Cambiar solo el cartucho" with their own price (spec 09, 9.68).
 */
export const COMPLETE_KITS: readonly string[] = [
  'Kit Life Pod Eco III',
  'Waka Creator Pro Kit 15000 Puffs',
  'Maxbar Jupiter By Vapengin 20000 Puffs',
];

/** Battery page: the cartridges to choose ("Elige tu cartucho"), main one first. */
export const BATTERY_CARTRIDGES: Readonly<Record<string, string[]>> = Object.entries(CARTRIDGE_COMPATIBILITY).reduce(
  (acc, [cartridge, compatibility]) => {
    for (const option of compatibility.batteries) {
      // Without a fitting first: those are the cartridges made for that battery.
      const list = (acc[option.battery] ??= []);
      if (option.fitting) list.push(cartridge);
      else list.unshift(cartridge);
    }
    return acc;
  },
  {} as Record<string, string[]>,
);

/** What the customer is told before adding a battery that needs a fitting (spec 09, 9.53). */
export const FITTING_NOTICE: Readonly<Record<Fitting, Text>> = {
  ring: {
    es: 'Para usarlo con esta batería, coloca la gomita adaptadora que viene con ella.',
    en: 'To use it with this battery, fit the adapter ring that comes with it.',
  },
  adapter: {
    es: 'Para usarlo con esta batería, usa el adaptador que viene con ella.',
    en: 'To use it with this battery, use the adapter that comes with it.',
  },
};

export function compatibilityOf(modelName: string): CartridgeCompatibility | null {
  return CARTRIDGE_COMPATIBILITY[modelName.replace(/\s+/g, ' ').trim()] ?? null;
}
