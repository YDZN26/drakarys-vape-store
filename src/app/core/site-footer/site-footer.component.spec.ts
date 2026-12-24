import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { STORE_FACEBOOK_URL, STORE_INSTAGRAM_URL, STORE_MAPS_URL, whatsappDisplay } from '../constants/store-info';
import { LanguageService, SupportedLang } from '../services/language.service';
import { SiteFooterComponent, storeHoursText } from './site-footer.component';

describe('storeHoursText', () => {
  it('builds the hours text from store-info in both languages', () => {
    expect(storeHoursText('es')).toBe('Lunes a sábado de 10:30 a 21:00');
    expect(storeHoursText('en')).toBe('Monday to Saturday, 10:30 a.m. to 9:00 p.m.');
  });

  it('follows the store-info data (no hours written twice)', () => {
    expect(storeHoursText('es', { days: [2, 3, 4, 5], opens: '09:00', closes: '18:30', utcOffsetMinutes: -240 }))
      .toBe('Martes a viernes de 09:00 a 18:30');
  });
});

describe('SiteFooterComponent', () => {
  let lang$: BehaviorSubject<SupportedLang>;

  beforeEach(() => {
    lang$ = new BehaviorSubject<SupportedLang>('es');
    TestBed.configureTestingModule({
      imports: [SiteFooterComponent, TranslateModule.forRoot()],
      providers: [{ provide: LanguageService, useValue: { currentLang$: lang$.asObservable() } }],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', { footer: { writeWhatsApp: 'Escribir al WhatsApp {{number}}' } });
    translate.use('es');
  });

  it('shows the address with the Maps link, the hours and the WhatsApp number from store-info', () => {
    const fixture = TestBed.createComponent(SiteFooterComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.textContent).toContain('Shopping Center, Calle Junín #558, Ambiente 6');
    expect(el.textContent).toContain('Lunes a sábado de 10:30 a 21:00');
    expect(el.textContent).toContain(`Escribir al WhatsApp ${whatsappDisplay()}`);
    const hrefs = Array.from(el.querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(hrefs).toContain(STORE_MAPS_URL);
    expect(hrefs.some(h => h?.startsWith('https://wa.me/'))).toBeTrue();
  });

  it('keeps Instagram and Facebook in one discreet line with the current links', () => {
    const fixture = TestBed.createComponent(SiteFooterComponent);
    fixture.detectChanges();
    const social = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.dk-footer__social a'));
    expect(social.map(a => a.getAttribute('href'))).toEqual([STORE_INSTAGRAM_URL, STORE_FACEBOOK_URL]);
  });

  it('shows the hours in English when the page is in English', () => {
    const fixture = TestBed.createComponent(SiteFooterComponent);
    lang$.next('en');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Monday to Saturday, 10:30 a.m. to 9:00 p.m.');
  });
});
