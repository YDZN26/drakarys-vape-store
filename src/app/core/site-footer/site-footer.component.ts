import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import {
  STORE_ADDRESS,
  STORE_CITY,
  STORE_FACEBOOK_URL,
  STORE_HOURS,
  STORE_INSTAGRAM_URL,
  STORE_MAPS_URL,
  STORE_STREET,
  englishTime,
  whatsappDisplay,
  whatsappUrl,
} from '../constants/store-info';
import { LanguageService, SupportedLang } from '../services/language.service';

const DAY_NAMES: Record<SupportedLang, string[]> = {
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

/** "Lunes a sábado de 10:30 a 21:00" / "Monday to Saturday, 10:30 a.m. to 9:00 p.m.", from store-info. */
export function storeHoursText(lang: SupportedLang, hours = STORE_HOURS): string {
  const names = DAY_NAMES[lang];
  const first = names[hours.days[0]];
  const last = names[hours.days[hours.days.length - 1]];
  const text = lang === 'en'
    ? `${first} to ${last}, ${englishTime(hours.opens)} to ${englishTime(hours.closes)}`
    : `${first} a ${last} de ${hours.opens} a ${hours.closes}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Footer shared by every page: store, address, hours, WhatsApp and the age notice. */
@Component({
  selector: 'app-site-footer',
  imports: [TranslatePipe],
  templateUrl: './site-footer.component.html',
  styleUrls: ['./site-footer.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SiteFooterComponent {
  private readonly lang = toSignal(inject(LanguageService).currentLang$, { initialValue: 'es' as SupportedLang });

  readonly hours = computed(() => storeHoursText(this.lang()));
  readonly street = STORE_STREET;
  readonly address = STORE_ADDRESS;
  readonly city = STORE_CITY;
  readonly mapsUrl = STORE_MAPS_URL;
  readonly instagramUrl = STORE_INSTAGRAM_URL;
  readonly facebookUrl = STORE_FACEBOOK_URL;
  readonly whatsappDisplay = whatsappDisplay();
  readonly whatsappUrl = whatsappUrl();

}
