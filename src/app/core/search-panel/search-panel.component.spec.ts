import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { CatalogStatus, CatalogStore } from '../catalog-data/catalog-store.service';
import { groupByModel } from '../catalog-data/model-grouping';
import { buildModelViews } from '../catalog-data/model-view';
import { LanguageService, SupportedLang } from '../services/language.service';
import { Product } from '../models/product.model';
import { SearchPanelComponent, cleanForWhatsApp } from './search-panel.component';
import { SearchPanelService } from './search-panel.service';
import { fakeProductPath, fakeProductSegment } from '../catalog-data/testing/fake-product-path';

function product(id: number, name: string, price = 185, stock = 5): Product {
  return {
    id, name, price, stock,
    categoryId: 23, description: null, isActive: true,
    imageUrl: null, images: [], flavor: null, nicotineMg: null, productType: null, featured: false,
  };
}

const CATALOG = [
  product(36, 'Batería Life Pod Eco II'),
  product(1, 'Gippro 600 Puffs (Grape)', 45),
  product(2, 'Gippro 600 Puffs (Grape Ice)', 45),
  product(3, 'Gippro 600 Puffs (Mint)', 45),
  ...[10, 11, 12, 13, 14, 15].map(id => product(id, `Modelo ${id} (Grape)`, 100)),
  product(20, 'Colgantes', 15, 0),
];

describe('SearchPanelComponent', () => {
  let fixture: ComponentFixture<SearchPanelComponent>;
  let panel: SearchPanelService;
  const lang = signal<SupportedLang>('es');
  const status = signal<CatalogStatus>('ready');
  const products = signal<Product[]>(CATALOG);
  let store: { status: typeof status; models: ReturnType<typeof computed>; productPath: (id: number) => string; productSegment: (id: number) => string; ensureFresh: jasmine.Spy; retry: jasmine.Spy };
  let desktop: boolean;

  const el = (): HTMLElement => fixture.nativeElement;
  const typeText = (text: string) => {
    const input = el().querySelector('input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
  };
  const render = () => fixture.detectChanges();
  const names = () => Array.from(el().querySelectorAll('.search-item__name')).map(n => n.textContent?.trim());

  beforeEach(() => {
    desktop = true;
    spyOn(window, 'matchMedia').and.callFake(
      (q: string) => ({ matches: q.includes('1024') && desktop }) as MediaQueryList,
    );
    spyOn(window.history, 'pushState').and.stub();
    spyOn(window.history, 'back').and.stub();

    lang.set('es');
    status.set('ready');
    products.set(CATALOG);
    store = {
      status,
      models: computed(() => buildModelViews(groupByModel(products()), { prices: null, kits: [] }, products())),
      productPath: fakeProductPath(products),
      productSegment: fakeProductSegment(products),
      ensureFresh: jasmine.createSpy('ensureFresh').and.resolveTo(),
      retry: jasmine.createSpy('retry').and.resolveTo(),
    };
    TestBed.configureTestingModule({
      imports: [SearchPanelComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: CatalogStore, useValue: store },
        { provide: LanguageService, useValue: { currentLang$: new BehaviorSubject<SupportedLang>('es'), lang, textVersion: signal(0) } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      search: {
        chips: ['Uva', 'Menta', 'Life Pod', 'Smok'],
        seeAll: 'Ver los {{count}} resultados',
        notFoundTitle: 'Producto no encontrado',
        errorTitle: 'No pudimos buscar',
        retry: 'Reintentar',
        tryWith: 'Prueba con',
        similar: 'No hay coincidencias exactas; estos son parecidos.',
        soldOutBadge: 'Agotado por ahora',
        andMore: '{{list}} y {{count}} más',
      },
      catalog: { variants: { flavors: { one: '{{count}} sabor', many: '{{count}} sabores' } } },
    });
    translate.use('es');

    panel = TestBed.inject(SearchPanelService);
    fixture = TestBed.createComponent(SearchPanelComponent);
    render();
  });

  it('renders nothing while closed', () => {
    expect(el().querySelector('.search-panel')).toBeNull();
  });

  it('opens empty, with the four "Prueba con" chips, and reads old data again', fakeAsync(() => {
    panel.open();
    render();
    tick();
    const chips = Array.from(el().querySelectorAll('.search-idle .dk-chip')).map(c => c.textContent?.trim());
    expect(chips).toEqual(['Uva', 'Menta', 'Life Pod', 'Smok']);
    expect(store.ensureFresh).toHaveBeenCalled();
  }));

  it('groups suggestions by model, shows the matched flavors and opens that flavor', () => {
    const navigate = spyOn(panel, 'navigateTo').and.resolveTo(true);
    panel.open();
    render();
    typeText('grape');
    render();
    expect(names()[0]).toBe('Gippro 600 Puffs');
    expect(el().querySelector('.search-item__info')?.textContent?.trim()).toBe('Grape, Grape Ice');
    (el().querySelector('.search-item') as HTMLAnchorElement).dispatchEvent(new MouseEvent('click', { button: 0, cancelable: true }));
    expect(navigate).toHaveBeenCalledWith('/product/gippro-600-puffs-grape-1');
  });

  it('suggestions change by themselves with a change made in the app; the text typed stays (9.85)', () => {
    panel.open();
    render();
    typeText('mint');
    render();
    expect(el().querySelector('.search-item__info')?.textContent?.trim()).toBe('Mint');
    products.set([...CATALOG.map(p => (p.id === 3 ? { ...p, name: 'Gippro 600 Puffs (Mint Ice)' } : p)), product(4, 'Gippro 600 Puffs (Mint)', 45)]);
    render();
    expect(names()[0]).toBe('Gippro 600 Puffs');
    expect(el().querySelector('.search-item__info')?.textContent?.trim()).toBe('Mint Ice, Mint');
    expect((el().querySelector('input') as HTMLInputElement).value).toBe('mint');
  });

  it('a chip searches right away; "uva" finds "Grape" (both languages)', () => {
    panel.open();
    render();
    (el().querySelector('.search-idle .dk-chip') as HTMLButtonElement).click();
    render();
    expect(names().length).toBe(5);
  });

  it('shows 5 suggestions on a computer and 4 on a phone, and "Ver los N resultados"', () => {
    panel.open();
    render();
    typeText('grape');
    render();
    expect(names().length).toBe(5);
    expect(el().querySelector('.search-all')?.textContent?.trim()).toBe('Ver los 7 resultados');
    desktop = false;
    typeText('grape ');
    render();
    expect(names().length).toBe(4);
  });

  it('with EN chosen, suggestions show the English name, and EN / ES switches it', () => {
    panel.open();
    render();
    typeText('battery');
    render();
    expect(names()).toEqual(['Batería Life Pod Eco II']);
    lang.set('en');
    render();
    expect(names()).toEqual(['Life Pod Eco II Battery']);
  });

  it('links to /catalog?search= for all results', () => {
    const navigate = spyOn(panel, 'navigateTo').and.resolveTo(true);
    panel.open();
    render();
    typeText('uva ice');
    render();
    const link = el().querySelector('.search-all') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/catalog?search=uva%20ice');
    link.dispatchEvent(new MouseEvent('click', { button: 0, cancelable: true }));
    expect(navigate).toHaveBeenCalledWith('/catalog?search=uva%20ice');
  });

  it('only sold-out models: "Agotado por ahora" and WhatsApp, not "Producto no encontrado"', () => {
    panel.open();
    render();
    typeText('colgantes');
    render();
    expect(names()).toEqual(['Colgantes']);
    expect(el().querySelector('.search-item__badge')?.textContent).toContain('Agotado por ahora');
    expect(el().textContent).not.toContain('Producto no encontrado');
    expect(el().querySelector('.search-none--compact button')).not.toBeNull();
  });

  it('a typo with no exact match shows similar ones, and says so', () => {
    panel.open();
    render();
    typeText('graape');
    render();
    expect(el().querySelector('.search-notice')?.textContent).toContain('parecidos');
    expect(names().length).toBeGreaterThan(0);
  });

  it('without results shows "Producto no encontrado" and asks on WhatsApp in Spanish', () => {
    const open = spyOn(window, 'open');
    panel.open();
    render();
    typeText('iqos *raro*');
    render();
    expect(el().querySelector('.search-none h2')?.textContent).toContain('Producto no encontrado');
    (el().querySelector('.search-none button') as HTMLButtonElement).click();
    const url = open.calls.mostRecent().args[0] as string;
    expect(decodeURIComponent(url.split('?text=')[1])).toBe('Hola Drakarys, ¿tienen iqos raro?');
  });

  it('a catalog that cannot be read shows "Reintentar", not "Producto no encontrado"', () => {
    status.set('error');
    panel.open();
    render();
    typeText('uva');
    render();
    expect(el().querySelector('.search-none h2')?.textContent).toContain('No pudimos buscar');
    expect(el().textContent).not.toContain('Producto no encontrado');
    (el().querySelector('.search-none button') as HTMLButtonElement).click();
    expect(store.retry).toHaveBeenCalled();
    status.set('ready');
    render();
    expect(names().length).toBeGreaterThan(0);
  });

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
