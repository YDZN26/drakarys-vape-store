// Display names by categoria_id. Spanish in plural (spec 09, 9.17); English unchanged.
export const CATEGORY_TRANSLATIONS: Record<number, { es: string; en: string }> = {
  1: { es: 'Recargables', en: 'Devices' },
  2: { es: 'Desechables', en: 'Disposables' },
  3: { es: 'Tabaquería', en: 'Smoke Shop' },
  4: { es: 'Repuestos', en: 'Parts' },
  // Category 5 was "Esencia" until 30 Dec 2026, when Sales (24) was split off. "Base libre"
  // in the database, in plural on the page as the others.
  5: { es: 'Bases libres', en: 'Freebase E-Liquids' },
  24: { es: 'Sales', en: 'Nic Salts' },
  23: { es: 'Cartuchos y baterías', en: 'Pods & Batteries' },
};
