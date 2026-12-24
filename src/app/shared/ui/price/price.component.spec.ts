import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { LanguageService, SupportedLang } from '../../../core/services/language.service';
import { formatBs } from './format-bs';
import { PriceComponent } from './price.component';

describe('formatBs', () => {
  it('groups thousands with a dot in Spanish and a comma in English', () => {
    expect(formatBs(1325, 'es')).toBe('Bs.\u00a01.325');
    expect(formatBs(1325, 'en')).toBe('Bs.\u00a01,325');
    expect(formatBs(1234567, 'es')).toBe('Bs.\u00a01.234.567');
  });

  it('shows cents only when they exist', () => {
    expect(formatBs(185, 'es')).toBe('Bs.\u00a0185');
    expect(formatBs(92.5, 'es')).toBe('Bs.\u00a092,50');
    expect(formatBs(92.5, 'en')).toBe('Bs.\u00a092.50');
    expect(formatBs(167.05, 'en')).toBe('Bs.\u00a0167.05');
    expect(formatBs(184.999, 'es')).toBe('Bs.\u00a0185');
  });

  it('defaults to Spanish', () => {
    expect(formatBs(1325)).toBe('Bs.\u00a01.325');
  });
});

describe('PriceComponent', () => {
  let lang$: BehaviorSubject<SupportedLang>;

  beforeEach(() => {
    lang$ = new BehaviorSubject<SupportedLang>('es');
    TestBed.configureTestingModule({
      imports: [PriceComponent, TranslateModule.forRoot()],
      providers: [{ provide: LanguageService, useValue: { currentLang$: lang$.asObservable() } }],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', { price: { from: 'Desde', before: 'Antes:' } });
    translate.use('es');
  });

  const render = (inputs: Record<string, unknown>) => {
    const fixture = TestBed.createComponent(PriceComponent);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture;
  };

  it('renders the amount and follows the language', () => {
    const fixture = render({ amount: 1325 });
    expect(fixture.nativeElement.textContent.trim()).toBe('Bs.\u00a01.325');
    lang$.next('en');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('Bs.\u00a01,325');
  });

  it('adds "Desde" and a struck previous price only when it is higher', () => {
    const fixture = render({ amount: 335, from: true, was: 370 });
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.price__from')?.textContent).toBe('Desde');
    expect(el.querySelector('s')?.textContent).toContain('Bs.\u00a0370');

    fixture.componentRef.setInput('was', 300);
    fixture.detectChanges();
    expect(el.querySelector('s')).toBeNull();
  });
});
