import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { LanguageService } from './language.service';

const KEY = 'drakarys_lang';

describe('LanguageService', () => {
  let saved: string | null;

  const create = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    return TestBed.inject(LanguageService);
  };

  beforeEach(() => {
    saved = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
  });

  afterEach(() => {
    if (saved === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, saved);
    document.documentElement.lang = 'es';
  });

  it('textVersion changes when the texts of a language arrive (they load after the click)', async () => {
    const service = create();
    const translate = TestBed.inject(TranslateService);
    const before = service.textVersion();
    translate.setTranslation('en', { catalog: { soldOut: 'Sold out for now' } });
    service.setLanguage('en');
    await Promise.resolve();
    expect(service.textVersion()).toBeGreaterThan(before);
    expect(translate.instant('catalog.soldOut')).toBe('Sold out for now');
  });

  it('remembers the chosen language in this browser', () => {
    create().setLanguage('en');
    expect(localStorage.getItem(KEY)).toBe('en');
  });

  it('uses the remembered language when the visitor comes back', async () => {
    localStorage.setItem(KEY, 'en');
    const service = create();
    service.init();
    expect(await firstValueFrom(service.currentLang$)).toBe('en');
    expect(TestBed.inject(TranslateService).currentLang).toBe('en');
  });

  it('sets the page language for screen readers and search engines', () => {
    const service = create();
    service.setLanguage('en');
    expect(document.documentElement.lang).toBe('en');
    service.setLanguage('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('shows category names in plural Spanish and keeps the English names', () => {
    const service = create();
    service.setLanguage('es');
    expect(service.getCategoryDisplayName(2, 'Desechable')).toBe('Desechables');
    expect(service.getCategoryDisplayName(5, 'Base libre')).toBe('Bases libres');
    expect(service.getCategoryDisplayName(24, 'Sales')).toBe('Sales');
    service.setLanguage('en');
    expect(service.getCategoryDisplayName(2, 'Desechable')).toBe('Disposables');
    expect(service.getCategoryDisplayName(5, 'Base libre')).toBe('Freebase E-Liquids');
    expect(service.getCategoryDisplayName(24, 'Sales')).toBe('Nic Salts');
    expect(service.getCategoryDisplayName(99, 'Nueva')).toBe('Nueva');
  });
});
