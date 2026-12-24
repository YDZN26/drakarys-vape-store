import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { Promotion } from './promotion.model';
import { PricingService } from './pricing.service';
import { PromotionService } from './promotion.service';

const NOW = new Date('2026-12-24T16:00:00Z');
const ECO_KIT: Promotion = {
  id: 3, name: 'Life Pod Eco II Kit', kind: 'kit', kitPrice: 335, mode: null, value: null,
  start: new Date('2026-12-22T17:02:00Z'), end: null, active: true, productIds: [],
  groups: [
    { id: 5, name: 'Batería', quantity: 1, order: 1, productIds: [36] },
    { id: 6, name: 'Cartucho', quantity: 1, order: 2, productIds: [37] },
  ],
};
const NAVIDAD: Promotion = {
  id: 9, name: 'Promo Navideña', kind: 'price', kitPrice: null, mode: 'fixed', value: 199,
  start: new Date('2026-12-23T22:51:00Z'), end: new Date('2027-01-01T03:59:59Z'), active: true, groups: [], productIds: [147],
};

describe('PricingService', () => {
  const setUp = (promotions: Observable<Promotion[]>) => {
    TestBed.configureTestingModule({ providers: [{ provide: PromotionService, useValue: { getPromotions: () => promotions } }] });
    return TestBed.inject(PricingService);
  };

  it('prices the cart with the promotions read from the database', async () => {
    const service = setUp(of([NAVIDAD, ECO_KIT]));
    const result = await firstValueFrom(
      service.priceCart(
        [
          { productId: 36, listPrice: 185, quantity: 1 },
          { productId: 37, listPrice: 185, quantity: 1 },
          { productId: 147, listPrice: 285, quantity: 1 },
        ],
        () => NOW,
      ),
    );
    expect(result.total).toBe(335 + 199);
    expect(result.kits.map(k => k.name)).toEqual(['Life Pod Eco II Kit']);
  });

  it('gives base prices for cards and product pages', async () => {
    const prices = await firstValueFrom(
      setUp(of([NAVIDAD])).basePrices([{ productId: 147, listPrice: 285 }, { productId: 36, listPrice: 185 }], () => NOW),
    );
    expect(prices.get(147)).toEqual({ price: 199, listPrice: 285, promotionId: 9 });
    expect(prices.get(36)).toEqual({ price: 185, listPrice: 185, promotionId: null });
  });

  it('gives the catalog its prices and the kits in force (ended ones left out)', async () => {
    const ended: Promotion = { ...ECO_KIT, id: 4, end: new Date('2026-12-24T15:59:59Z') };
    const pricing = await firstValueFrom(
      setUp(of([NAVIDAD, ended, ECO_KIT])).catalogPricing([{ productId: 147, listPrice: 285 }], () => NOW),
    );
    expect(pricing.prices.get(147)!.price).toBe(199);
    expect(pricing.kits.map(k => k.id)).toEqual([3]);
  });

  it('if the promotions cannot be read, it fails: never normal prices as if there were none', async () => {
    const service = setUp(throwError(() => new Error('offline')));
    await expectAsync(firstValueFrom(service.priceCart([{ productId: 36, listPrice: 185, quantity: 1 }]))).toBeRejectedWithError('offline');
    await expectAsync(firstValueFrom(service.basePrices([{ productId: 36, listPrice: 185 }]))).toBeRejectedWithError('offline');
  });
});
