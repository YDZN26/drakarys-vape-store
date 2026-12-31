import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CategoryService } from '../catalog/services/category.service';
import { CartService } from '../core/cart/cart.service';
import { CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { NOW, PRODUCTS, PROMOTIONS, catalogOf, product } from '../core/catalog-data/testing/phase6.fixture';
import { Promotion } from '../core/pricing/promotion.model';
import { StoreHoursService } from '../core/store-hours/store-hours.service';
import { PromotionsPage } from './promotions.page';
import { fakeProductPath, fakeProductSegment } from '../core/catalog-data/testing/fake-product-path';

@Component({ selector: 'app-stub', template: 'stub' })
class StubComponent {}

const RELX: Promotion = {
  id: 99, name: 'Kit Relx inventado', kind: 'kit', kitPrice: 200, mode: null, value: null, start: new Date('2026-12-01T00:00:00Z'),
  end: null, active: true, productIds: [],
  groups: [
    { id: 991, name: 'Batería Relx', quantity: 1, order: 1, productIds: [900] },
    { id: 992, name: 'Cartucho Relx', quantity: 1, order: 2, productIds: [901] },
  ],
};
const RELX_PRODUCTS = [product(900, 'Batería Relx Infinity', 150), product(901, 'Cartucho Relx Pod 1500 Puffs (Mango)', 90)];

describe('PromotionsPage', () => {
  /** The data as the store has it; a test changes it as a live reading would (9.85). */
  const data = signal(catalogOf());
  const status = signal<CatalogStatus>('ready');
  const promotionsFailed = signal(false);
  let harness: RouterTestingHarness;
  const el = (): HTMLElement => harness.routeNativeElement!;
  const texts = (selector: string) => Array.from(el().querySelectorAll(selector)).map(n => n.textContent?.replace(/\s+/g, ' ').trim());

  async function open(products = PRODUCTS, promotions: Promotion[] = PROMOTIONS) {
    const catalog = catalogOf(products, promotions);
    data.set(catalog);
    status.set('ready');
    promotionsFailed.set(false);
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'promotions', component: PromotionsPage },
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
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
        { provide: StoreHoursService, useValue: { open: signal(true) } },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/promotions');
    harness.detectChanges();
  }

  it('three sections: kits, limited time, more offers, and the note', async () => {
    await open();
    expect(texts('.promos__h2')).toEqual(['promotions.kitsTitle', 'home.strip.title', 'promotions.othersTitle']);
    expect(el().querySelector('.promos__note')?.textContent).toContain('promotions.note');
  });

  it('a kit made up in the app shows up, with "Elegir sabor" on its cartridge and battery', async () => {
    await open([...PRODUCTS, ...RELX_PRODUCTS], [...PROMOTIONS, RELX]);
    expect(texts('.kit-offer__name')).toContain('Kit Relx inventado');
    const card = Array.from(el().querySelectorAll('app-kit-offer-card')).find(c => c.textContent?.includes('Kit Relx inventado'))!;
    expect(card.querySelector('a')?.getAttribute('href')).toBe('/product/cartucho-relx-pod-1500-puffs-mango-901?battery=bateria-relx-infinity-900');
    expect(card.querySelector('.price__now')?.textContent).toContain('200');
    expect(card.querySelector('.price__was')?.textContent).toContain('240');
  });

  it('a dated offer carries the same "until" tag as the card and the product page', async () => {
    await open();
    const timed = el().querySelectorAll('#promos-timed ~ ul app-price-offer-card');
    expect(timed.length).toBe(1);
    expect(timed[0].querySelector('a')?.getAttribute('href')).toBe('/product/maxbar-jupiter-by-vapengin-20000-puffs-grape-ice-sakura-grape-ice-147');
    expect(timed[0].querySelector('.price-offer__tag')?.textContent).toContain('offer.until');
  });

  it('changes made in the app show by themselves: a promotion that ends leaves, a new price shows (9.85)', async () => {
    await open([...PRODUCTS, ...RELX_PRODUCTS], [...PROMOTIONS, RELX]);
    expect(texts('.kit-offer__name')).toContain('Kit Relx inventado');
    data.set(catalogOf([...PRODUCTS, ...RELX_PRODUCTS], [...PROMOTIONS, { ...RELX, kitPrice: 180 }]));
    harness.detectChanges();
    const card = () => Array.from(el().querySelectorAll('app-kit-offer-card')).find(c => c.textContent?.includes('Kit Relx inventado'));
    expect(card()?.querySelector('.price__now')?.textContent).toContain('180');
    data.set(catalogOf(PRODUCTS, PROMOTIONS));
    harness.detectChanges();
    expect(card()).toBeUndefined();
  });

  it('without promotions: an empty message and no note', async () => {
    await open(PRODUCTS, []);
    expect(el().querySelector('.promos__state')?.textContent).toContain('promotions.empty');
    expect(el().querySelector('.promos__note')).toBeNull();
  });

  it('promotions could not be read: message and Reintentar, no list', async () => {
    await open();
    promotionsFailed.set(true);
    harness.detectChanges();
    expect(el().querySelector('.promos__state')?.textContent).toContain('promotions.failed');
    expect(el().querySelector('app-kit-offer-card')).toBeNull();
    (el().querySelector('.promos__state button') as HTMLButtonElement).click();
    expect(TestBed.inject(CatalogStore).retry).toHaveBeenCalled();
  });

  it('own title', async () => {
    await open();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', { meta: { promotions: { title: 'Promociones ES', description: 'd' } } });
    translate.use('es');
    harness.detectChanges();
    expect(TestBed.inject(Title).getTitle()).toBe('Promociones ES');
  });
});
