import { TestBed } from '@angular/core/testing';
import { Subject, from, of, throwError } from 'rxjs';
import { Promotion } from '../pricing/promotion.model';
import { Product } from '../models/product.model';
import { CatalogPricing, PricingService } from '../pricing/pricing.service';
import { CATALOG_MAX_AGE_MS, CatalogStore } from './catalog-store.service';
import { ProductCatalogService } from './product-catalog.service';

const product = (id: number, name: string, price: number): Product => ({
  id, categoryId: 2, name, description: null, price, stock: 3, isActive: true, imageUrl: null, images: [],
  flavor: null, nicotineMg: null, productType: null, featured: false,
});

describe('CatalogStore', () => {
  let catalog: jasmine.SpyObj<ProductCatalogService>;
  let pricing: jasmine.SpyObj<PricingService>;
  let store: CatalogStore;
  let clock: number;

  beforeEach(() => {
    clock = 1_000_000;
    catalog = jasmine.createSpyObj('ProductCatalogService', ['getProducts', 'reload']);
    pricing = jasmine.createSpyObj('PricingService', ['catalogPricing']);
    catalog.getProducts.and.returnValue(of([product(147, 'Maxbar (Grape)', 285)]));
    catalog.reload.and.returnValue(of([product(147, 'Maxbar (Grape)', 285), product(148, 'Maxbar (Mint)', 285)]));
    pricing.catalogPricing.and.returnValue(
      of({ prices: new Map([[147, { price: 199, listPrice: 285, promotionId: 9 }]]), kits: [], combos: [], promotions: [] }),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: ProductCatalogService, useValue: catalog },
        { provide: PricingService, useValue: pricing },
      ],
    });
    store = TestBed.inject(CatalogStore);
    spyOn(store as any, 'now').and.callFake(() => clock);
  });

  it('reads products and promotions once', async () => {
    await store.ensureFresh();
    await store.ensureFresh();
    expect(store.status()).toBe('ready');
    expect(store.models().map(m => m.price)).toEqual([199]);
    expect(catalog.getProducts).toHaveBeenCalledTimes(1);
  });

  it('product addresses get the name once the data arrives (spec 09, 4.2)', async () => {
    expect(store.productPath(147)).toBe('/product/147');
    await store.ensureFresh();
    expect(store.productPath(147)).toBe('/product/maxbar-grape-147');
    expect(store.productPath(999)).toBe('/product/999');
  });

  it('after 5 minutes reads both again without emptying the screen', async () => {
    await store.ensureFresh();
    clock += CATALOG_MAX_AGE_MS + 1;
    const again = store.ensureFresh();
    expect(store.status()).toBe('ready');
    expect(store.models().length).toBe(1);
    await again;
    expect(catalog.reload).toHaveBeenCalledTimes(1);
    expect(pricing.catalogPricing).toHaveBeenCalledTimes(2);
    expect(store.models()[0].variants.length).toBe(2);
  });

  it('if promotions fail: list prices and a notice, never as if there were none silently', async () => {
    pricing.catalogPricing.and.returnValue(throwError(() => new Error('offline')));
    await store.ensureFresh();
    expect(store.status()).toBe('ready');
    expect(store.promotionsFailed()).toBeTrue();
    expect(store.models()[0]).toEqual(jasmine.objectContaining({ price: 285, onPromotion: false }));
  });

  it('a failed first reading shows the error; "Reintentar" reads again', async () => {
    catalog.getProducts.and.returnValues(throwError(() => new Error('offline')), of([product(1, 'Uno', 10)]));
    await store.ensureFresh();
    expect(store.status()).toBe('error');
    await store.retry();
    expect(store.status()).toBe('ready');
  });

  it('a failed new reading keeps what is on screen', async () => {
    await store.ensureFresh();
    clock += CATALOG_MAX_AGE_MS + 1;
    catalog.reload.and.returnValue(throwError(() => new Error('offline')));
    await store.ensureFresh();
    expect(store.status()).toBe('ready');
    expect(store.models().length).toBe(1);
  });

  describe('reading again what the app changed (spec 09, 9.85)', () => {
    const SALE: Promotion = {
      id: 9, name: 'Promo', kind: 'price', kitPrice: null, mode: 'fixed', value: 199, start: new Date(0), end: null,
      active: true, groups: [], productIds: [147], productDiscounts: {},
    };
    beforeEach(async () => {
      pricing.catalogPricing.and.returnValue(
        of({ prices: new Map([[147, { price: 199, listPrice: 285, promotionId: 9 }]]), kits: [], combos: [], promotions: [SALE] }),
      );
      await store.ensureFresh();
      pricing.catalogPricing.calls.reset();
    });

    it('only products: the prices come from the promotions already read, applied together', async () => {
      catalog.reload.and.returnValue(of([product(147, 'Maxbar (Grape)', 300), product(148, 'Maxbar (Mint)', 285)]));
      await store.refresh(new Set(['products']));
      expect(pricing.catalogPricing).not.toHaveBeenCalled();
      expect(store.products().length).toBe(2);
      // The promotion still gives 199; the new product gets its list price.
      expect(store.catalogPricing().prices?.get(147)?.price).toBe(199);
      expect(store.catalogPricing().prices?.get(148)?.price).toBe(285);
    });

    it('only promotions: the products are not read again', async () => {
      catalog.reload.calls.reset();
      pricing.catalogPricing.and.returnValue(of({ prices: new Map(), kits: [], combos: [], promotions: [] }));
      await store.refresh(new Set(['promotions']));
      expect(catalog.reload).not.toHaveBeenCalled();
      expect(pricing.catalogPricing).toHaveBeenCalledTimes(1);
      expect(store.catalogPricing().promotions).toEqual([]);
    });

    it('products and prices change in the same moment: never a new product with an old price', async () => {
      let answer!: () => void;
      const prices = new Promise<CatalogPricing>(resolve => {
        answer = () => resolve({ prices: new Map([[147, { price: 300, listPrice: 300, promotionId: null }]]), kits: [], combos: [], promotions: [] });
      });
      catalog.reload.and.returnValue(of([product(147, 'Maxbar (Grape)', 300)]));
      pricing.catalogPricing.and.returnValue(from(prices));
      const seen: [number, number | undefined][] = [];
      const work = store.refresh(new Set(['products', 'promotions']));
      for (let i = 0; i < 5; i++) await Promise.resolve();
      // The products arrived, the prices not yet: nothing changes on screen.
      seen.push([store.products()[0].price, store.catalogPricing().prices?.get(147)?.price]);
      answer();
      await work;
      seen.push([store.products()[0].price, store.catalogPricing().prices?.get(147)?.price]);
      expect(seen).toEqual([[285, 199], [300, 300]]);
    });

    it('a failed reading keeps what is shown, with no notice and never empty', async () => {
      catalog.reload.and.returnValue(throwError(() => new Error('offline')));
      await store.refresh(new Set(['products']));
      pricing.catalogPricing.and.returnValue(throwError(() => new Error('offline')));
      await store.refresh(new Set(['promotions']));
      expect(store.status()).toBe('ready');
      expect(store.promotionsFailed()).toBeFalse();
      expect(store.products().length).toBe(1);
      expect(store.catalogPricing().prices?.get(147)?.price).toBe(199);
      expect(store.lastChange()).toBeNull();
    });

    it('a change is kept with what was shown before (for the cart); the same data is no change', async () => {
      catalog.reload.and.returnValue(of([product(147, 'Maxbar (Grape)', 285)]));
      await store.refresh(new Set(['products']));
      expect(store.lastChange()).toBeNull();
      catalog.reload.and.returnValue(of([product(147, 'Maxbar (Grape)', 300)]));
      await store.refresh(new Set(['products']));
      expect(store.lastChange()?.before.products[0].price).toBe(285);
      expect(store.lastChange()?.id).toBe(1);
    });

    it('nothing is read while nothing is shown yet', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: ProductCatalogService, useValue: catalog },
          { provide: PricingService, useValue: pricing },
        ],
      });
      catalog.reload.calls.reset();
      await TestBed.inject(CatalogStore).refresh(new Set(['products']));
      expect(catalog.reload).not.toHaveBeenCalled();
    });

    it('a reading asked during another one goes after it (the last signal is never lost)', async () => {
      const first = new Subject<Product[]>();
      catalog.reload.and.returnValues(first, of([product(147, 'Maxbar (Grape)', 310)]));
      const a = store.refresh(new Set(['products']));
      const b = store.refresh(new Set(['products']));
      first.next([product(147, 'Maxbar (Grape)', 300)]);
      first.complete();
      await Promise.all([a, b]);
      expect(catalog.reload).toHaveBeenCalledTimes(2);
      expect(store.products()[0].price).toBe(310);
    });

    it('"Reintentar" or the send check during a partial reading still reads everything after it', async () => {
      const first = new Subject<Product[]>();
      catalog.reload.and.returnValues(first, of([product(147, 'Maxbar (Grape)', 310)]));
      const partial = store.refresh(new Set(['products']));
      const full = store.retry();
      first.next([product(147, 'Maxbar (Grape)', 300)]);
      first.complete();
      await Promise.all([partial, full]);
      expect(catalog.reload).toHaveBeenCalledTimes(2);
      expect(pricing.catalogPricing).toHaveBeenCalledTimes(1);
    });
  });
});
