// Promotion end dates as the customer reads them: Bolivia time (UTC−4), spec 09, 4.5.

const MONTHS: Record<'es' | 'en', string[]> = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** "31 de diciembre" / "December 31"; with the hour when it does not end at 23:59 Bolivia time. */
export function boliviaDate(end: Date, lang: 'es' | 'en'): string {
  const bolivia = new Date(end.getTime() - 4 * 60 * 60 * 1000);
  const day = bolivia.getUTCDate();
  const month = MONTHS[lang][bolivia.getUTCMonth()];
  const hours = bolivia.getUTCHours();
  const minutes = bolivia.getUTCMinutes();
  const endOfDay = hours === 23 && minutes === 59;
  const time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const date = lang === 'es' ? `${day} de ${month}` : `${month} ${day}`;
  return endOfDay ? date : lang === 'es' ? `${date}, ${time}` : `${date}, ${time}`;
}
