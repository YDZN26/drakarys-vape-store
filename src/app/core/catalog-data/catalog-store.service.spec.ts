import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Product } from '../models/product.model';
import { PricingService } from '../pricing/pricing.service';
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
});
