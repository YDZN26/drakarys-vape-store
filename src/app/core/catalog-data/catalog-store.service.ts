import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Product } from '../models/product.model';
import { CartItemInput, CartPricing, priceCart } from '../pricing/pricing-engine';
import { PricingService, catalogPricingOf } from '../pricing/pricing.service';
import { groupByModel } from './model-grouping';
import { ModelPricing, ModelView, buildModelViews } from './model-view';
import { ProductCatalogService } from './product-catalog.service';
import { productPath, productSegment } from './product-address';

/** Data older than this is read again when the catalog or the search opens (spec 09, 9.47). */
export const CATALOG_MAX_AGE_MS = 5 * 60 * 1000;

export type CatalogStatus = 'idle' | 'loading' | 'ready' | 'error';

/** What a signal from the app asks to read again (spec 09, 9.85). */
export type RefreshPart = 'products' | 'promotions';

/** A new reading that changed what is shown, with what was shown before (cart notices). */
export interface CatalogChange {
  id: number;
  before: { products: Product[]; pricing: ModelPricing; promotionsFailed: boolean };
}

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
  /** The reading in progress; full = products and promotions (first reading, retry, 5 minutes). */
  private running: Promise<void> | null = null;
  private runningFull = false;
  private changes = 0;
  private readonly change = signal<CatalogChange | null>(null);
  /** Last new reading that changed products or prices (not the first one). */
  readonly lastChange = this.change.asReadonly();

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
    if (this.running && this.runningFull) return this.running;
    if (!reload) this.status.set('loading');
    // A partial reading in progress may have started before: the full one goes after it.
    const before = this.running ?? Promise.resolve();
    return this.track(before.then(() => this.read(reload)), true);
  }

  /**
   * Reads again only what the app changed (spec 09, 9.85), after any reading in progress,
   * so the last signal is never lost. Nothing is read while nothing is shown yet. A failed
   * reading keeps everything as it was: no notice, never an empty screen.
   */
  refresh(parts: ReadonlySet<RefreshPart>): Promise<void> {
    if (this.status() !== 'ready' || !parts.size) return this.running ?? Promise.resolve();
    const before = this.running ?? Promise.resolve();
    return this.track(before.then(() => this.readParts(parts)), this.runningFull);
  }

  private track(work: Promise<void>, full: boolean): Promise<void> {
    const tracked: Promise<void> = work.finally(() => {
      if (this.running === tracked) {
        this.running = null;
        this.runningFull = false;
      }
    });
    this.running = tracked;
    this.runningFull = full;
    return tracked;
  }

  private async readParts(parts: ReadonlySet<RefreshPart>): Promise<void> {
    if (this.status() !== 'ready') return;
    // Prices that could not be read last time are read again with any change.
    const withPromotions = parts.has('promotions') || this.promotionsFailed();
    try {
      const products = parts.has('products') ? await firstValueFrom(this.catalog.reload()) : this.products();
      const list = products.map(p => ({ productId: p.id, listPrice: p.price }));
      const pricing = withPromotions
        ? await firstValueFrom(this.pricing.catalogPricing(list))
        : catalogPricingOf(list, this.modelPricing().promotions ?? [], new Date(this.now()));
      this.apply(products, pricing, false);
    } catch {
      // What is shown stays.
    }
  }

  /** Products and prices together, so a wrong price is never shown for a moment. */
  private apply(products: Product[], pricing: ModelPricing, promotionsFailed: boolean): void {
    const wasReady = this.status() === 'ready';
    const same =
      wasReady &&
      promotionsFailed === this.promotionsFailed() &&
      JSON.stringify(products) === JSON.stringify(this.products()) &&
      pricingKey(pricing) === pricingKey(this.modelPricing());
    if (!same) {
      const before = { products: this.products(), pricing: this.modelPricing(), promotionsFailed: this.promotionsFailed() };
      this.modelPricing.set(pricing);
      this.promotionsFailed.set(promotionsFailed);
      this.products.set(products);
      if (wasReady) this.change.set({ id: ++this.changes, before });
    }
    this.loadedAt = this.now();
    this.readAtTime.set(this.loadedAt);
    this.status.set('ready');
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
      this.apply(products, pricing, false);
    } catch {
      this.apply(products, { prices: null, kits: [] }, true);
    }
  }
}

/** Everything of the prices that shows (a promotion that ended changes the prices, not the list). */
function pricingKey(pricing: ModelPricing): string {
  return JSON.stringify({
    prices: pricing.prices ? Array.from(pricing.prices.entries()) : null,
    kits: pricing.kits.map(k => k.id),
    combos: (pricing.combos ?? []).map(c => c.id),
    promotions: pricing.promotions ?? null,
  });
}
