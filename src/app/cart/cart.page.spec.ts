import { CommonModule } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { CartLine } from '../core/cart/cart-storage';
import { CartService } from '../core/cart/cart.service';
import { CatalogStatus, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { ProductNamePipe } from '../core/pipes/product-name.pipe';
import { Product } from '../core/models/product.model';
import { CartItemInput, CartPricing, priceCart } from '../core/pricing/pricing-engine';
import { Promotion } from '../core/pricing/promotion.model';
import { PricingService } from '../core/pricing/pricing.service';
import { CartPage } from './cart.page';

const product = (id: number, name: string, price: number, stock = 5): Product => ({
  id, name, price, stock, isActive: true, categoryId: 23, description: null, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});

// Prices and promotions of 23–24 Dec 2026 (spec 09, 4.5), as in the pricing tests.
const PRODUCTS = [
  product(36, 'Batería Life Pod Eco II', 185),
  product(37, 'Cartucho Life Pod Eco II 10000 Puffs (Strawberry Watermelon)', 185),
  product(38, 'Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice)', 185),
  product(39, 'Cartucho Life Pod Eco II 10000 Puffs (Banana Custard)', 185),
  product(578, 'Batería Life Pod Eco III + Adaptador Eco II', 235),
  product(579, 'Cartucho Life Pod Eco III 20000 Puffs (Strawberry Kiwi)', 235),
  product(617, 'Kit Life Pod Eco III (Blueberry Bubblegum)', 405),
];
const kit = (id: number, name: string, price: number, groups: number[][]): Promotion => ({
  id, name, kind: 'kit', kitPrice: price, mode: null, value: null, start: new Date(0), end: null, active: true, productIds: [],
  groups: groups.map((ids, i) => ({ id: id * 10 + i, name: i === 0 ? 'Bateria' : 'Cartucho', quantity: 1, order: i + 1, productIds: ids })),
});
const PROMOTIONS = [
  kit(3, 'Life Pod Eco II Kit', 335, [[36], [37, 38, 39]]),
  kit(8, 'Life Pod Kit Eco III + Adaptador Eco II', 435, [[578], [579]]),
];

describe('CartPage', () => {
  let fixture: ComponentFixture<CartPage>;
  const lines = signal<CartLine[]>([]);
  const status = signal<CatalogStatus>('ready');
  const products = signal<Product[]>(PRODUCTS);
  let priceCart$: (items: readonly CartItemInput[]) => Observable<CartPricing>;
  let cart: { lines: typeof lines; add: jasmine.Spy; setQuantity: jasmine.Spy; remove: jasmine.Spy; replace: jasmine.Spy; totalItemCount$: Observable<number> };

  const el = (): HTMLElement => fixture.nativeElement;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  };
  const total = () => el().querySelector('.total-value')?.textContent?.replace(/\s+/g, ' ').trim();

  beforeEach(async () => {
    lines.set([]);
    status.set('ready');
    products.set(PRODUCTS);
    priceCart$ = items => of(priceCart(items, PROMOTIONS));
    cart = {
      lines,
      add: jasmine.createSpy('add').and.returnValue(1),
      setQuantity: jasmine.createSpy('setQuantity'),
      remove: jasmine.createSpy('remove'),
      replace: jasmine.createSpy('replace').and.callFake((l: CartLine[]) => lines.set(l)),
      totalItemCount$: new BehaviorSubject(0),
    };
    await TestBed.configureTestingModule({
      declarations: [CartPage],
      // Ionic elements stay inert here: the test checks the cart logic and texts.
      imports: [CommonModule, TranslateModule.forRoot(), ProductNamePipe],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        provideRouter([]),
        { provide: ToastController, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve() }) } },
        { provide: CartService, useValue: cart },
        { provide: CatalogStore, useValue: { status, products, ensureFresh: () => Promise.resolve(), retry: jasmine.createSpy('retry') } },
        { provide: PricingService, useValue: { priceCart: (items: readonly CartItemInput[]) => priceCart$(items) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CartPage);
  });

  describe('the 7 totals of spec 09, 4.5, in the cart', () => {
    const cases: [string, CartLine[], string][] = [
      ['1 batería Eco II + 1 cartucho Eco II', [{ productId: 36, quantity: 1 }, { productId: 37, quantity: 1 }], 'Bs. 335.00'],
      ['1 batería Eco II + 2 cartuchos Eco II', [{ productId: 36, quantity: 1 }, { productId: 37, quantity: 1 }, { productId: 38, quantity: 1 }], 'Bs. 520.00'],
      ['2 baterías Eco II + 2 cartuchos Eco II', [{ productId: 36, quantity: 2 }, { productId: 37, quantity: 1 }, { productId: 38, quantity: 1 }], 'Bs. 670.00'],
      ['3 cartuchos Eco II', [{ productId: 37, quantity: 1 }, { productId: 38, quantity: 1 }, { productId: 39, quantity: 1 }], 'Bs. 555.00'],
      ['1 batería Eco III con adaptador + 1 cartucho Eco III', [{ productId: 578, quantity: 1 }, { productId: 579, quantity: 1 }], 'Bs. 435.00'],
      ['1 batería Eco III con adaptador + 1 cartucho Eco II', [{ productId: 578, quantity: 1 }, { productId: 37, quantity: 1 }], 'Bs. 420.00'],
      ['1 Kit Life Pod Eco III sellado', [{ productId: 617, quantity: 1 }], 'Bs. 405.00'],
    ];
    for (const [label, cartLines, expected] of cases) {
      it(`${label}: ${expected}`, async () => {
        lines.set(cartLines);
        await settle();
        expect(total()).toBe(expected);
      });
    }

    it('shows the kit discount line', async () => {
      lines.set([{ productId: 36, quantity: 1 }, { productId: 37, quantity: 1 }]);
      await settle();
      expect(el().querySelector('.discount-row')?.textContent).toContain('35.00');
    });
  });

  it('if the promotions fail: list prices and "Total sin promociones, por confirmar"; it can still be sent', async () => {
    priceCart$ = () => throwError(() => new Error('offline'));
    lines.set([{ productId: 36, quantity: 1 }, { productId: 37, quantity: 1 }]);
    await settle();
    expect(total()).toBe('Bs. 370.00');
    expect(el().querySelector('.total-row')?.textContent).toContain('cart.totalWithoutPromotions');
    expect(fixture.componentInstance.canSend()).toBeTrue();
  });

  it('if the catalog cannot be read, the cart is kept and offers "Reintentar"', async () => {
    status.set('error');
    lines.set([{ productId: 36, quantity: 1 }]);
    await settle();
    expect(cart.replace).not.toHaveBeenCalled();
    expect(el().querySelector('.cart-alert')?.textContent).toContain('cart.loadError');
    expect(el().querySelector('.empty-cart')).toBeNull();
  });

  it('removes an inactive product, lowers a quantity above the stock, and says so', async () => {
    products.set([product(36, 'Batería Life Pod Eco II', 185, 2)]);
    lines.set([{ productId: 36, quantity: 5 }, { productId: 999, quantity: 1 }]);
    await settle();
    expect(cart.replace).toHaveBeenCalledWith([{ productId: 36, quantity: 2 }]);
    expect(el().querySelectorAll('.cart-alert').length).toBe(2);
  });

  it('a sold-out product blocks sending until it is removed', async () => {
    products.set([product(36, 'Batería Life Pod Eco II', 185, 0)]);
    lines.set([{ productId: 36, quantity: 1 }]);
    await settle();
    expect(fixture.componentInstance.canSend()).toBeFalse();
    expect(el().textContent).toContain('cart.removeSoldOut');
  });

  it('reads the promotions again before sending; a different total is shown first, not sent', async () => {
    const open = spyOn(window, 'open');
    lines.set([{ productId: 36, quantity: 1 }, { productId: 37, quantity: 1 }]);
    await settle();
    priceCart$ = items => of(priceCart(items, [])); // the kit ended
    await fixture.componentInstance.sendWhatsAppOrder();
    fixture.detectChanges();
    expect(open).not.toHaveBeenCalled();
    expect(el().textContent).toContain('cart.priceChanged');
    expect(total()).toBe('Bs. 370.00');
    await fixture.componentInstance.sendWhatsAppOrder();
    expect(open).toHaveBeenCalledTimes(1);
    const url = open.calls.mostRecent().args[0] as string;
    expect(decodeURIComponent(url)).toContain('* 1 x Batería Life Pod Eco II: Bs. 185');
  });
});
