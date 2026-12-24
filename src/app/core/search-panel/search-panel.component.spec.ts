import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { ProductService } from '../../catalog/services/product.service';
import { LanguageService, SupportedLang } from '../services/language.service';
import { Product } from '../models/product.model';
import { SearchPanelComponent, cleanForWhatsApp } from './search-panel.component';
import { SearchPanelService } from './search-panel.service';

function product(id: number, name: string, price = 185): Product {
  return {
    id, name, price,
    categoryId: 23, description: null, stock: 5, isActive: true,
    imageUrl: null, images: [], flavor: null, nicotineMg: null, productType: null, featured: false,
  };
}

describe('SearchPanelComponent', () => {
  let fixture: ComponentFixture<SearchPanelComponent>;
  let panel: SearchPanelService;
  const lang = signal<SupportedLang>('es');
  let search: jasmine.Spy<(term: string, limit: number) => Observable<Product[]>>;
  let desktop: boolean;

  const el = (): HTMLElement => fixture.nativeElement;
  const typeText = (text: string) => {
    const input = el().querySelector('input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
  };
  const render = () => fixture.detectChanges();

  beforeEach(() => {
    desktop = true;
    spyOn(window, 'matchMedia').and.callFake(
      (q: string) => ({ matches: q.includes('1024') && desktop }) as MediaQueryList,
    );
    spyOn(window.history, 'pushState').and.stub();
    spyOn(window.history, 'back').and.stub();

    lang.set('es');
    search = jasmine.createSpy('searchSuggestions').and.returnValue(of([]));
    TestBed.configureTestingModule({
      imports: [SearchPanelComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: ProductService, useValue: { searchSuggestions: search } },
        { provide: LanguageService, useValue: { currentLang$: new BehaviorSubject<SupportedLang>('es'), lang } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      search: {
        chips: ['Uva', 'Menta', 'Life Pod', 'Smok'],
        seeResults: 'Ver resultados',
        notFoundTitle: 'Producto no encontrado',
        errorTitle: 'No pudimos buscar',
        retry: 'Reintentar',
        tryWith: 'Prueba con',
      },
    });
    translate.use('es');

    panel = TestBed.inject(SearchPanelService);
    fixture = TestBed.createComponent(SearchPanelComponent);
    render();
  });

  it('renders nothing while closed', () => {
    expect(el().querySelector('.search-panel')).toBeNull();
  });

  it('opens empty, with the four "Prueba con" chips', fakeAsync(() => {
    panel.open();
    render();
    tick();
    const chips = Array.from(el().querySelectorAll('.search-idle .dk-chip')).map(c => c.textContent?.trim());
    expect(chips).toEqual(['Uva', 'Menta', 'Life Pod', 'Smok']);
  }));

  it('with EN chosen, suggestions show the English name, and EN / ES switches it without searching again', () => {
    search.and.returnValue(of([product(36, 'Batería Life Pod Eco II')]));
    lang.set('en');
    panel.open();
    render();
    (el().querySelector('.search-idle .dk-chip') as HTMLButtonElement).click();
    render();
    const name = () => el().querySelector('.search-item__name')?.textContent?.trim();
    expect(name()).toBe('Life Pod Eco II Battery');
    lang.set('es');
    render();
    expect(name()).toBe('Batería Life Pod Eco II');
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('a chip searches right away', () => {
    search.and.returnValue(of([product(1, 'Gippro 600 Puffs (Grape)', 45)]));
    panel.open();
    render();
    (el().querySelector('.search-idle .dk-chip') as HTMLButtonElement).click();
    render();
    expect(search).toHaveBeenCalledWith('Uva', 5);
    expect(el().querySelectorAll('.search-item').length).toBe(1);
  });

  it('asks for 5 suggestions on a computer and 4 on a phone', fakeAsync(() => {
    panel.open();
    render();
    typeText('uva');
    tick(250);
    expect(search).toHaveBeenCalledWith('uva', 5);

    desktop = false;
    typeText('menta');
    tick(250);
    expect(search).toHaveBeenCalledWith('menta', 4);
  }));

  it('a slow answer for an older text never replaces the current one', fakeAsync(() => {
    const slow = new Subject<Product[]>();
    const fast = new Subject<Product[]>();
    search.and.callFake((term: string) => (term === 'uva' ? slow : fast));
    panel.open();
    render();

    typeText('uva');
    tick(250);
    typeText('menta');
    tick(250);
    fast.next([product(2, 'Cartucho Life Pod Eco II 10000 Puffs (Miami Mint)')]);
    slow.next([product(1, 'Gippro 600 Puffs (Grape)')]); // arrives late
    render();

    const names = Array.from(el().querySelectorAll('.search-item__name')).map(n => n.textContent);
    expect(names).toEqual(['Cartucho Life Pod Eco II 10000 Puffs (Miami Mint)']);
  }));

  it('links to /catalog?search= for all results', fakeAsync(() => {
    search.and.returnValue(of([product(1, 'Gippro 600 Puffs (Grape)')]));
    const navigate = spyOn(panel, 'navigateTo').and.resolveTo(true);
    panel.open();
    render();
    typeText('uva ice');
    tick(250);
    render();

    const link = el().querySelector('.search-all') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/catalog?search=uva%20ice');
    link.dispatchEvent(new MouseEvent('click', { button: 0, cancelable: true }));
    expect(navigate).toHaveBeenCalledWith('/catalog?search=uva%20ice');
  }));

  it('without results shows "Producto no encontrado" and asks on WhatsApp in Spanish', fakeAsync(() => {
    const open = spyOn(window, 'open');
    panel.open();
    render();
    typeText('iqos *raro*');
    tick(250);
    render();

    expect(el().querySelector('.search-none h2')?.textContent).toContain('Producto no encontrado');
    (el().querySelector('.search-none button') as HTMLButtonElement).click();
    const url = open.calls.mostRecent().args[0] as string;
    expect(decodeURIComponent(url.split('?text=')[1])).toBe('Hola Drakarys, ¿tienen iqos raro?');
  }));

  it('a connection error shows "Reintentar", not "Producto no encontrado"', fakeAsync(() => {
    search.and.returnValue(throwError(() => new Error('Failed to fetch')));
    panel.open();
    render();
    typeText('uva');
    tick(250);
    render();

    expect(el().querySelector('.search-none h2')?.textContent).toContain('No pudimos buscar');
    expect(el().textContent).not.toContain('Producto no encontrado');

    search.and.returnValue(of([product(1, 'Gippro 600 Puffs (Grape)')]));
    (el().querySelector('.search-none button') as HTMLButtonElement).click();
    render();
    expect(el().querySelectorAll('.search-item').length).toBe(1);
  }));

  it('closes with Escape, with X and with a tap outside', () => {
    for (const close of [
      () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
      () => (el().querySelector('.search-close') as HTMLButtonElement).click(),
      () => (el().querySelector('.search-backdrop') as HTMLElement).click(),
    ]) {
      panel.open();
      render();
      expect(panel.isOpen()).toBeTrue();
      close();
      render();
      expect(panel.isOpen()).toBeFalse();
      expect(el().querySelector('.search-panel')).toBeNull();
    }
  });

  it('cleanForWhatsApp removes formatting characters and line breaks', () => {
    expect(cleanForWhatsApp(' *uva*\n_ice_ ~x~ `y` ')).toBe('uva ice x y');
  });
});
