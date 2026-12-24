import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { STORE_HOURS, StoreHours } from '../constants/store-info';
import { LanguageService } from '../services/language.service';
import { CatalogTextService } from '../catalog-data/catalog-text.service';
import { StoreHoursService } from './store-hours.service';

const DAYS: Record<'es' | 'en', string[]> = {
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

function englishTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}

/** "de lunes a sábado, de 10:30 a 21:00" / "Monday to Saturday, 10:30 a.m. to 9:00 p.m.", from store-info. */
export function hoursText(lang: 'es' | 'en', hours: StoreHours = STORE_HOURS): string {
  const days = [...hours.days].sort((a, b) => a - b);
  const names = days.map(d => DAYS[lang][d]);
  const consecutive = days.length > 2 && days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  const and = lang === 'en' ? ' and ' : ' y ';
  const dayText = consecutive
    ? lang === 'en'
      ? `${names[0]} to ${names[names.length - 1]}`
      : `de ${names[0]} a ${names[names.length - 1]}`
    : names.length > 1
      ? names.slice(0, -1).join(', ') + and + names[names.length - 1]
      : names[0];
  return lang === 'en'
    ? `${dayText}, ${englishTime(hours.opens)} to ${englishTime(hours.closes)}`
    : `${dayText}, de ${hours.opens} a ${hours.closes}`;
}

/** "La tienda está cerrada ahora. Puedes enviar tu pedido igual." (spec 09, 9.61; CarritoCerradoMovil). */
@Component({
  selector: 'app-store-closed-notice',
  template: `
    @if (!hours.open()) {
      <section class="store-closed" role="status">
        <strong>{{ title() }}</strong>
        <span>{{ body() }}</span>
      </section>
    }
  `,
  styles: `
    .store-closed {
      margin: 0;
      padding: 16px 18px;
      border-radius: 10px;
      background: #1b2447;
      color: #ffffff;
      font-family: var(--dk-font);
      line-height: 1.4;

      strong {
        display: block;
        font-weight: 700;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreClosedNoticeComponent {
  readonly hours = inject(StoreHoursService);
  private readonly language = inject(LanguageService);
  private readonly text = inject(CatalogTextService);

  private readonly lang = computed(() => {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  });
  readonly title = computed(() => (this.lang(), this.text.translateKey('storeClosed.title')));
  readonly body = computed(() => this.text.translateKey('storeClosed.body', { hours: hoursText(this.lang()) }));
}
