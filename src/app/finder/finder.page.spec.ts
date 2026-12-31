import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CategoryService } from '../catalog/services/category.service';
import { CartService } from '../core/cart/cart.service';
import { CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { NOW, PRODUCTS, PROMOTIONS, catalogOf, product } from '../core/catalog-data/testing/phase6.fixture';
import { Promotion } from '../core/pricing/promotion.model';
import { StoreHoursService } from '../core/store-hours/store-hours.service';
import { FinderPage } from './finder.page';
import { fakeProductPath, fakeProductSegment } from '../core/catalog-data/testing/fake-product-path';

@Component({ selector: 'app-stub', template: 'stub' })
class StubComponent {}

describe('FinderPage', () => {
  /** The data as the store has it; a test changes it as a live reading would (9.85). */
  const data = signal(catalogOf());
  const status = signal<CatalogStatus>('ready');
  let harness: RouterTestingHarness;
  const el = (): HTMLElement => harness.routeNativeElement!;
  const links = () => Array.from(el().querySelectorAll('.finder__option')).map(a => a.getAttribute('href'));

  async function open(url: string, products = PRODUCTS, promotions: Promotion[] = PROMOTIONS) {
    const catalog = catalogOf(products, promotions);
    data.set(catalog);
    status.set('ready');
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'finder', component: FinderPage },
          { path: '**', component: StubComponent },
        ]),
        {
          provide: CatalogStore,
          useValue: {
            status,
            promotionsFailed: signal(false),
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
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
        { provide: StoreHoursService, useValue: { open: signal(true) } },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  it('without a choice it asks how you want to use it', async () => {
    await open('/finder');
    expect(el().querySelector('.finder__hint')?.textContent).toContain('finder.pickUse');
    expect(el().querySelectorAll('.finder__option').length).toBe(0);
  });

  it('"Cambiar solo el cartucho" up to 300: kits with their battery and the complete kits at their own price', async () => {
    await open('/finder?use=cartridge&budget=de-150-a-300');
    const hrefs = links();
    expect(hrefs).toContain('/product/cartucho-life-pod-eco-pro-8000-puffs-monster-drink-56?battery=bateria-life-pod-eco-i-35'); // Eco Pro + Eco I battery, kit 265
    expect(hrefs).toContain('/product/cartucho-waka-creator-15000-puffs-fresa-25?battery=bateria-waka-creator-plomo-31'); // Waka Creator kit 285
    expect(hrefs).toContain('/product/waka-creator-pro-kit-15000-puffs-sandia-576'); // Waka Creator Pro Kit, complete
    expect(hrefs).toContain('/product/maxbar-jupiter-by-vapengin-20000-puffs-grape-ice-sakura-grape-ice-147'); // Maxbar Jupiter 20000 with Promo Navideña (199)
    expect(hrefs).not.toContain('/product/kit-life-pod-eco-iii-blueberry-bubblegum-617'); // Kit Eco III is 405: next range
    expect(el().querySelector('.finder__note')?.textContent).toContain('finder.note.cartridge');
  });

  it('changes made in the app show by themselves: sold out leaves the options, a new price moves range (9.85)', async () => {
    await open('/finder?use=cartridge&budget=de-150-a-300');
    expect(links()).toContain('/product/waka-creator-pro-kit-15000-puffs-sandia-576');
    data.set(catalogOf(PRODUCTS.map(p => (p.id === 576 ? { ...p, stock: 0 } : p)), PROMOTIONS));
    harness.detectChanges();
    expect(links()).not.toContain('/product/waka-creator-pro-kit-15000-puffs-sandia-576');
    expect(TestBed.inject(Router).url).toBe('/finder?use=cartridge&budget=de-150-a-300'); // the choices stay
  });

  it('the middle range says "Bs. 150 a 300"; a card without a photo shows the brand inside', async () => {
    const products = [...PRODUCTS, product(950, 'Waka Pocket 6000 Puffs (Menta)', 120, { categoryId: 2 })];
    await open('/finder?use=disposable&budget=0', products);
    const page = harness.routeDebugElement!.componentInstance as FinderPage;
    spyOn(page.text, 'translateKey').and.callFake((key: string, params?: object) => `${key} ${JSON.stringify(params)}`);
    expect(page.budgetLabel(1)).toContain('"highNumber":"300"');
    expect(page.budgetLabel(1)).toMatch(/"low":"Bs.\s150"/);
    const boxes = Array.from(el().querySelectorAll('.finder__no-photo')).map(b => b.textContent!.trim());
    expect(boxes.length).toBeGreaterThan(0);
    expect(boxes.every(b => b.length > 0)).toBeTrue();
  });

  it('choosing changes the address without a new history entry', async () => {
    await open('/finder?use=cartridge&budget=de-150-a-300');
    const radio = el().querySelectorAll('input[name=finder-budget]')[2] as HTMLInputElement;
    radio.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Location).path()).toBe('/finder?use=cartridge&budget=mas-de-300');
    expect(links()).toContain('/product/kit-life-pod-eco-iii-blueberry-bubblegum-617');
  });

  it('an empty range says where it starts and offers that range', async () => {
    await open('/finder?use=refill&budget=0');
    expect(el().querySelector('.finder__panel p')?.textContent).toContain('finder.none');
    const button = el().querySelector('.finder__panel button.dk-btn') as HTMLButtonElement;
    expect(button.textContent).toContain('finder.budget.1');
  });

  it('a kit made up in the app shows up in "Cambiar solo el cartucho"', async () => {
    const relx: Promotion = {
      id: 99, name: 'Kit Relx inventado', kind: 'kit', kitPrice: 120, mode: null, value: null, start: new Date('2026-12-01T00:00:00Z'),
      end: null, active: true, productIds: [],
      groups: [
        { id: 991, name: 'Batería Relx', quantity: 1, order: 1, productIds: [900] },
        { id: 992, name: 'Cartucho Relx', quantity: 1, order: 2, productIds: [901] },
      ],
    };
    await open('/finder?use=cartridge&budget=0', [...PRODUCTS, product(900, 'Batería Relx Infinity', 100), product(901, 'Cartucho Relx Pod (Mango)', 50)], [...PROMOTIONS, relx]);
    expect(links()).toEqual(['/product/cartucho-relx-pod-mango-901?battery=bateria-relx-infinity-900']);
    expect(el().querySelector('.finder__option .price__now')?.textContent).toContain('120');
  });

  it('a bad address is ignored', async () => {
    await open('/finder?use=nope&budget=7');
    expect(el().querySelector('.finder__hint')?.textContent).toContain('finder.pickUse');
  });
});
