import { Meta } from '@angular/platform-browser';
import { Location } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, RouterLink, convertToParamMap, provideRouter } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { TranslateModule, TranslatePipe } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { CartLine } from '../core/cart/cart-storage';
import { CartService } from '../core/cart/cart.service';
import { CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { groupByModel } from '../core/catalog-data/model-grouping';
import { ModelPricing, buildModelViews } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { ProductNamePipe } from '../core/pipes/product-name.pipe';
import { CartItemInput, priceCart } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { LanguageService, SupportedLang } from '../core/services/language.service';
import { PriceComponent } from '../shared/ui/price/price.component';
import { NotFoundContentComponent } from '../not-found/not-found-content.component';
import { ProductPage } from './product.page';

const p = (id: number, name: string, price: number, stock = 5, categoryId = 23): Product => ({
  id, name, price, stock, isActive: true, categoryId, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});

const KIT: Promotion = {
  id: 3, name: 'Life Pod Eco II Kit', kind: 'kit', kitPrice: 335, mode: null, value: null, start: new Date(0), end: null, active: true,
  productIds: [],
  groups: [
    { id: 5, name: 'Bateria Life Pod Eco II', quantity: 1, order: 1, productIds: [36] },
    { id: 6, name: 'Cartucho Life Pod Eco II 10000 Puffs', quantity: 1, order: 2, productIds: [37, 38, 39] },
  ],
};
const NAVIDAD: Promotion = {
  id: 9, name: 'Promo Navideña', kind: 'price', kitPrice: null, mode: 'fixed', value: 199, start: new Date(0),
  end: new Date('2027-01-01T03:59:59Z'), active: true, groups: [], productIds: [147],
};

const CATALOG = [
  p(36, 'Batería Life Pod Eco II', 185),
  p(37, 'Cartucho Life Pod Eco II 10000 Puffs (Strawberry Watermelon)', 185, 0),
  p(38, 'Cartucho Life Pod Eco II 10000 Puffs (Watermelon Ice)', 185, 2),
  p(39, 'Cartucho Life Pod Eco II 10000 Puffs (Miami Mint)', 185),
  p(147, 'Maxbar Jupiter By Vapengin 20000 Puffs (Grape Ice/Sakura Grape Ice)', 285),
  p(250, 'Smok Pen V2 Kit (Rojo)', 265, 1, 1),
  p(254, 'Smok Pen V2 Kit (Azul)', 265, 1, 1),
  p(60, 'Life Pod SK (Tropical)', 225, 0, 2),
];

describe('ProductPage', () => {
  let fixture: ComponentFixture<ProductPage>;
  const lang = signal<SupportedLang>('es');
  const status = signal<CatalogStatus>('ready');
  const promotionsFailed = signal(false);
  const lines = signal<CartLine[]>([]);
  let cart: { lines: typeof lines; add: jasmine.Spy; quantityOf: (id: number) => number; totalItemCount$: BehaviorSubject<number> };
  let location: jasmine.SpyObj<Location>;
  let open: jasmine.Spy;

  const el = (): HTMLElement => fixture.nativeElement;
  const textOf = (selector: string) => el().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  const render = (id: number) => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: convertToParamMap({ id: String(id) }) } } });
    fixture = TestBed.createComponent(ProductPage);
    fixture.detectChanges();
  };

  beforeEach(() => {
    lang.set('es');
    status.set('ready');
    promotionsFailed.set(false);
    lines.set([]);
    open = spyOn(window, 'open');
    cart = {
      lines,
      add: jasmine.createSpy('add').and.callFake((id: number, q: number) => q),
      quantityOf: (id: number) => lines().find(l => l.productId === id)?.quantity ?? 0,
      totalItemCount$: new BehaviorSubject(0),
    };
    location = jasmine.createSpyObj('Location', ['replaceState', 'back', 'path']);
    const pricing = computed<ModelPricing>(() =>
      promotionsFailed()
        ? { prices: null, kits: [], promotions: [] }
        : {
            prices: new Map(CATALOG.map(x => [x.id, x.id === 147 ? { price: 199, listPrice: 285, promotionId: 9 } : { price: x.price, listPrice: x.price, promotionId: null }])),
            kits: [KIT],
            promotions: [KIT, NAVIDAD],
          },
    );
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {} },
        { provide: Location, useValue: location },
        { provide: CartService, useValue: cart },
        { provide: ToastController, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve() }) } },
        { provide: LanguageService, useValue: { lang, textVersion: signal(0), currentLang$: new BehaviorSubject<SupportedLang>('es') } },
        {
          provide: CatalogStore,
          useValue: {
            status,
            promotionsFailed,
            products: signal(CATALOG),
            catalogPricing: pricing,
            models: computed(() => buildModelViews(groupByModel(CATALOG), pricing(), CATALOG)),
            priceItems: (items: readonly CartItemInput[]) => priceCart(items, promotionsFailed() ? [] : [KIT, NAVIDAD]),
            ensureFresh: () => Promise.resolve(),
            retry: jasmine.createSpy('retry'),
          },
        },
      ],
    });
    // Header, footer and Ionic stay inert here: the test checks the page itself.
    TestBed.overrideComponent(ProductPage, {
      set: { imports: [RouterLink, TranslatePipe, ProductNamePipe, PriceComponent, NotFoundContentComponent], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
  });

  it('opens the model with the variant of the address chosen', () => {
    render(38);
    expect(textOf('.product__title')).toBe('Cartucho Life Pod Eco II 10000 Puffs');
    expect(el().querySelector('.product__variant[aria-pressed="true"] .product__variant-name')?.textContent).toBe('Watermelon Ice');
    // Spanish page: the Spanish words under an English flavor.
    expect(el().querySelector('.product__variant[aria-pressed="true"] .product__variant-es')?.textContent).toBe('Sandía · Helado');
  });

  it('choosing another variant replaces the address without a new history entry', () => {
    render(38);
    const other = Array.from(el().querySelectorAll('.product__variant')).find(b => /Miami Mint/.test(b.textContent ?? '')) as HTMLButtonElement;
    other.click();
    fixture.detectChanges();
    expect(location.replaceState).toHaveBeenCalledWith('/product/39');
    expect(el().querySelector('.product__variant[aria-pressed="true"] .product__variant-name')?.textContent).toBe('Miami Mint');
  });

  it('available variants first; the sold-out ones are marked and cannot be added', () => {
    render(37);
    expect(textOf('.product__variant:last-child .product__variant-out')).toBe('catalog.soldOut');
    expect(el().querySelector('.product__add')).toBeNull();
    (el().querySelector('.product__sold-out button') as HTMLButtonElement).click();
    expect(decodeURIComponent(open.calls.mostRecent().args[0])).toContain('Hola Drakarys, ¿cuándo llega Cartucho Life Pod Eco II 10000 Puffs (Strawberry Watermelon)?');
  });

  it('offers the battery with the kit price, and adds one battery with several cartridges', async () => {
    render(38);
    expect(fixture.componentInstance.batteryOffer()).toEqual(jasmine.objectContaining({ total: 335, savings: 35 }));
    expect(textOf('.product__offers')).toContain('product.andSave');
    (el().querySelectorAll('.product__offer input')[1] as HTMLInputElement).click();
    (el().querySelectorAll('.product__qty-btn')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selection()!.total).toBe(520);
    await fixture.componentInstance.add();
    expect(cart.add.calls.allArgs()).toEqual([[38, 2, 2], [36, 1, 5]]);
  });

  it('never above the stock: it says so without showing the number', () => {
    render(38);
    const more = el().querySelectorAll('.product__qty-btn')[1] as HTMLButtonElement;
    more.click();
    more.click();
    fixture.detectChanges();
    expect(textOf('.product__qty-value')).toBe('2');
    expect(textOf('.product__limit')).toBe('cart.noMoreStock');
  });

  it('cartridge with a confirmed battery: asks if the customer has it, with the battery name, total and saving', () => {
    render(38);
    expect(textOf('.product__offers legend')).toBe('product.haveBattery');
    expect(textOf('.product__offers-hint')).toBe('product.haveBatteryHint');
    const options = Array.from(el().querySelectorAll('.product__offer')).map(o => o.textContent!.replace(/\s+/g, ' ').trim());
    expect(options[0]).toBe('product.onlyCartridge');
    expect(options[1]).toMatch(/^product\.addTheBattery\s*Batería Life Pod Eco II product\.togetherPay product\.andSave$/);
  });

  it('no battery question on a product without a confirmed battery', () => {
    render(147);
    expect(el().querySelector('.product__offers')).toBeNull();
  });

  it('no battery question on the battery page', () => {
    render(36);
    expect(el().querySelector('.product__offers')).toBeNull();
  });

  it('a battery already in the cart is not offered again', () => {
    lines.set([{ productId: 36, quantity: 1 }]);
    render(38);
    expect(textOf('.product__battery-in-cart')).toBe('product.batteryInCart');
    expect(el().querySelector('.product__offers')).toBeNull();
  });

  it('promotion price with the old one crossed out and its end in Bolivia time', () => {
    render(147);
    expect(textOf('.price__was')).toContain('285');
    expect(textOf('.product__until')).toBe('offer.until');
  });

  it('if the promotions failed: list prices, the notice and no kit offer', () => {
    promotionsFailed.set(true);
    render(38);
    expect(el().querySelector('.product-notice')).not.toBeNull();
    expect(el().querySelector('.product__offers')).toBeNull();
  });

  it('colors with their swatch; refillables say they need e-liquid', () => {
    render(250);
    expect(el().querySelectorAll('.product__swatch').length).toBe(2);
    expect(textOf('.product__block--notice')).toBe('Para usarlo necesitas esencia. No viene con líquido.');
  });

  it('a whole model sold out: notice and WhatsApp', () => {
    render(60);
    expect(textOf('.product__sold-out p')).toBe('product.allSoldOut');
  });

  it('a product that does not exist: the "page not found" design, with its own texts and noindex', () => {
    render(9999);
    expect(textOf('.not-found h1')).toBe('product.notFound');
    expect(textOf('.not-found p')).toBe('product.notFoundText');
    expect(el().querySelector('.not-found a')?.getAttribute('href')).toBe('/home');
    expect(el().querySelector('.not-found button')).not.toBeNull();
    expect(TestBed.inject(Meta).getTag('name="robots"')?.content).toBe('noindex');
  });

  it('English: translated names and no Spanish line', () => {
    lang.set('en');
    render(36);
    expect(textOf('.product__title')).toBe('Life Pod Eco II Battery');
    expect(textOf('.product__content')).toContain('Comes with the adapter ring to use Eco Pro 8,000-puff cartridges.');
    expect(el().querySelector('.product__variant-es')).toBeNull();
  });

  it('confirmed content only, never ml', () => {
    render(38);
    expect(textOf('.product__specs')).toContain('5%');
    expect(el().textContent).not.toMatch(/\d\s*ml/i);
    expect(textOf('.product__content')).toContain('Con la batería Eco II. También con la batería Eco III, usando el adaptador.');
  });
});
