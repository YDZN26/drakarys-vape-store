import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService, SupportedLang } from '../services/language.service';
import { ProductNamePipe } from './product-name.pipe';

describe('ProductNamePipe', () => {
  const lang = signal<SupportedLang>('es');
  let pipe: ProductNamePipe;

  beforeEach(() => {
    lang.set('es');
    TestBed.configureTestingModule({
      providers: [ProductNamePipe, { provide: LanguageService, useValue: { lang } }],
    });
    pipe = TestBed.inject(ProductNamePipe);
  });

  it('Spanish shows the name exactly as in the app', () => {
    expect(pipe.transform('Batería Life Pod Eco II (Fresa)')).toBe('Batería Life Pod Eco II (Fresa)');
  });

  it('English uses the glossary and follows EN / ES at once', () => {
    lang.set('en');
    expect(pipe.transform('Batería Life Pod Eco II (Fresa)')).toBe('Life Pod Eco II Battery (Strawberry)');
    lang.set('es');
    expect(pipe.transform('Batería Life Pod Eco II (Fresa)')).toBe('Batería Life Pod Eco II (Fresa)');
  });

  it('an empty name stays empty', () => {
    lang.set('en');
    expect(pipe.transform(null)).toBe('');
  });
});
