import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Product } from '../models/product.model';
import { CartItemInput, CartPricing, priceCart } from '../pricing/pricing-engine';
import { PricingService } from '../pricing/pricing.service';
import { groupByModel } from './model-grouping';
import { ModelPricing, ModelView, buildModelViews } from './model-view';
import { ProductCatalogService } from './product-catalog.service';
import { productPath, productSegment } from './product-address';

/** Data older than this is read again when the catalog or the search opens (spec 09, 9.47). */
export const CATALOG_MAX_AGE_MS = 5 * 60 * 1000;

export type CatalogStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Products and promotions for the catalog and the search, kept in memory.
 * - Products and promotions are read separately: if the promotions fail, the catalog
 *   still shows (with list prices and a notice), never prices as if there were no promotions.
 * - Reading again never empties the screen: the old data stays until the new one arrives.
 */
@Injectable({ providedIn: 'root' })
export class CatalogStore {
  private readonly catalog = inject(ProductCatalogService);
  private readonly pricing = inject(PricingService);

  readonly status = signal<CatalogStatus>('idle');
  /** true when the last reading of promotions failed. */
  readonly promotionsFailed = signal(false);
  readonly products = signal<Product[]>([]);
  private readonly modelPricing = signal<ModelPricing>({ prices: null, kits: [] });
  /** Prices, kits and promotions of the catalog; prices is null when the promotions failed. */
  readonly catalogPricing = this.modelPricing.asReadonly();

  readonly models = computed<ModelView[]>(() =>
    buildModelViews(groupByModel(this.products()), this.modelPricing(), this.products()),
  );

  readonly productsById = computed(() => new Map(this.products().map(p => [p.id, p])));

  /** Address of a product with its name (spec 09, 4.2); only the number before the data arrives. */
  productPath(id: number): string {
    return productPath(id, this.productsById().get(id)?.name);
  }

  /** The same name and number, for a parameter (`?battery=bateria-life-pod-eco-ii-36`). */
  productSegment(id: number): string {
    return productSegment(id, this.productsById().get(id)?.name);
  }

  private loadedAt = 0;
  private readonly readAtTime = signal(0);
  /** When products and promotions were last read successfully (ms; 0 = never). */
  readonly readAt = this.readAtTime.asReadonly();
  private running: Promise<void> | null = null;

  /** Current time; a method so tests can move the clock. */
  protected now(): number {
    return Date.now();
  }

  /**
   * Prices a selection (product page: cartridge + battery) with the same engine and
   * promotions as the cart; list prices when the promotions could not be read.
   */
  priceItems(items: readonly CartItemInput[]): CartPricing {
    return priceCart(items, this.promotionsFailed() ? [] : this.modelPricing().promotions ?? []);
  }

  /** First reading, or a new one when the data is older than 5 minutes. */
  ensureFresh(): Promise<void> {
    const stale = this.now() - this.loadedAt > CATALOG_MAX_AGE_MS;
    if (this.status() === 'ready' && !stale && !this.promotionsFailed()) return Promise.resolve();
    return this.load(this.status() === 'ready');
  }

  /** Current time as the store sees it (ms). */
  clock(): number {
    return this.now();
  }

  /** "Reintentar" (catalog or promotions); also the new reading before sending an order. */
  retry(): Promise<void> {
    return this.load(this.status() === 'ready');
  }

  private load(reload: boolean): Promise<void> {
    if (this.running) return this.running;
    if (!reload) this.status.set('loading');
    this.running = this.read(reload).finally(() => (this.running = null));
    return this.running;
  }

  private async read(reload: boolean): Promise<void> {
    let products: Product[];
    try {
      products = await firstValueFrom(reload ? this.catalog.reload() : this.catalog.getProducts());
    } catch {
      // A failed new reading keeps what is on screen; only an empty catalog shows the error.
      if (this.status() !== 'ready') this.status.set('error');
      return;
    }
    try {
      const pricing = await firstValueFrom(
        this.pricing.catalogPricing(products.map(p => ({ productId: p.id, listPrice: p.price }))),
      );
      this.modelPricing.set(pricing);
      this.promotionsFailed.set(false);
    } catch {
      this.modelPricing.set({ prices: null, kits: [] });
      this.promotionsFailed.set(true);
    }
    this.products.set(products);
    this.loadedAt = this.now();
    this.readAtTime.set(this.loadedAt);
    this.status.set('ready');
  }
}
