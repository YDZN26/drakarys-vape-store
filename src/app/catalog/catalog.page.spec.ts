import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CartService } from '../core/cart/cart.service';
import { CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { groupByModel } from '../core/catalog-data/model-grouping';
import { buildModelViews } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { StoreHoursService } from '../core/store-hours/store-hours.service';
import { CatalogPage } from './catalog.page';
import { CategoryService } from './services/category.service';
import { fakeProductPath } from '../core/catalog-data/testing/fake-product-path';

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
];

@Component({ selector: 'app-product-stub', template: 'product' })
class ProductStubComponent {}

describe('CatalogPage', () => {
  const status = signal<CatalogStatus>('ready');
  const promotionsFailed = signal(false);
  let store: Record<string, unknown> & { ensureFresh: jasmine.Spy; retry: jasmine.Spy };
  let harness: RouterTestingHarness;
  let router: Router;

  const el = (): HTMLElement => harness.routeNativeElement!;
  const cardNames = () => Array.from(el().querySelectorAll('app-model-card .card__name')).map(n => n.textContent?.trim());
  const open = async (url: string) => {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  };

  beforeEach(async () => {
    status.set('ready');
    promotionsFailed.set(false);
    store = {
      status,
      promotionsFailed,
      models: computed(() => buildModelViews(groupByModel(PRODUCTS), { prices: null, kits: [] }, PRODUCTS)),
      productPath: fakeProductPath(() => PRODUCTS),
      ensureFresh: jasmine.createSpy('ensureFresh').and.resolveTo(),
      retry: jasmine.createSpy('retry').and.resolveTo(),
    };
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'catalog', component: CatalogPage },
          { path: 'product/:id', component: ProductStubComponent },
        ]),
        { provide: CatalogStore, useValue: store },
        {
          provide: CategoryService,
          useValue: { getCategories: () => of([{ id: 2, name: 'Desechable' }, { id: 23, name: 'Cartuchos y baterías' }]) },
        },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
        { provide: StoreHoursService, useValue: { open: signal(true) } },
      ],
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  it('a category shows its available models, its description and the count', async () => {
    await open('/catalog?categoryId=2');
    // Recommended: more variants in stock first (Waka Pocket has 2), then by name.
    expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs', 'Black Sheep Dual 40000 Puffs', 'Gippro 600 Puffs']);
    expect(el().querySelector('.catalog__description')?.textContent).toContain('catalog.description.2');
    expect(el().querySelector('.catalog__count')?.textContent).toContain('catalog.count.available.many');
  });

  it('without a category (or with one that does not exist): the whole catalog', async () => {
    await open('/catalog');
    expect(cardNames().length).toBe(5);
    expect(el().querySelector('.catalog__title')?.textContent).toContain('catalog.allTitle');
    await open('/catalog?categoryId=999');
    expect(cardNames().length).toBe(5);
  });

  it('filters and sort come from the address; badly written values are ignored', async () => {
    await open('/catalog?categoryId=2&brand=waka,nope&flavor=salty&max=abc&sort=price-asc');
    expect(cardNames()).toEqual(['Waka Pocket 6000 Puffs']);
    await open('/catalog?categoryId=2&sort=price-asc&soldout=1');
    expect(cardNames()).toEqual(['Gippro 600 Puffs', 'Waka Pocket 6000 Puffs', 'Black Sheep Dual 40000 Puffs', 'Life Pod Fit 30000 Puffs']);
  });

  it('a chip removes its filter (address replaced, not added to the history)', async () => {
    await open('/catalog?categoryId=2&brand=waka&puffs=up-to-5000');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const chips = el().querySelectorAll('.catalog__chip');
    expect(chips.length).toBe(2);
    (chips[0] as HTMLButtonElement).click();
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras?.replaceUrl).toBeTrue();
    expect(extras?.queryParams).toEqual(jasmine.objectContaining({ categoryId: '2', puffs: null, brand: 'waka' }));
  });

  it('"Limpiar todo" keeps the category and the sort', async () => {
    await open('/catalog?categoryId=2&brand=waka&sort=price-desc');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    (el().querySelector('.catalog__clear') as HTMLButtonElement).click();
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual(
      jasmine.objectContaining({ categoryId: '2', brand: null, sort: 'price-desc' }),
    );
  });

  it('an active filter with 0 results can still be removed', async () => {
    await open('/catalog?categoryId=23&brand=waka');
    expect(cardNames()).toEqual([]);
    expect(el().querySelector('.catalog__empty h2')?.textContent).toContain('catalog.noResults');
    expect(el().querySelectorAll('.catalog__chip').length).toBe(1);
  });

  it('the sort list changes the address', async () => {
    await open('/catalog?categoryId=2');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const select = el().querySelector('.catalog__sort select') as HTMLSelectElement;
    select.value = 'puffs';
    select.dispatchEvent(new Event('change'));
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({ sort: 'puffs' }));
  });

  it('loading, error with "Reintentar" and the promotions notice', async () => {
    status.set('loading');
    await open('/catalog?categoryId=2');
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
      await open('/catalog?categoryId=2');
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
      expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual(jasmine.objectContaining({ categoryId: '2', brand: 'waka' }));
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
    expect(names).toEqual(['Gippro 600 Puffs', 'Black Sheep Dual 40000 Puffs', 'Esencia BTV 60ml 3mg']);
  });

  it('reads old data again when the page opens', async () => {
    await open('/catalog');
    harness.routeDebugElement!.componentInstance.ionViewWillEnter();
    expect(store.ensureFresh).toHaveBeenCalled();
  });
});
