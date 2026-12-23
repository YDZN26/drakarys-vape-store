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
    expect(service.getCategoryDisplayName(5, 'Esencia')).toBe('Esencias');
    service.setLanguage('en');
    expect(service.getCategoryDisplayName(2, 'Desechable')).toBe('Disposables');
    expect(service.getCategoryDisplayName(99, 'Nueva')).toBe('Nueva');
  });
});
