import { CUSTOM_ELEMENTS_SCHEMA, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { RouterLink, provideRouter } from '@angular/router';
import { TranslateModule, TranslatePipe } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { CartLine } from '../core/cart/cart-storage';
import { CartService } from '../core/cart/cart.service';
import { ORDER_DETAILS_KEY } from '../core/cart/order-details';
import { ORDER_OPENED_KEY } from '../core/cart/whatsapp-send';
import { CatalogChange, CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { groupByModel } from '../core/catalog-data/model-grouping';
import { buildModelViews } from '../core/catalog-data/model-view';
import { Product } from '../core/models/product.model';
import { CartItemInput, priceCart } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { LanguageService, SupportedLang } from '../core/services/language.service';
import { CartPage } from './cart.page';
import { ProductLinkPipe } from '../core/pipes/product-link.pipe';
import { PhotoComponent, PhotoFallbackDirective } from '../shared/ui/photo/photo.component';
import { fakeProductPath, fakeProductSegment } from '../core/catalog-data/testing/fake-product-path';

const product = (id: number, name: string, price: number, stock = 5): Product => ({
  id, name, price, stock, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});

// Prices and promotions of 24 Dec 2026 (spec 09, 4.5), fixed data.
const PRODUCTS = [
  product(35, 'Batería Life Pod Eco I', 145),
  product(36, 'Batería Life Pod Eco II', 185),
  product(37, 'Cartucho Life Pod Eco II 10000 Puffs (Strawberry Watermelon)', 185),
  product(38, 'Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice)', 185),
  product(39, 'Cartucho Life Pod Eco II 10000 Puffs (Banana Custard)', 185),
  product(56, 'Cartucho Life Pod Eco Pro 8000 Puffs (Monster Drink)', 165),
  product(578, 'Batería Life Pod Eco III + Adaptador Eco II', 235),
  product(579, 'Cartucho Life Pod Eco III 20000 Puffs (Strawberry Kiwi)', 235),
  product(617, 'Kit Life Pod Eco III (Blueberry Bubblegum)', 405),
  product(151, 'Maxbar Jupiter By Vapengin 20000 Puffs (Grape Ice/ Watermelon Ice)', 285),
];
const kit = (id: number, name: string, price: number, groups: number[][]): Promotion => ({
  id, name, kind: 'kit', kitPrice: price, mode: null, value: null, start: new Date(0), end: null, active: true, productIds: [],
  groups: groups.map((ids, i) => ({ id: id * 10 + i, name: i === 0 ? 'Bateria' : 'Cartucho', quantity: 1, order: i + 1, productIds: ids })),
});
const PROMOTIONS: Promotion[] = [
  kit(3, 'Life Pod Eco II Kit', 335, [[36], [37, 38, 39]]),
  kit(8, 'Life Pod Kit Eco III + Adaptador Eco II', 435, [[578], [579]]),
  kit(10, 'Kit Life pod Eco I', 265, [[35], [56]]),
  {
    id: 9, name: 'Promo Navideña', kind: 'price', kitPrice: null, mode: 'fixed', value: 199, start: new Date(0),
    end: new Date('2027-01-01T03:59:59Z'), active: true, groups: [], productIds: [151],
  },
];
const NOW = 1_798_100_000_000;

describe('CartPage (spec 09, phase 5)', () => {
  let fixture: ComponentFixture<CartPage>;
  const lines = signal<CartLine[]>([]);
  const status = signal<CatalogStatus>('ready');
  const products = signal<Product[]>(PRODUCTS);
  const promotions = signal<Promotion[]>(PROMOTIONS);
  const promotionsFailed = signal(false);
  const readAt = signal(NOW);
  const lastChange = signal<CatalogChange | null>(null);
  let changeId = 0;
  const lang = signal<SupportedLang>('es');
  let clock: number;
  let retry: jasmine.Spy;
  let open: jasmine.Spy;
  let cart: {
    lines: typeof lines; add: jasmine.Spy; setQuantity: jasmine.Spy; remove: jasmine.Spy; replace: jasmine.Spy; clear: jasmine.Spy;
    restore: jasmine.Spy; markSent: jasmine.Spy; holdWhileSending: jasmine.Spy; dismissExpiredNotice: jasmine.Spy;
    expiredNotice: ReturnType<typeof signal<boolean>>; expiries: ReturnType<typeof signal<number>>;
    totalItemCount$: BehaviorSubject<number>;
  };

  const el = (): HTMLElement => fixture.nativeElement;
  // Only ordinary spaces are joined: "Bs." and the amount keep their no-break space.
  const text = (selector: string) => el().querySelector(selector)?.textContent?.replace(/[ \t\r\n]+/g, ' ').trim();
  const total = () => text('.cart-total__row strong');
  const page = () => fixture.componentInstance;
  const show = (cartLines: [number, number][]) => {
    lines.set(cartLines.map(([productId, quantity]) => ({ productId, quantity })));
    fixture.detectChanges();
  };
  const waitingWindow = () => ({
    document: document.implementation.createHTMLDocument(''),
    location: { replace: jasmine.createSpy('replace') },
    close: jasmine.createSpy('close'),
    opener: {},
  });

  beforeEach(() => {
    lines.set([]);
    status.set('ready');
    products.set(PRODUCTS);
    promotions.set(PROMOTIONS);
    promotionsFailed.set(false);
    readAt.set(NOW);
    lastChange.set(null);
    lang.set('es');
    clock = NOW + 5_000;
    sessionStorage.removeItem(ORDER_DETAILS_KEY);
    sessionStorage.removeItem(ORDER_OPENED_KEY);
    sessionStorage.removeItem('drakarys_battery_dismissed');
    open = spyOn(window, 'open').and.returnValue({ opener: {} } as unknown as Window);
    retry = jasmine.createSpy('retry').and.callFake(() => {
      readAt.set(clock);
      return Promise.resolve();
    });
    cart = {
      lines,
      add: jasmine.createSpy('add').and.callFake((id: number, q: number) => {
        const current = lines().find(l => l.productId === id);
        lines.set(current ? lines().map(l => (l.productId === id ? { ...l, quantity: l.quantity + q } : l)) : [...lines(), { productId: id, quantity: q }]);
        return q;
      }),
      setQuantity: jasmine.createSpy('setQuantity').and.callFake((id: number, q: number) =>
        lines.set(q > 0 ? lines().map(l => (l.productId === id ? { ...l, quantity: q } : l)) : lines().filter(l => l.productId !== id)),
      ),
      // As the real service: the whole line goes, and comes back to its place with "Deshacer".
      remove: jasmine.createSpy('remove').and.callFake((id: number) => {
        const index = lines().findIndex(l => l.productId === id);
        if (index < 0) return null;
        const line = lines()[index];
        lines.set(lines().filter(l => l.productId !== id));
        return { line, index };
      }),
      restore: jasmine.createSpy('restore').and.callFake((removed: { line: CartLine; index: number }, stock: number) => {
        const quantity = Math.min(removed.line.quantity, stock);
        if (quantity <= 0) return 0;
        const next = [...lines()];
        next.splice(removed.index, 0, { productId: removed.line.productId, quantity });
        lines.set(next);
        return quantity;
      }),
      markSent: jasmine.createSpy('markSent'),
      holdWhileSending: jasmine.createSpy('holdWhileSending').and.callFake((work: Promise<unknown>) => work),
      dismissExpiredNotice: jasmine.createSpy('dismissExpiredNotice'),
      expiredNotice: signal(false),
      expiries: signal(0),
      replace: jasmine.createSpy('replace').and.callFake((l: CartLine[]) => lines.set(l)),
      clear: jasmine.createSpy('clear').and.callFake(() => lines.set([])),
      totalItemCount$: new BehaviorSubject(0),
    };
    const catalogPricing = computed(() => ({ prices: null, kits: [], promotions: promotions() }));
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: CartService, useValue: cart },
        { provide: LanguageService, useValue: { lang, textVersion: signal(0), currentLang$: new BehaviorSubject<SupportedLang>('es') } },
        {
          provide: CatalogStore,
          useValue: {
            status,
            products,
            productPath: fakeProductPath(products),
            productSegment: fakeProductSegment(products),
            promotionsFailed,
            readAt,
            lastChange,
            catalogPricing,
            clock: () => clock,
            models: computed(() => buildModelViews(groupByModel(products()), { prices: null, kits: [] }, products())),
            priceItems: (items: readonly CartItemInput[]) => priceCart(items, promotionsFailed() ? [] : promotions(), new Date(NOW)),
            ensureFresh: () => Promise.resolve(),
            retry: (...args: unknown[]) => retry(...args),
          },
        },
      ],
    });
    // Header, footer, store hours and Ionic stay inert: the test checks the cart itself.
    TestBed.overrideComponent(CartPage, { set: { imports: [RouterLink, TranslatePipe, ProductLinkPipe, PhotoComponent, PhotoFallbackDirective], schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    fixture = TestBed.createComponent(CartPage);
  });

  afterEach(() => {
    sessionStorage.removeItem(ORDER_DETAILS_KEY);
    sessionStorage.removeItem(ORDER_OPENED_KEY);
    sessionStorage.removeItem('drakarys_battery_dismissed');
  });

  describe('the 7 totals of spec 09, 4.5, and the Eco I kit, in the cart', () => {
    const cases: [string, [number, number][], string][] = [
      ['1 batería Eco II + 1 cartucho Eco II', [[36, 1], [37, 1]], 'Bs.\u00a0335'],
      ['1 batería Eco II + 2 cartuchos Eco II', [[36, 1], [37, 1], [38, 1]], 'Bs.\u00a0520'],
      ['2 baterías Eco II + 2 cartuchos Eco II', [[36, 2], [37, 1], [38, 1]], 'Bs.\u00a0670'],
      ['3 cartuchos Eco II', [[37, 1], [38, 1], [39, 1]], 'Bs.\u00a0555'],
      ['1 batería Eco III con adaptador + 1 cartucho Eco III', [[578, 1], [579, 1]], 'Bs.\u00a0435'],
      ['1 batería Eco III con adaptador + 1 cartucho Eco II', [[578, 1], [37, 1]], 'Bs.\u00a0420'],
      ['1 Kit Life Pod Eco III sellado', [[617, 1]], 'Bs.\u00a0405'],
      ['Kit Eco I: 145 + 165 − 45', [[35, 1], [56, 1]], 'Bs.\u00a0265'],
    ];
    for (const [label, cartLines, expected] of cases) {
      it(`${label}: ${expected}`, () => {
        show(cartLines);
        expect(total()).toBe(expected);
        expect(page().message()).toContain(`*Total:* ${expected.replace('\u00a0', ' ')}`);
      });
    }

    it('a product without a photo shows its brand in the box, never an empty square', () => {
      show([[36, 1], [151, 1]]);
      const boxes = Array.from(el().querySelectorAll('.cart-line__no-photo')).map(b => b.textContent?.trim());
      expect(boxes).toEqual(['Life Pod', 'Maxbar']);
    });

    it('a photo that fails to load also shows the brand box', () => {
      products.set(PRODUCTS.map(p => (p.id === 36 ? { ...p, imageUrl: 'https://example.invalid/x.webp' } : p)));
      show([[36, 1]]);
      const img = () => el().querySelector<HTMLImageElement>('.cart-line__photo img')!;
      expect(img()).not.toBeNull();
      // It is asked for once more; when that fails too, the brand box stays.
      img().dispatchEvent(new Event('error'));
      fixture.detectChanges();
      expect(img().getAttribute('src')).toContain('retry=');
      img().dispatchEvent(new Event('error'));
      fixture.detectChanges();
      expect(el().querySelector('.cart-line__img')?.classList).toContain('photo--failed');
      expect(text('.cart-line__no-photo')).toBe('Life Pod');
      products.set(PRODUCTS);
    });

    it('the same kit twice: one discount line with (x2)', () => {
      show([[36, 2], [37, 1], [38, 1]]);
      expect(text('.cart-total__discount')).toBe('cart.kitDiscount (x2)−\u00a0Bs.\u00a070');
    });

    it('a product on promotion: its old price crossed out and the promotion price', () => {
      show([[151, 2]]);
      expect(text('.cart-line__was')).toBe('Bs.\u00a0570');
      expect(text('.cart-line__total strong')).toBe('Bs.\u00a0398');
    });
  });

  describe('missing battery', () => {
    it('Eco II cartridge alone: the battery for what the total goes up (Bs. 150)', () => {
      show([[38, 1]]);
      expect(el().querySelectorAll('.cart-battery').length).toBe(1);
      expect(page().missing()[0].extra).toBe(150);
      (el().querySelector('.cart-battery .cart-btn') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(cart.add).toHaveBeenCalledWith(36, 1, 5);
      expect(total()).toBe('Bs.\u00a0335');
      expect(el().querySelector('.cart-battery')).toBeNull();
    });

    it('"Ya la tengo" closes it for this visit', () => {
      show([[38, 1]]);
      (el().querySelector('.cart-battery .cart-link') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el().querySelector('.cart-battery')).toBeNull();
      expect(sessionStorage.getItem('drakarys_battery_dismissed')).toContain('Batería Life Pod Eco II');
    });

    it('not for products without a confirmed battery', () => {
      show([[151, 1]]);
      expect(el().querySelector('.cart-battery')).toBeNull();
    });
  });

  describe('name and delivery', () => {
    it('pickup is marked at first; delivery shows the zone and the cost notice', () => {
      show([[36, 1]]);
      const radios = el().querySelectorAll<HTMLInputElement>('.cart-option input');
      expect(radios[0].checked).toBeTrue();
      expect(el().querySelector('#delivery-cost')).toBeNull();
      radios[1].click();
      fixture.detectChanges();
      expect(text('#delivery-cost')).toBe('cart.form.deliveryCost');
    });

    it('kept only in sessionStorage, never in localStorage', () => {
      show([[36, 1]]);
      page().setName('Carla');
      page().setDelivery('delivery');
      page().setZone('Zona Garcilazo');
      fixture.detectChanges();
      expect(JSON.parse(sessionStorage.getItem(ORDER_DETAILS_KEY)!)).toEqual({ name: 'Carla', delivery: 'delivery', zone: 'Zona Garcilazo', gps: null, locationFrom: null });
      expect(JSON.stringify(localStorage)).not.toContain('Garcilazo');
      expect(page().message()).toContain('*Nombre:* Carla\n*Entrega:* Por delivery, Zona Garcilazo');
    });

    it('the preview is the message that is sent', () => {
      show([[36, 1], [37, 1]]);
      page().setName('*Carla*');
      fixture.detectChanges();
      const shown = Array.from(el().querySelectorAll('.cart-preview__line')).map(l => l.textContent!.replace(/\u00a0/g, ' ').trim());
      const sent = page()
        .message()
        .split('\n')
        .map(l => l.replace(/^\* /, '• ').replace(/\*([^*]+)\*/g, '$1').trim());
      expect(shown).toEqual(sent);
    });

    it('English page: the message stays in Spanish and the page says so', () => {
      lang.set('en');
      show([[36, 1]]);
      expect(text('.cart-preview .cart-field__hint')).toBe('cart.preview.spanish');
      expect(page().message()).toContain('* 1 x Batería Life Pod Eco II: Bs. 185');
    });
  });

  describe('location (only with delivery)', () => {
    const gpsUrl = 'https://www.google.com/maps/search/?api=1&query=-19.047800,-65.259600';
    const link = 'https://maps.app.goo.gl/AbC123';
    let getPosition: jasmine.Spy;
    const answer = (accuracy: number) =>
      getPosition.and.callFake((ok: PositionCallback) => ok({ coords: { latitude: -19.0478, longitude: -65.2596, accuracy } } as GeolocationPosition));
    const withDelivery = () => {
      show([[36, 1]]);
      page().setDelivery('delivery');
      fixture.detectChanges();
    };

    beforeEach(() => {
      getPosition = spyOn(navigator.geolocation, 'getCurrentPosition');
    });

    it('the permission is asked only on "Usar mi ubicación actual"; then "Ubicación agregada" and the line in the message', async () => {
      show([[36, 1]]);
      expect(el().querySelector('.cart-location')).toBeNull();
      page().setDelivery('delivery');
      fixture.detectChanges();
      expect(getPosition).not.toHaveBeenCalled();
      expect(text('.cart-location__use')).toBe('cart.location.use');
      expect(text('#location-hint')).toBe('cart.location.useHint');
      answer(20);
      el().querySelector<HTMLButtonElement>('.cart-location__use')!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(getPosition).toHaveBeenCalledTimes(1);
      expect(text('.cart-location__title')).toBe('cart.location.added');
      const view = el().querySelector<HTMLAnchorElement>('.cart-location__actions a')!;
      expect(view.href).toBe(gpsUrl);
      expect(view.target).toBe('_blank');
      expect(el().querySelector('.cart-location__warning')).toBeNull();
      expect(page().message()).toContain(`*Ubicación:* ${gpsUrl}`);
      expect(text('.cart-preview__bubble')).toContain(`Ubicación: ${gpsUrl}`);
    });

    it('worse than 100 m: it may not be exact, check it on the map', async () => {
      withDelivery();
      answer(250);
      await page().useMyLocation();
      fixture.detectChanges();
      expect(text('.cart-location__added .cart-location__warning')).toBe('cart.location.inaccurate');
      expect(page().inaccurate()).toBe(250);
    });

    it('no permission: the message to type the address, and the order can still be sent', async () => {
      withDelivery();
      getPosition.and.callFake((_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError));
      await page().useMyLocation();
      fixture.detectChanges();
      expect(text('.cart-location__warning')).toBe('cart.location.failed');
      expect(page().message()).not.toContain('Ubicación');
      expect(page().canSend()).toBeTrue();
    });

    it('"Quitar" and "Recojo en la tienda": the location is not sent', async () => {
      withDelivery();
      answer(20);
      await page().useMyLocation();
      page().setDelivery('pickup');
      expect(page().message()).not.toContain('Ubicación');
      page().setDelivery('delivery');
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('.cart-location__actions button')!.click();
      fixture.detectChanges();
      expect(page().message()).not.toContain('Ubicación');
      expect(el().querySelector('.cart-location__use')).not.toBeNull();
    });

    it('a Google Maps link pasted in the zone; with both, the last one set wins', async () => {
      withDelivery();
      page().setZone(`Calle Loa 120 ${link}`);
      expect(page().message()).toContain(`*Entrega:* Por delivery, Calle Loa 120\n*Ubicación:* ${link}`);
      answer(20);
      await page().useMyLocation();
      expect(page().message()).toContain(`*Ubicación:* ${gpsUrl}`);
      page().setZone(`Calle Loa 120 https://maps.app.goo.gl/Other`);
      expect(page().message()).toContain('*Ubicación:* https://maps.app.goo.gl/Other');
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('.cart-location__actions button')!.click();
      expect(page().details().zone).toBe('Calle Loa 120');
      expect(page().message()).toContain(`*Ubicación:* ${gpsUrl}`);
    });

    it('another link is left out and said so', () => {
      withDelivery();
      page().setZone('https://evil.com/x');
      fixture.detectChanges();
      expect(text('.cart-location__note')).toBe('cart.location.otherLink');
      expect(page().message()).not.toContain('evil');
    });

    it('only in sessionStorage: not in localStorage, the address or the console', async () => {
      const log = spyOn(console, 'log');
      withDelivery();
      answer(20);
      await page().useMyLocation();
      fixture.detectChanges();
      expect(JSON.parse(sessionStorage.getItem(ORDER_DETAILS_KEY)!).gps).toEqual({ lat: -19.0478, lng: -65.2596, accuracy: 20 });
      expect(JSON.stringify(localStorage)).not.toContain('19.04');
      expect(location.href).not.toContain('19.04');
      expect(log).not.toHaveBeenCalled();
    });
  });

  describe('sending', () => {
    it('data read less than 1 minute ago: WhatsApp opens directly, and a double tap opens one window', async () => {
      show([[36, 1], [37, 1]]);
      await page().sendOrder();
      await page().sendOrder();
      expect(open).toHaveBeenCalledTimes(1);
      const [url, target] = open.calls.mostRecent().args;
      expect(decodeURIComponent(url)).toContain('*Total:* Bs. 335');
      expect(target).toBe('_blank');
      expect(retry).not.toHaveBeenCalled();
    });

    it('a blocked window is not a sent order: the 2 hours do not start', async () => {
      open.and.returnValue(null);
      show([[36, 1]]);
      await page().sendOrder();
      expect(cart.markSent).not.toHaveBeenCalled();
    });

    it('older data: a waiting window "Abriendo WhatsApp…", the data read again, then WhatsApp', async () => {
      clock = NOW + 120_000;
      const waiting = waitingWindow();
      open.and.returnValue(waiting as unknown as Window);
      show([[36, 1], [37, 1]]);
      await page().sendOrder();
      expect(open.calls.first().args[0]).toBe('');
      expect(waiting.document.body.textContent).toBe('cart.send.opening');
      expect(retry).toHaveBeenCalledTimes(1);
      expect(waiting.location.replace).toHaveBeenCalledTimes(1);
      expect(decodeURIComponent(waiting.location.replace.calls.mostRecent().args[0])).toContain('*Total:* Bs. 335');
      expect(waiting.opener).toBeNull();
    });

    it('a promotion ended meanwhile: the window closes and the cart says so, nothing sent', async () => {
      clock = NOW + 120_000;
      const waiting = waitingWindow();
      open.and.returnValue(waiting as unknown as Window);
      retry.and.callFake(() => {
        promotions.set(PROMOTIONS.filter(p => p.id !== 3));
        readAt.set(clock);
        return Promise.resolve();
      });
      show([[36, 1], [37, 1]]);
      await page().sendOrder();
      fixture.detectChanges();
      expect(waiting.close).toHaveBeenCalled();
      expect(waiting.location.replace).not.toHaveBeenCalled();
      expect(page().sendState()).toBe('changed');
      expect(page().priceNotice()).toEqual({ kind: 'expired', names: 'Life Pod Eco II Kit' });
      expect(total()).toBe('Bs.\u00a0370');
    });

    it('a stock that dropped meanwhile: not sent, the cart is adjusted', async () => {
      clock = NOW + 120_000;
      const waiting = waitingWindow();
      open.and.returnValue(waiting as unknown as Window);
      retry.and.callFake(() => {
        products.set(PRODUCTS.map(p => (p.id === 36 ? { ...p, stock: 1 } : p)));
        readAt.set(clock);
        return Promise.resolve();
      });
      show([[36, 2]]);
      await page().sendOrder();
      expect(waiting.close).toHaveBeenCalled();
      expect(page().sendState()).toBe('changed');
    });

    it('a check slower than 8 seconds: the window closes and "Reintentar" is offered', fakeAsync(() => {
      clock = NOW + 120_000;
      const waiting = waitingWindow();
      open.and.returnValue(waiting as unknown as Window);
      retry.and.returnValue(new Promise(() => undefined));
      show([[36, 1]]);
      void page().sendOrder();
      flushMicrotasks();
      tick(7_999);
      expect(waiting.close).not.toHaveBeenCalled();
      tick(1);
      flushMicrotasks();
      fixture.detectChanges();
      expect(waiting.close).toHaveBeenCalled();
      expect(page().sendState()).toBe('timeout');
      expect(text('.cart-send-status button')).toBe('search.retry');
    }));

    it('a blocked window: "Reintentar" and "Copiar mensaje"', async () => {
      open.and.returnValue(null);
      const writeText = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
      show([[36, 1]]);
      await page().sendOrder();
      fixture.detectChanges();
      expect(page().sendState()).toBe('blocked');
      const buttons = Array.from(el().querySelectorAll('.cart-send-status button')).map(b => b.textContent!.trim());
      expect(buttons).toEqual(['search.retry', 'cart.send.copy']);
      await page().copyMessage();
      expect(writeText).toHaveBeenCalledWith(page().message());
    });

    it('after opening WhatsApp the time of sending is kept (2 hours); "Ya envié mi pedido, vaciar carrito" stays', async () => {
      show([[36, 1]]);
      await page().sendOrder();
      fixture.detectChanges();
      expect(cart.clear).not.toHaveBeenCalled();
      expect(cart.markSent).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem(ORDER_OPENED_KEY)).toBe('1');
      const sent = Array.from(el().querySelectorAll('button')).find(b => b.textContent!.includes('cart.send.sent')) as HTMLButtonElement;
      sent.click();
      fixture.detectChanges();
      expect(cart.clear).toHaveBeenCalled();
      expect(text('.cart-empty h1')).toBe('cart.empty.title');
    });

    it('the address with the message is never written to the console', async () => {
      const calls: unknown[][] = [];
      for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) spyOn(console, level).and.callFake((...a: unknown[]) => calls.push(a));
      show([[36, 1]]);
      await page().sendOrder();
      expect(JSON.stringify(calls)).not.toContain('wa.me');
    });

    it('English page: the notice names the product in English', () => {
      lang.set('en');
      show([[36, 1]]);
      const page = fixture.componentInstance;
      const spy = spyOn(page, 't').and.callThrough();
      page.noticeText({ kind: 'soldOut', name: 'Cartucho Life Pod Eco II 10000 Puffs (Love 66)' } as never);
      const name = String((spy.calls.mostRecent().args[1] as { name: string }).name);
      expect(name).toContain('Cartridge');
      expect(name).not.toContain('Cartucho');
    });

    it('a sold-out product blocks sending', () => {
      products.set(PRODUCTS.map(p => (p.id === 37 ? { ...p, stock: 0 } : p)));
      show([[36, 1], [37, 1]]);
      expect((el().querySelector('.cart-total .cart-btn--primary') as HTMLButtonElement).disabled).toBeTrue();
      expect(text('.cart-total .cart-notice')).toBe('cart.removeSoldOut');
    });

    it('promotions that could not be read: "Total sin promociones, por confirmar", and it can be sent', async () => {
      promotionsFailed.set(true);
      show([[36, 1], [37, 1]]);
      expect(text('.cart-total__row span')).toBe('cart.totalWithoutPromotions');
      expect(total()).toBe('Bs.\u00a0370');
      await page().sendOrder();
      expect(decodeURIComponent(open.calls.mostRecent().args[0])).toContain('*Total sin promociones, por confirmar:* Bs. 370');
    });
  });

  describe('removing a product (spec 09, 9.82)', () => {
    const removeButtons = () => Array.from(el().querySelectorAll<HTMLButtonElement>('.cart-line__remove'));
    const undoText = () => text('.cart-undo-region');
    const undoButton = () => el().querySelector<HTMLButtonElement>('.cart-undo__btn');
    // The toast lives outside ion-content: the fixture root holds both.
    const lineIds = () => lines().map(l => [l.productId, l.quantity]);
    /** The element the page gives the focus to (independent of the window focus in the test run). */
    let focused: HTMLElement | null;
    beforeEach(() => {
      focused = null;
      const native = HTMLElement.prototype.focus;
      spyOn(HTMLElement.prototype, 'focus').and.callFake(function (this: HTMLElement, options?: FocusOptions) {
        focused = this;
        native.call(this, options);
      });
    });


    it('a trash button next to the quantity, named "Eliminar [producto]", apart from − and +', () => {
      show([[36, 1], [37, 1]]);
      const buttons = removeButtons();
      expect(buttons.length).toBe(2);
      expect(buttons[0].getAttribute('aria-label')).toBe('cart.removeNamed');
      expect(buttons[0].closest('.cart-qty')).toBeNull();
      expect(buttons[0].querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      const spy = spyOn(page(), 't').and.callThrough();
      page().removeLabel(page().items()[0]);
      expect(spy).toHaveBeenCalledWith('cart.removeNamed', { name: 'Batería Life Pod Eco II' });
    });

    for (const quantity of [1, 5]) {
      it(`one tap removes the whole product with ${quantity} unit(s), without asking; "Deshacer" brings back ${quantity}`, fakeAsync(() => {
        show([[36, 1], [151, quantity], [37, 1]]);
        removeButtons()[1].click();
        fixture.detectChanges();
        expect(lineIds()).toEqual([[36, 1], [37, 1]]);
        expect(undoText()).toContain('cart.undo.removed');
        undoButton()!.click();
        fixture.detectChanges();
        expect(lineIds()).toEqual([[36, 1], [151, quantity], [37, 1]]);
        expect(undoButton()).toBeNull();
        expect(undoText()).toBe('cart.undo.restored');
        tick(10);
        expect(focused?.getAttribute('data-remove')).toBe('151');
      }));
    }

    it('"Deshacer" respects the current stock', fakeAsync(() => {
      show([[151, 5]]);
      removeButtons()[0].click();
      products.set(PRODUCTS.map(p => (p.id === 151 ? { ...p, stock: 2 } : p)));
      fixture.detectChanges();
      undoButton()!.click();
      fixture.detectChanges();
      expect(lineIds()).toEqual([[151, 2]]);
      tick(10);
    }));

    it('"Deshacer" with no stock left: it says so and adds nothing', fakeAsync(() => {
      show([[151, 1]]);
      removeButtons()[0].click();
      products.set(PRODUCTS.map(p => (p.id === 151 ? { ...p, stock: 0 } : p)));
      fixture.detectChanges();
      undoButton()!.click();
      fixture.detectChanges();
      expect(lineIds()).toEqual([]);
      expect(undoText()).toBe('cart.noMoreStock');
      tick(6_000);
      fixture.detectChanges();
    }));

    it('"Producto eliminado" goes after about 6 seconds', fakeAsync(() => {
      show([[36, 1], [37, 1]]);
      removeButtons()[0].click();
      fixture.detectChanges();
      tick(5_900);
      fixture.detectChanges();
      expect(undoButton()).not.toBeNull();
      tick(200);
      fixture.detectChanges();
      expect(undoButton()).toBeNull();
      expect(lineIds()).toEqual([[37, 1]]);
    }));

    it('never goes away under the keyboard focus: it waits for the focus to leave', fakeAsync(() => {
      show([[36, 1], [37, 1]]);
      document.body.appendChild(el());
      removeButtons()[0].click();
      fixture.detectChanges();
      tick(10);
      undoButton()!.focus();
      tick(6_100);
      fixture.detectChanges();
      expect(undoButton()).not.toBeNull();
      undoButton()!.blur();
      fixture.detectChanges();
      expect(undoButton()).toBeNull();
      el().remove();
    }));

    it('the focus goes to the next product, or the previous one when it was the last', fakeAsync(() => {
      show([[36, 1], [37, 1], [38, 1]]);
      document.body.appendChild(el());
      removeButtons()[1].click();
      fixture.detectChanges();
      tick(10);
      expect(focused?.getAttribute('data-remove')).toBe('38');
      removeButtons()[1].click();
      fixture.detectChanges();
      tick(10);
      expect(focused?.getAttribute('data-remove')).toBe('36');
      el().remove();
      tick(6_000);
    }));

    it('the last product: the empty cart, and the focus on "Deshacer"', fakeAsync(() => {
      show([[36, 3]]);
      document.body.appendChild(el());
      removeButtons()[0].click();
      fixture.detectChanges();
      tick(10);
      expect(text('.cart-empty h1')).toBe('cart.empty.title');
      expect(focused).toBe(undoButton());
      undoButton()!.click();
      fixture.detectChanges();
      expect(lineIds()).toEqual([[36, 3]]);
      tick(10);
      el().remove();
    }));

    it('a piece of a kit: the kit discount goes and the battery notice comes back at once', fakeAsync(() => {
      show([[36, 1], [37, 1]]);
      expect(total()).toBe('Bs. 335');
      expect(el().querySelector('.cart-battery')).toBeNull();
      removeButtons()[0].click();
      fixture.detectChanges();
      expect(total()).toBe('Bs. 185');
      expect(el().querySelector('.cart-total__discount')).toBeNull();
      expect(el().querySelector('.cart-battery')).not.toBeNull();
      expect(page().message()).not.toContain('Batería');
      expect(page().message()).toContain('*Total:* Bs. 185');
      undoButton()!.click();
      fixture.detectChanges();
      expect(total()).toBe('Bs. 335');
      tick(10);
    }));

    it('"−" at 1 removes it too, with "Deshacer"', fakeAsync(() => {
      show([[36, 1], [37, 2]]);
      (el().querySelector('.cart-qty__btn') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(lineIds()).toEqual([[37, 2]]);
      expect(undoButton()).not.toBeNull();
      tick(6_100);
    }));

    it('the toast is announced: a polite live region that is always there', () => {
      show([[36, 1]]);
      const region = el().querySelector('.cart-undo-region')!;
      expect(region.getAttribute('aria-live')).toBe('polite');
      expect(region.getAttribute('role')).toBe('status');
    });
  });

  describe('emptied because of the time (spec 09, 9.82)', () => {
    it('shows "Vaciamos tu carrito…" with "Ver el catálogo", and clears name and delivery', () => {
      show([[36, 1]]);
      page().setName('Ana');
      page().setDelivery('delivery');
      fixture.detectChanges();
      lines.set([]);
      cart.expiredNotice.set(true);
      cart.expiries.set(1);
      fixture.detectChanges();
      expect(text('.cart-empty__expired')).toBe('cart.expired');
      expect(el().querySelector('.cart-empty a')?.getAttribute('href')).toBe('/catalog');
      expect(page().details().name).toBe('');
      expect(page().details().delivery).toBe('pickup');
      expect(sessionStorage.getItem(ORDER_DETAILS_KEY)).toBeNull();
    });

    it('shown once: leaving the cart forgets it', () => {
      show([]);
      page().ionViewDidLeave();
      expect(cart.dismissExpiredNotice).toHaveBeenCalled();
    });

    it('never in the middle of sending: the check runs inside holdWhileSending', async () => {
      readAt.set(NOW - 120_000);
      open.and.returnValue(waitingWindow() as unknown as Window);
      show([[36, 1]]);
      await page().sendOrder();
      expect(cart.holdWhileSending).toHaveBeenCalledTimes(1);
    });
  });

  describe('changes made in the app while the cart is open (spec 09, 9.85)', () => {
    /** What the live reading does: new data, and the change with what was shown before. */
    const liveChange = (mutate: () => void) => {
      const before = { products: products(), pricing: { prices: null, kits: [], promotions: promotions() }, promotionsFailed: promotionsFailed() };
      mutate();
      lastChange.set({ id: ++changeId, before });
      fixture.detectChanges();
    };

    it('a new price: the total changes by itself and the existing notice says so', () => {
      show([[37, 1]]);
      expect(total()).toBe('Bs.\u00a0185');
      liveChange(() => products.set(PRODUCTS.map(p => (p.id === 37 ? { ...p, price: 200 } : p))));
      expect(total()).toBe('Bs.\u00a0200');
      expect(page().priceNotice()).toEqual({ kind: 'priceChanged' });
      expect(page().message()).toContain('*Total:* Bs. 200');
      expect(el().querySelectorAll('[role="status"]').length).toBeGreaterThan(0);
    });

    it('a promotion the cart uses ends: its name and the new total', () => {
      show([[36, 1], [37, 1]]);
      liveChange(() => promotions.set(PROMOTIONS.filter(p => p.id !== 3)));
      expect(page().priceNotice()).toEqual({ kind: 'expired', names: 'Life Pod Eco II Kit' });
      expect(total()).toBe('Bs.\u00a0370');
    });

    it('a change that does not touch this cart shows nothing', () => {
      show([[36, 1], [37, 1]]);
      liveChange(() => products.set(PRODUCTS.map(p => (p.id === 579 ? { ...p, price: 999 } : p))));
      expect(page().priceNotice()).toBeNull();
      expect(page().notices()).toEqual([]);
      expect(total()).toBe('Bs.\u00a0335');
    });

    it('the stock runs out: the existing notice, and it cannot be sent', () => {
      show([[37, 1], [36, 1]]);
      liveChange(() => products.set(PRODUCTS.map(p => (p.id === 37 ? { ...p, stock: 0 } : p))));
      expect(page().hasSoldOut()).toBeTrue();
      expect(page().canSend()).toBeFalse();
    });

    it('a stock below the quantity: lowered with the existing notice', () => {
      show([[36, 3]]);
      liveChange(() => products.set(PRODUCTS.map(p => (p.id === 36 ? { ...p, stock: 1 } : p))));
      expect(cart.replace).toHaveBeenCalled();
      expect(lines()).toEqual([{ productId: 36, quantity: 1 }]);
      expect(page().notices().length).toBe(1);
    });

    it('a change during a send does not interrupt it: the send check compares once', async () => {
      clock = NOW + 120_000;
      const waiting = waitingWindow();
      open.and.returnValue(waiting as unknown as Window);
      let finish!: () => void;
      retry.and.callFake(() => new Promise<void>(resolve => (finish = () => { readAt.set(clock); resolve(); })));
      show([[37, 1]]);
      const sending = page().sendOrder();
      expect(page().sendState()).toBe('checking');
      liveChange(() => products.set(PRODUCTS.map(p => (p.id === 37 ? { ...p, price: 200 } : p))));
      expect(page().priceNotice()).toBeNull(); // nothing jumps in the middle
      finish();
      await sending;
      fixture.detectChanges();
      expect(cart.holdWhileSending).toHaveBeenCalledTimes(1);
      expect(waiting.close).toHaveBeenCalled(); // the total changed: nothing is sent with the old one
      expect(page().sendState()).toBe('changed');
    });

    it('a change from before the cart opened is not announced', () => {
      lastChange.set({ id: 99, before: { products: [], pricing: { prices: null, kits: [] }, promotionsFailed: false } });
      fixture = TestBed.createComponent(CartPage);
      show([[37, 1]]);
      expect(fixture.componentInstance.priceNotice()).toBeNull();
    });
  });

  describe('states', () => {
    it('empty cart: catalog and promotions', () => {
      show([]);
      expect(text('.cart-empty h1')).toBe('cart.empty.title');
      expect(Array.from(el().querySelectorAll('.cart-empty a')).map(a => a.getAttribute('href'))).toEqual(['/catalog', '/promotions']);
    });

    it('the catalog could not be read: the cart is kept and "Reintentar" is offered', () => {
      status.set('error');
      show([[36, 1]]);
      expect(text('.cart-notice p')).toBe('cart.loadError');
      expect(cart.replace).not.toHaveBeenCalled();
    });

    it('a product no longer active is removed and a quantity above the stock lowered, with a notice', () => {
      products.set(PRODUCTS.filter(p => p.id !== 39).map(p => (p.id === 36 ? { ...p, stock: 1 } : p)));
      show([[36, 3], [39, 1]]);
      fixture.detectChanges();
      expect(cart.replace).toHaveBeenCalledWith([{ productId: 36, quantity: 1 }]);
      expect(el().querySelectorAll('.cart-notice').length).toBe(2);
    });
  });
});
