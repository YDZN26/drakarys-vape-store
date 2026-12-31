import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { BasePrice, CartItemInput, CartPricing, basePriceOf, hasEnded, isDeal, priceCart } from './pricing-engine';
import { Promotion } from './promotion.model';
import { PromotionService } from './promotion.service';

/** What the catalog needs: the price of each product and the kits in force. */
export interface CatalogPricing {
  prices: Map<number, BasePrice>;
  /** Kits in force, oldest first. */
  kits: Promotion[];
  /** Combos in force, oldest first (spec 09, 4.5). */
  combos: Promotion[];
  /** Every promotion read (for end dates and to price a selection with priceCart). */
  promotions: Promotion[];
}

/**
 * The only place where the web calculates prices (spec 09, 4.5). Cards, product,
 * promotions and cart use it from phases 3 to 5.
 * If the promotions cannot be read, the observables fail: callers must show the
 * error, never prices without promotions as if they were final.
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
    return this.catalogPricing(products, now).pipe(map(pricing => pricing.prices));
  }

  catalogPricing(
    products: readonly { productId: number; listPrice: number }[],
    now: () => Date = () => new Date(),
  ): Observable<CatalogPricing> {
    return this.promotions.getPromotions().pipe(map(promotions => catalogPricingOf(products, promotions, now())));
  }
}

/**
 * Prices of the catalog with promotions already read: also used when only the products
 * changed, so products and prices are applied together (spec 09, 9.85).
 */
export function catalogPricingOf(
  products: readonly { productId: number; listPrice: number }[],
  promotions: Promotion[],
  at: Date,
): CatalogPricing {
  return {
    prices: new Map(products.map(p => [p.productId, basePriceOf(p.productId, p.listPrice, promotions, at)])),
    kits: promotions.filter(p => p.kind === 'kit' && isDeal(p) && !hasEnded(p, at)).sort((a, b) => a.id - b.id),
    combos: promotions.filter(p => p.kind === 'combo' && isDeal(p) && !hasEnded(p, at)).sort((a, b) => a.id - b.id),
    promotions,
  };
}
