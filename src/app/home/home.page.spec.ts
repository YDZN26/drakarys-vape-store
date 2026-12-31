import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CategoryService } from '../catalog/services/category.service';
import { CartService } from '../core/cart/cart.service';
import { CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { ECO_I_KIT, NAVIDAD, NOW, PRODUCTS, PROMOTIONS, catalogOf, product } from '../core/catalog-data/testing/phase6.fixture';
import { Product } from '../core/models/product.model';
import { Promotion } from '../core/pricing/promotion.model';
import { LanguageService } from '../core/services/language.service';
import { StoreHoursService } from '../core/store-hours/store-hours.service';
import { HomePage } from './home.page';
import { fakeProductPath, fakeProductSegment } from '../core/catalog-data/testing/fake-product-path';

@Component({ selector: 'app-stub', template: 'stub' })
class StubComponent {}

const CATEGORIES = [
  { id: 2, name: 'Desechable' },
  { id: 23, name: 'Cartuchos y baterías' },
  { id: 1, name: 'Recargable' },
  { id: 5, name: 'Base libre' },
];

describe('HomePage', () => {
  /** The data as the store has it; a test changes it as a live reading would (9.85). */
  const data = signal(catalogOf());
  const status = signal<CatalogStatus>('ready');
  const promotionsFailed = signal(false);
  let catalog = catalogOf();
  let harness: RouterTestingHarness;

  const el = (): HTMLElement => harness.routeNativeElement!;
  const texts = (selector: string) => Array.from(el().querySelectorAll(selector)).map(n => n.textContent?.replace(/\s+/g, ' ').trim());
  const open = async () => {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/home');
    harness.detectChanges();
  };

  function setUp(products = PRODUCTS, promotions: Promotion[] = PROMOTIONS) {
    catalog = catalogOf(products, promotions);
    data.set(catalog);
    status.set('ready');
    promotionsFailed.set(false);
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'home', component: HomePage },
          { path: '**', component: StubComponent },
        ]),
        {
          provide: CatalogStore,
          useValue: {
            status,
            promotionsFailed,
            products: computed(() => data().products),
            productPath: fakeProductPath(() => data().products),
            productSegment: fakeProductSegment(() => data().products),
            models: computed(() => data().models),
            catalogPricing: () => data().pricing,
            priceItems: (...items: Parameters<typeof catalog.priceItems>) => data().priceItems(...items),
            clock: () => NOW.getTime(),
            ensureFresh: jasmine.createSpy('ensureFresh').and.resolveTo(),
            retry: jasmine.createSpy('retry').and.resolveTo(),
          },
        },
        { provide: CategoryService, useValue: { getCategories: () => of(CATEGORIES) } },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
        { provide: StoreHoursService, useValue: { open: signal(true) } },
      ],
    });
  }

  it('cover: the Eco II cartridge with its available flavors and its link', async () => {
    setUp();
    await open();
    expect(el().querySelector('h1')?.textContent).toContain('home.cover.title.many');
    const link = el().querySelector('.home-cover__btn') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/product/cartucho-life-pod-eco-ii-10000-puffs-coconut-water-ice-38');
  });

  it('cover: without Eco II flavors it shows the first available featured model', async () => {
    setUp(PRODUCTS.filter(p => !p.name.startsWith('Cartucho Life Pod Eco II')));
    await open();
    const link = el().querySelector('.home-cover__btn') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toMatch(/^\/product\/[a-z0-9-]+-(617|690)$/);
    expect(el().querySelector('h1')?.textContent).not.toContain('home.cover.title');
  });

  it('timed strip: the dated offer, with the same text as card and product', async () => {
    setUp();
    await open();
    expect(texts('.home-strip__label')).toEqual(['home.strip.title']);
    expect(texts('.home-strip__tag')).toEqual(['offer.until']);
    expect(el().querySelector('.home-strip__card')?.getAttribute('href')).toBe('/product/maxbar-jupiter-by-vapengin-20000-puffs-grape-ice-sakura-grape-ice-147');
  });

  it('categories in the database order, each with a different photo', async () => {
    setUp();
    await open();
    expect(texts('.home-category__name')).toEqual(['Desechables', 'Cartuchos y baterías', 'Recargables', 'Bases libres']);
    expect(Array.from(el().querySelectorAll('.home-category')).map(a => a.getAttribute('href'))).toEqual([
      '/catalog/desechables', '/catalog/cartuchos-y-baterias', '/catalog/recargables', '/catalog/bases-libres',
    ]);
    const photos = Array.from(el().querySelectorAll('.home-category__photo img')).map(i => i.getAttribute('src'));
    expect(new Set(photos).size).toBe(photos.length);
    const cover = Array.from(el().querySelectorAll('.home-cover__photos img')).map(i => i.getAttribute('src'));
    photos.forEach(p => expect(cover).not.toContain(p));
  });

  it('the cover goes without a watermark; the category photos keep it', async () => {
    setUp();
    await open();
    expect(el().querySelectorAll('.home-cover__photos img').length).toBeGreaterThan(0);
    expect(el().querySelectorAll('.home-cover .photo__mark, .home-cover .dk-watermark').length).toBe(0);
    const categories = el().querySelectorAll('.home-category__photo');
    expect(categories.length).toBeGreaterThan(0);
    expect(el().querySelectorAll('.home-category__photo .photo__mark').length).toBe(categories.length);
  });

  it('kits of the app, a made-up one included, link to the cartridge with its battery', async () => {
    const relx: Promotion = {
      id: 99, name: 'Kit Relx inventado', kind: 'kit', kitPrice: 200, mode: null, value: null, start: new Date('2026-12-01T00:00:00Z'),
      end: null, active: true, productIds: [],
      groups: [
        { id: 991, name: 'Batería Relx', quantity: 1, order: 1, productIds: [900] },
        { id: 992, name: 'Cartucho Relx', quantity: 1, order: 2, productIds: [901] },
      ],
    };
    const products = [...PRODUCTS, product(900, 'Batería Relx Infinity', 150), product(901, 'Cartucho Relx Pod (Mango)', 90)];
    setUp(products, [...PROMOTIONS, relx]);
    await open();
    // Home renders the first three kits (the third shows only from 1800 px wide); the made-up
    // one is listed by promotionList (tested there).
    expect(el().querySelectorAll('app-kit-offer-card').length).toBe(3);
    const first = el().querySelector('app-kit-offer-card a') as HTMLAnchorElement;
    expect(first.getAttribute('href')).toMatch(/^\/product\/[a-z0-9-]+-\d+\?battery=[a-z0-9-]+-\d+$/);
  });

  it('durations link to the disposables of that range', async () => {
    setUp();
    await open();
    const links = Array.from(el().querySelectorAll('.home-duration')).map(a => a.getAttribute('href'));
    expect(links.length).toBeGreaterThan(0);
    links.forEach(href => expect(href).toMatch(/^\/catalog\/desechables\?puffs=/));
  });

  it('brands link to the catalog filtered by brand', async () => {
    setUp();
    await open();
    const links = Array.from(el().querySelectorAll('.home-brand')).map(a => a.getAttribute('href'));
    expect(links.length).toBeGreaterThan(0);
    links.forEach(href => expect(href).toMatch(/^\/catalog\?brand=[a-z0-9-]+$/));
  });

  it('featured models of the app', async () => {
    setUp();
    await open();
    expect(el().querySelectorAll('.home-featured app-model-card').length).toBe(2);
  });

  describe('changes made in the app while the home is shown (spec 09, 9.85)', () => {
    const live = (products: Product[], promotions: Promotion[] = PROMOTIONS) => {
      data.set(catalogOf(products, promotions));
      harness.detectChanges();
    };

    it('an offer that ends leaves the "Por tiempo limitado" strip; a new featured model appears', async () => {
      setUp();
      await open();
      expect(el().querySelector('.home-strip__card')).not.toBeNull();
      live(PRODUCTS.map(p => (p.id === 300 ? { ...p, featured: true } : p)), PROMOTIONS.filter(p => p.id !== NAVIDAD.id));
      expect(el().querySelector('.home-strip__card')).toBeNull();
      expect(el().querySelectorAll('.home-featured app-model-card').length).toBe(3);
    });

    it('a kit price changed in the app shows by itself', async () => {
      setUp();
      await open();
      const prices = () => texts('.home-kits app-kit-offer-card .price__now').join(' | ');
      expect(prices()).toContain('265');
      live(PRODUCTS, PROMOTIONS.map(p => (p.id === ECO_I_KIT.id ? { ...p, kitPrice: 250 } : p)));
      expect(prices()).toContain('250');
      expect(prices()).not.toContain('265');
    });
  });

  it('catalog error: message and Reintentar', async () => {
    setUp();
    await open();
    status.set('error');
    harness.detectChanges();
    expect(el().querySelector('.home-cover')?.textContent).toContain('catalog.loadError');
    (el().querySelector('.home-cover button') as HTMLButtonElement).click();
    expect(TestBed.inject(CatalogStore).retry).toHaveBeenCalled();
  });

  it('promotions failed: notice with Reintentar', async () => {
    setUp();
    await open();
    promotionsFailed.set(true);
    harness.detectChanges();
    expect(el().querySelector('.home-notice')?.textContent).toContain('catalog.promotionsFailed');
  });

  it('own title and description, again on EN / ES', async () => {
    setUp();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', { meta: { home: { title: 'Inicio ES', description: 'Desc ES' } } });
    translate.setTranslation('en', { meta: { home: { title: 'Home EN', description: 'Desc EN' } } });
    translate.use('es');
    await open();
    expect(TestBed.inject(Title).getTitle()).toBe('Inicio ES');
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe('Desc ES');
    TestBed.inject(LanguageService).setLanguage('en');
    harness.detectChanges();
    expect(TestBed.inject(Title).getTitle()).toBe('Home EN');
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe('Desc EN');
  });
});
