import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { BasePrice, CartItemInput, CartPricing, basePriceOf, priceCart } from './pricing-engine';
import { PromotionService } from './promotion.service';

/**
 * The only place where the web calculates prices (spec 09, 4.5). Cards, product,
 * promotions and cart use it from phases 3 to 5; in phase 2 no screen uses it yet.
 * If the promotions cannot be read, the observables fail: callers must show the
 * error, never prices without promotions.
 */
@Injectable({ providedIn: 'root' })
export class PricingService {
  private readonly promotions = inject(PromotionService);

  priceCart(items: readonly CartItemInput[], now: () => Date = () => new Date()): Observable<CartPricing> {
    return this.promotions.getPromotions().pipe(map(promotions => priceCart(items, promotions, now())));
  }

  basePrices(
    products: readonly { productId: number; listPrice: number }[],
    now: () => Date = () => new Date(),
  ): Observable<Map<number, BasePrice>> {
    return this.promotions.getPromotions().pipe(
      map(promotions => {
        const at = now();
        return new Map(products.map(p => [p.productId, basePriceOf(p.productId, p.listPrice, promotions, at)]));
      }),
    );
  }
}
