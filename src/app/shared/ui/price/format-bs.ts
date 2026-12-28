export type PriceLang = 'es' | 'en';

/**
 * "Bs. 1.325" / "Bs. 92,50" in Spanish and "Bs. 1,325" / "Bs. 92.50" in English.
 * Cents are shown only when the amount has them. "Bs." and the number are joined by a
 * no-break space, so they never split across two lines.
 */
export function formatBs(amount: number, lang: PriceLang = 'es'): string {
  const thousands = lang === 'en' ? ',' : '.';
  const decimal = lang === 'en' ? '.' : ',';

  const cents = Math.round(Math.abs(amount) * 100);
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;

  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  const sign = amount < 0 && cents > 0 ? '−' : '';
  const decimals = fraction ? `${decimal}${String(fraction).padStart(2, '0')}` : '';

  return `Bs.\u00a0${sign}${grouped}${decimals}`;
}
