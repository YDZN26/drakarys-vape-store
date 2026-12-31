import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { CartService } from '../core/cart/cart.service';
import { CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { groupByModel } from '../core/catalog-data/model-grouping';
import { buildModelViews } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { StoreHoursService } from '../core/store-hours/store-hours.service';
import { CatalogPage } from './catalog.page';
import { CATALOG_CHILDREN } from './catalog.routes';
import { CategoryService } from './services/category.service';
import { fakeProductPath, fakeProductSegment } from '../core/catalog-data/testing/fake-product-path';

function product(id: number, name: string, categoryId: number, price: number, stock = 3): Product {
  return {
    id, name, categoryId, price, stock, description: null, isActive: true, imageUrl: null, images: [],
    flavor: null, nicotineMg: null, productType: null, featured: false,
  };
}

const PRODUCTS = [
  product(21, 'Waka Pocket 6000 Puffs (Cereza)', 2, 175),
  product(22, 'Waka Pocket 6000 Puffs (Menta)', 2, 175),
  product(45, 'Gippro 600 Puffs (Grape Ice)', 2, 45),
  product(60, 'Black Sheep Dual 40000 Puffs (Grape/Menthol)', 2, 335),
  product(70, 'Life Pod Fit 30000 Puffs (Mint Bubblegum)', 2, 285, 0),
  product(36, 'Batería Life Pod Eco II', 23, 185),
  product(80, 'Esencia BTV 60ml 3mg (Grape)', 5, 165),
  product(81, 'Esencia BTV 60ml 3mg (Mango)', 5, 165),
  product(375, 'Sal Vgod Iced 30ml 25mg (Grape)', 24, 120),
];

@Component({ selector: 'app-product-stub', template: 'product' })
class ProductStubComponent {}

describe('CatalogPage', () => {
  const status = signal<CatalogStatus>('ready');
  /** The products as the store has them; a test changes them as a live reading would (9.85). */
  const products = signal<Product[]>(PRODUCTS);
  const categories = new BehaviorSubject([{ id: 2, name: 'Desechable' }, { id: 23, name: 'Cartuchos y baterías' }, { id: 5, name: 'Base libre' }, { id: 24, name: 'Sales' }, { id: 98, name: 'Accesorios Únicos' }]);
  const promotionsFailed = signal(false);
  let store: Record<string, unknown> & { ensureFresh: jasmine.Spy; retry: jasmine.Spy };
  let harness: RouterTestingHarness;
  let router: Router;

  const el = (): HTMLElement => harness.routeNativeElement!;
  const canonical = () => document.head.querySelector<HTMLLinkElement>("link[rel='canonical']")?.href ?? null;
  const cardNames = () => Array.from(el().querySelectorAll('app-model-card .card__name')).map(n => n.textContent?.trim());
  const open = async (url: string) => {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  };

  beforeEach(async () => {
    status.set('ready');
    promotionsFailed.set(false);
    products.set(PRODUCTS);
    categories.next([{ id: 2, name: 'Desechable' }, { id: 23, name: 'Cartuchos y baterías' }, { id: 5, name: 'Base libre' }, { id: 24, name: 'Sales' }, { id: 98, name: 'Accesorios Únicos' }]);
    store = {
      status,
      promotionsFailed,
      models: computed(() => buildModelViews(groupByModel(products()), { prices: null, kits: [] }, products())),
      productPath: fakeProductPath(() => products()),
      productSegment: fakeProductSegment(() => products()),
      ensureFresh: jasmine.createSpy('ensureFresh').and.resolveTo(),
      retry: jasmine.createSpy('retry').and.resolveTo(),
    };
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'catalog', component: CatalogPage, children: CATALOG_CHILDREN },
          { path: 'product/:id', component: ProductStubComponent },
        ]),
        { provide: CatalogStore, useValue: store },
        {
          provide: CategoryService,
          useValue: { getCategories: () => categories },
        },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
        { provide: StoreHoursService, useValue: { open: signal(true) } },
      ],
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  it('a category shows its available models, its description and the count', async () => {
    await open('/catalog/desechables');
    // Recommended: more variants in stock first (Waka Pocket has 2), then by name.
    expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs', 'Black Sheep Dual 40000 Puffs', 'Gippro 600 Puffs']);
    expect(el().querySelector('.catalog__description')?.textContent).toContain('catalog.description.2');
    expect(el().querySelector('.catalog__count')?.textContent).toContain('catalog.count.available.many');
  });

  it('without a category: the whole catalog', async () => {
    await open('/catalog');
    expect(cardNames().length).toBe(6);
    expect(el().querySelector('.catalog__title')?.textContent).toContain('catalog.allTitle');
    expect(canonical()).toBe('https://drakarysvapestore.com/catalog');
  });

  describe('category addresses (spec 09, 4.2)', () => {
    it('each category in its own address, with its title and canonical address without filters', async () => {
      await open('/catalog/desechables?brand=waka&sort=price-asc');
      expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs']);
      expect(router.url).toBe('/catalog/desechables?brand=waka&sort=price-asc');
      expect(el().querySelector('.catalog__title')?.textContent?.trim()).toBe('Desechables');
      expect(canonical()).toBe('https://drakarysvapestore.com/catalog/desechables');
      expect(el().querySelector('.catalog-strip a[aria-current="page"]')?.getAttribute('href')).toBe('/catalog/desechables');
      await open('/catalog/cartuchos-y-baterias');
      expect(cardNames()).toEqual(['Batería Life Pod Eco II']);
      expect(canonical()).toBe('https://drakarysvapestore.com/catalog/cartuchos-y-baterias');
    });

    it('a category created in the app works with its name and number', async () => {
      await open('/catalog/accesorios-unicos-98');
      expect(el().querySelector('app-not-found-content')).toBeNull();
      expect(router.url).toBe('/catalog/accesorios-unicos-98');
      expect(canonical()).toBe('https://drakarysvapestore.com/catalog/accesorios-unicos-98');
      expect(el().querySelector('.catalog-strip a:nth-child(6)')?.getAttribute('href')).toBe('/catalog/accesorios-unicos-98');
    });

    it('the old address opens its category and is corrected, keeping the filters, without a new history entry', async () => {
      const navigate = spyOn(router, 'navigate').and.callThrough();
      await open('/catalog?categoryId=2&brand=waka&sort=price-asc');
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs']);
      expect(router.url).toBe('/catalog/desechables?brand=waka&sort=price-asc');
      expect(navigate.calls.mostRecent().args[1]?.replaceUrl).toBeTrue();
      navigate.calls.reset();
      await open('/catalog?categoryId=23');
      await harness.fixture.whenStable();
      expect(router.url).toBe('/catalog/cartuchos-y-baterias');
      await open('/catalog/desechables-2'); // a wrong name: the number counts
      await harness.fixture.whenStable();
      expect(router.url).toBe('/catalog/desechables');
      await open('/catalog/otro-nombre-98');
      await harness.fixture.whenStable();
      expect(router.url).toBe('/catalog/accesorios-unicos-98');
    });

    for (const url of ['/catalog/no-existe', '/catalog/algo-999', '/catalog?categoryId=999', '/catalog?categoryId=abc', '/catalog/0']) {
      it(`a category that does not exist shows the page not found (${url})`, async () => {
        await open(url);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(el().querySelector('app-not-found-content')).not.toBeNull();
        expect(cardNames()).toEqual([]);
        expect(router.url).toBe(url);
        expect(document.head.querySelector("meta[name='robots']")?.getAttribute('content')).toBe('noindex');
        expect(canonical()).toBeNull();
      });
    }

    it('Bases libres and Sales (9.83): own address, title, description and canonical; old addresses corrected with the filters', async () => {
      await open('/catalog/bases-libres');
      expect(cardNames()).toEqual(['Esencia BTV 60ml 3mg']);
      expect(el().querySelector('.catalog__title')?.textContent?.trim()).toBe('Bases libres');
      expect(el().querySelector('.catalog__description')?.textContent).toContain('catalog.description.5');
      expect(canonical()).toBe('https://drakarysvapestore.com/catalog/bases-libres');
      await open('/catalog/sales');
      expect(cardNames()).toEqual(['Sal Vgod Iced 30ml 25mg']);
      expect(el().querySelector('.catalog__title')?.textContent?.trim()).toBe('Sales');
      expect(el().querySelector('.catalog__description')?.textContent).toContain('catalog.description.24');
      expect(canonical()).toBe('https://drakarysvapestore.com/catalog/sales');

      for (const [old, fixed] of [
        ['/catalog/esencias?brand=btv&sort=price-asc', '/catalog/bases-libres?brand=btv&sort=price-asc'],
        ['/catalog/base-libre?brand=btv', '/catalog/bases-libres?brand=btv'],
        ['/catalog?categoryId=5&brand=btv', '/catalog/bases-libres?brand=btv'],
        ['/catalog/sales-24', '/catalog/sales'],
        ['/catalog?categoryId=24&sort=price-asc', '/catalog/sales?sort=price-asc'],
      ]) {
        await open(old);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(router.url).withContext(old).toBe(fixed);
        expect(el().querySelector('app-not-found-content')).withContext(old).toBeNull();
      }
    });

    it('Bases libres and Sales: "¿No sabes cuál usa tu equipo?", the guide and the other category; switching and going back', async () => {
      await open('/catalog/bases-libres?brand=btv');
      const links = () => Array.from(el().querySelectorAll<HTMLAnchorElement>('.catalog__pair a'));
      expect(el().querySelector('.catalog__pair')?.textContent).toContain('catalog.liquids.question');
      expect(links().map(a => a.getAttribute('href'))).toEqual(['/guides/salt-vs-freebase', '/catalog/sales']);
      const page = harness.routeDebugElement!.componentInstance;
      links()[1].click();
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(router.url).toBe('/catalog/sales'); // a new category: no filters of the other
      expect(harness.routeDebugElement!.componentInstance).toBe(page);
      expect(cardNames()).toEqual(['Sal Vgod Iced 30ml 25mg']);
      expect(links().map(a => a.getAttribute('href'))).toEqual(['/guides/salt-vs-freebase', '/catalog/bases-libres']);
      await open('/catalog/bases-libres?brand=btv'); // back: the filters as they were
      expect(cardNames()).toEqual(['Esencia BTV 60ml 3mg']);
      expect(router.url).toBe('/catalog/bases-libres?brand=btv');
      // Not on other categories, nor on a search.
      await open('/catalog/desechables');
      expect(el().querySelector('a[href="/guides/salt-vs-freebase"]')).toBeNull();
      await open('/catalog?search=uva');
      expect(el().querySelector('.catalog__pair')).toBeNull();
    });

    it('a description under the title in all seven categories (9.84)', async () => {
      for (const [slug, id] of [['desechables', 2], ['cartuchos-y-baterias', 23], ['bases-libres', 5], ['sales', 24], ['repuestos', 4], ['recargables', 1], ['tabaqueria', 3]] as const) {
        await open('/catalog/' + slug);
        expect(el().querySelector('.catalog__heading .catalog__description')?.textContent?.trim()).withContext(slug).toBe(`catalog.description.${id}`);
      }
      await open('/catalog');
      expect(el().querySelector('.catalog__description')).toBeNull();
    });

    it('Desechables: the charging-port notice and "Ver Recargables"; Recargables: "Ver Desechables" without the notice; none elsewhere', async () => {
      await open('/catalog/desechables');
      expect(el().querySelector('.catalog__notice')?.textContent?.trim()).toBe('catalog.related.disposableNotice');
      expect(el().querySelector('.catalog__pair--related')?.textContent).toContain('catalog.related.toRefillables.question');
      expect(el().querySelector('.catalog__pair--related a')?.getAttribute('href')).toBe('/catalog/recargables');
      await open('/catalog/recargables');
      expect(el().querySelector('.catalog__notice')).toBeNull();
      expect(el().querySelector('.catalog__pair--related')?.textContent).toContain('catalog.related.toDisposables.question');
      expect(el().querySelector('.catalog__pair--related a')?.getAttribute('href')).toBe('/catalog/desechables');
      for (const slug of ['cartuchos-y-baterias', 'bases-libres', 'sales', 'repuestos', 'tabaqueria']) {
        await open('/catalog/' + slug);
        expect(el().querySelector('.catalog__notice, .catalog__pair--related')).withContext(slug).toBeNull();
      }
      await open('/catalog?search=waka');
      expect(el().querySelector('.catalog__notice')).toBeNull();
    });

    it('changing category clears the filters and goes back to the top, in the same page', async () => {
      await open('/catalog/desechables?brand=waka');
      const page = harness.routeDebugElement!.componentInstance;
      const scrollToTop = spyOn((page as any).content(), 'scrollToTop').and.resolveTo();
      const strip = Array.from(el().querySelectorAll('.catalog-strip a')).find(a => a.getAttribute('href') === '/catalog/cartuchos-y-baterias') as HTMLAnchorElement;
      strip.click();
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(router.url).toBe('/catalog/cartuchos-y-baterias');
      expect(harness.routeDebugElement!.componentInstance).toBe(page); // not a second page
      expect(cardNames()).toEqual(['Batería Life Pod Eco II']);
      expect(scrollToTop).toHaveBeenCalled();
    });
  });

  it('filters and sort come from the address; badly written values are ignored', async () => {
    await open('/catalog/desechables?brand=waka,nope&flavor=salty&max=abc&sort=price-asc');
    expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs']);
    await open('/catalog/desechables?sort=price-asc&soldout=1');
    expect(cardNames()).toEqual(['Gippro 600 Puffs', 'Waka Pocket 6000 Puffs', 'Black Sheep Dual 40000 Puffs', 'Life Pod Fit 30000 Puffs']);
  });

  it('a chip removes its filter (address replaced, not added to the history)', async () => {
    await open('/catalog/desechables?brand=waka&puffs=up-to-5000');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const chips = el().querySelectorAll('.catalog__chip');
    expect(chips.length).toBe(2);
    (chips[0] as HTMLButtonElement).click();
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras?.replaceUrl).toBeTrue();
    expect(navigate.calls.mostRecent().args[0]).toEqual(['/catalog/desechables']);
    expect(extras?.queryParams).toEqual(jasmine.objectContaining({ puffs: null, brand: 'waka' }));
  });

  it('"Limpiar todo" keeps the category and the sort', async () => {
    await open('/catalog/desechables?brand=waka&sort=price-desc');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    (el().querySelector('.catalog__clear') as HTMLButtonElement).click();
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual(
      jasmine.objectContaining({ brand: null, sort: 'price-desc' }),
    );
    expect(navigate.calls.mostRecent().args[0]).toEqual(['/catalog/desechables']);
    expect(navigate.calls.mostRecent().args[1]?.replaceUrl).toBeTrue(
    );
  });

  it('an active filter with 0 results can still be removed', async () => {
    await open('/catalog/cartuchos-y-baterias?brand=waka');
    expect(cardNames()).toEqual([]);
    expect(el().querySelector('.catalog__empty h2')?.textContent).toContain('catalog.noResults');
    expect(el().querySelectorAll('.catalog__chip').length).toBe(1);
  });

  it('the sort list changes the address', async () => {
    await open('/catalog/desechables');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const select = el().querySelector('.catalog__sort select') as HTMLSelectElement;
    select.value = 'puffs';
    select.dispatchEvent(new Event('change'));
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({ sort: 'puffs' }));
  });

  it('loading, error with "Reintentar" and the promotions notice', async () => {
    status.set('loading');
    await open('/catalog/desechables');
    expect(el().querySelectorAll('.catalog__skeleton').length).toBe(8);
    status.set('error');
    harness.detectChanges();
    (el().querySelector('.catalog__empty button') as HTMLButtonElement).click();
    expect(store.retry).toHaveBeenCalled();
    status.set('ready');
    promotionsFailed.set(true);
    harness.detectChanges();
    expect(el().querySelector('.catalog-notice')?.textContent).toContain('catalog.promotionsFailed');
  });

  describe('phone filter screen', () => {
    let back: jasmine.Spy;

    beforeEach(() => {
      spyOn(window.history, 'pushState').and.stub();
      back = spyOn(window.history, 'back').and.callFake(() => window.dispatchEvent(new PopStateEvent('popstate')));
    });

    // The filters reach the address right after the router handles the back button.
    const afterRouter = async () => {
      await new Promise(resolve => setTimeout(resolve));
      harness.detectChanges();
    };

    const openSheet = async () => {
      await open('/catalog/desechables');
      (el().querySelector('.catalog__filters-button') as HTMLButtonElement).click();
      harness.detectChanges();
      return el().querySelector('.sheet') as HTMLElement;
    };
    const tickWaka = () => {
      const waka = Array.from(el().querySelectorAll('.sheet .filters__check')).find(l => /Waka/.test(l.textContent ?? ''))!;
      (waka.querySelector('input') as HTMLInputElement).click();
      harness.detectChanges();
    };

    it('opens as a dialog with its own history entry (same address)', async () => {
      const sheet = await openSheet();
      expect(sheet.getAttribute('role')).toBe('dialog');
      expect(window.history.pushState).toHaveBeenCalledWith(jasmine.objectContaining({ dkFilterScreen: true }), '', jasmine.any(String));
    });

    it('the back button closes it, keeps the catalog and applies the filters chosen', async () => {
      await openSheet();
      const navigate = spyOn(router, 'navigate').and.resolveTo(true);
      tickWaka();
      expect(navigate).not.toHaveBeenCalled();
      expect(el().querySelector('.sheet__footer .dk-btn:not(.dk-btn--secondary)')?.textContent).toContain('catalog.filters.see');
      window.dispatchEvent(new PopStateEvent('popstate'));
      await afterRouter();
      expect(el().querySelector('.sheet')).toBeNull();
      expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({ brand: 'waka' }));
      expect(back).not.toHaveBeenCalled();
    });

    it('X, Escape and "Ver N modelos" go back one entry, then apply the filters', async () => {
      const navigate = spyOn(router, 'navigate').and.callThrough();
      for (const close of [
        () => (el().querySelector('.sheet__close') as HTMLButtonElement).click(),
        () => el().querySelector('.sheet')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
        () => (el().querySelector('.sheet__footer .dk-btn:not(.dk-btn--secondary)') as HTMLButtonElement).click(),
      ]) {
        await openSheet();
        navigate.calls.reset();
        tickWaka();
        close();
        await afterRouter();
        expect(el().querySelector('.sheet')).toBeNull();
        expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({ brand: 'waka' }));
      }
      expect(back).toHaveBeenCalledTimes(3);
    });
  });

  it('/catalog?search= shows the search results', async () => {
    await open('/catalog?search=uva');
    expect(el().querySelector('app-search-results')).not.toBeNull();
    const names = Array.from(el().querySelectorAll('.results__name')).map(n => n.textContent?.trim());
    expect(names).toEqual(['Gippro 600 Puffs', 'Black Sheep Dual 40000 Puffs', 'Esencia BTV 60ml 3mg', 'Sal Vgod Iced 30ml 25mg']);
  });

  it('reads old data again when the page opens', async () => {
    await open('/catalog');
    harness.routeDebugElement!.componentInstance.ionViewWillEnter();
    expect(store.ensureFresh).toHaveBeenCalled();
  });

  describe('changes made in the app while the list is shown (spec 09, 9.85)', () => {
    const cards = () => Array.from(el().querySelectorAll('app-model-card'));
    const soldOut = () => cards().filter(c => c.querySelector('.card__tag--sold-out')).map(c => c.querySelector('.card__name')?.textContent?.trim());
    const change = (edit: (p: Product) => Product) => {
      products.set(products().map(edit));
      harness.detectChanges();
    };
    const page = () => harness.routeDebugElement!.componentInstance as CatalogPage;

    it('a model that sells out stays in its place with "Agotado por ahora" until a filter changes', async () => {
      await open('/catalog/desechables');
      const before = cards();
      change(p => (p.id === 60 ? { ...p, stock: 0 } : p));
      expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs', 'Black Sheep Dual 40000 Puffs', 'Gippro 600 Puffs']);
      expect(soldOut()).toEqual(['Black Sheep Dual 40000 Puffs']);
      expect(cards()).toEqual(before); // the same cards: nothing is drawn again
      expect(page().freshShown().length).toBe(2); // the count is of what is available
      await open('/catalog/desechables?sort=price-asc');
      expect(cardNames()).toEqual(['Gippro 600 Puffs', 'Waka Pocket 6000 Puffs']);
    });

    it('a new product appears in its place; the ones on screen do not move', async () => {
      await open('/catalog/desechables');
      const before = cards();
      products.set([...products(), product(90, 'Elfbar Ice King 40000 Puffs (Mint)', 2, 300)]);
      harness.detectChanges();
      expect(cardNames()).toContain('Elfbar Ice King 40000 Puffs');
      expect(cardNames().filter(n => n !== 'Elfbar Ice King 40000 Puffs')).toEqual(['Waka Pocket 6000 Puffs', 'Black Sheep Dual 40000 Puffs', 'Gippro 600 Puffs']);
      for (const card of before) expect(cards()).toContain(card);
    });

    it('price, photo and availability change by themselves; filters, order and address stay', async () => {
      await open('/catalog/desechables?brand=waka&sort=price-asc');
      change(p => (p.id === 21 ? { ...p, price: 190, imageUrl: 'https://example.test/new.webp' } : p));
      expect(router.url).toBe('/catalog/desechables?brand=waka&sort=price-asc');
      expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs']);
      expect(el().querySelector('app-model-card img')?.getAttribute('src')).toBe('https://example.test/new.webp');
      expect(el().querySelector('app-model-card .card__price')?.textContent).toContain('175'); // from the cheapest
      change(p => (p.id === 22 ? { ...p, price: 150 } : p));
      expect(el().querySelector('app-model-card .card__price')?.textContent).toContain('150');
    });

    it('a model moved to another category leaves this one', async () => {
      await open('/catalog/desechables');
      change(p => (p.id === 45 ? { ...p, categoryId: 23 } : p));
      expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs', 'Black Sheep Dual 40000 Puffs']);
    });

    it('a new category shows in the strip by itself', async () => {
      await open('/catalog/desechables');
      categories.next([...categories.value, { id: 99, name: 'Accesorios' }]);
      harness.detectChanges();
      expect(Array.from(el().querySelectorAll('.catalog-strip a')).map(a => a.getAttribute('href'))).toContain('/catalog/accesorios-99');
    });

    it('in a search, a model that sells out stays marked in its place', async () => {
      await open('/catalog?search=waka');
      const names = () => Array.from(el().querySelectorAll('app-search-results .results__name')).map(n => n.textContent?.trim());
      expect(names()).toEqual(['Waka Pocket 6000 Puffs']);
      change(p => (p.id === 21 || p.id === 22 ? { ...p, stock: 0 } : p));
      expect(names()).toEqual(['Waka Pocket 6000 Puffs']);
      expect(el().querySelector('app-search-results .results__badge')).not.toBeNull();
    });
  });
});

