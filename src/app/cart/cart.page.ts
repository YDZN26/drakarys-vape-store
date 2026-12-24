import { DOCUMENT } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { ToastController, ViewWillEnter } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { CartNotice, CheckedLine, checkCart } from '../core/cart/cart-check';
import { buildOrderMessage } from '../core/cart/cart-message';
import { CartService } from '../core/cart/cart.service';
import { CatalogStore } from '../core/catalog-data/catalog-store.service';
import { whatsappUrl } from '../core/constants/store-info';
import { CartPricing, priceCart } from '../core/pricing/pricing-engine';
import { PricingService } from '../core/pricing/pricing.service';
import { LanguageService } from '../core/services/language.service';

/**
 * Cart (current design until phase 5). Since phase 4 it keeps only product ids and
 * quantities, checks them against the catalog, and gets the kits, discounts and total
 * from the pricing service (spec 09, 9.56).
 */
@Component({
  selector: 'app-cart',
  templateUrl: 'cart.page.html',
  styleUrls: ['cart.page.scss'],
  standalone: false,
})
export class CartPage implements ViewWillEnter {
  private readonly cart = inject(CartService);
  readonly store = inject(CatalogStore);
  private readonly pricingService = inject(PricingService);
  private readonly router = inject(Router);
  private readonly toastCtrl = inject(ToastController);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly document = inject(DOCUMENT);

  /** The saved lines, also while the catalog is being read (never emptied on an error). */
  readonly lines = this.cart.lines;
  /** Lines checked against the catalog; null until it was read successfully. */
  readonly check = computed(() => (this.store.status() === 'ready' ? checkCart(this.lines(), this.store.products()) : null));
  readonly items = computed<CheckedLine[]>(() => this.check()?.checked ?? []);
  readonly hasSoldOut = computed(() => this.items().some(i => i.soldOut));

  readonly notices = signal<CartNotice[]>([]);
  readonly pricing = signal<CartPricing | null>(null);
  readonly promotionsFailed = signal(false);
  /** The total changed right before sending: the customer checks it and sends again. */
  readonly priceChanged = signal(false);
  readonly sending = signal(false);

  /** Savings of price promotions outside the kits. */
  readonly promoSavings = computed(() => {
    const p = this.pricing();
    return p ? Math.round((p.savings - p.kits.reduce((sum, k) => sum + k.discount, 0)) * 100) / 100 : 0;
  });

  readonly canSend = computed(
    () => this.items().length > 0 && !this.hasSoldOut() && this.pricing() !== null && !this.sending(),
  );

  constructor() {
    // A product no longer active is removed and a quantity above the stock lowered,
    // only after a successful reading of the catalog.
    effect(() => {
      const check = this.check();
      if (!check) return;
      untracked(() => {
        if (check.changed) this.cart.replace(check.lines);
        if (check.notices.length) this.notices.set(check.notices);
      });
    });

    // The total is calculated again whenever the cart changes.
    effect(() => {
      const items = this.items().filter(i => !i.soldOut);
      untracked(() => void this.price(items));
    });
  }

  ionViewWillEnter(): void {
    // Products and promotions are read again when the cart opens (spec 09, 4.5).
    void this.store.ensureFresh();
    void this.price(this.items().filter(i => !i.soldOut));
  }

  retry(): void {
    void this.store.retry();
  }

  increase(item: CheckedLine): void {
    if (this.cart.add(item.product.id, 1, item.product.stock) === 0) void this.noMoreStock();
  }

  decrease(item: CheckedLine): void {
    this.cart.setQuantity(item.product.id, item.line.quantity - 1);
  }

  removeItem(productId: number): void {
    this.cart.remove(productId);
  }

  goToCatalog(): void {
    void this.router.navigate(['/catalog']);
  }

  mainImage(item: CheckedLine): string {
    return item.product.imageUrl ?? 'assets/icon/logo-head-master.png';
  }

  isPlaceholderImage(item: CheckedLine): boolean {
    return !item.product.imageUrl;
  }

  noticeText(notice: CartNotice): string {
    this.language.textVersion();
    if (notice.kind === 'removed') return this.translate.instant('cart.notices.removed');
    if (notice.kind === 'reduced') return this.translate.instant('cart.notices.reduced', { name: notice.name, quantity: notice.quantity });
    return this.translate.instant('cart.notices.soldOut', { name: notice.name });
  }

  /** Reads the promotions again right before sending; a different total is shown first. */
  async sendWhatsAppOrder(): Promise<void> {
    if (!this.canSend()) return;
    this.sending.set(true);
    const before = this.pricing();
    const items = this.items();
    const fresh = await this.calculate(items);
    this.sending.set(false);
    if (!before || Math.abs(fresh.pricing.total - before.total) > 0.005 || fresh.failed !== this.promotionsFailed()) {
      this.pricing.set(fresh.pricing);
      this.promotionsFailed.set(fresh.failed);
      this.priceChanged.set(true);
      return;
    }
    this.priceChanged.set(false);
    const message = buildOrderMessage(
      {
        lines: items.map(i => i.line),
        products: new Map(items.map(i => [i.product.id, i.product])),
        pricing: fresh.pricing,
        promotionsFailed: fresh.failed,
        origin: this.document.location.origin,
      },
      (key, params) => this.translate.instant(key, params),
    );
    // Opened from a button, never from a link with the text (spec 09, 9.11).
    this.document.defaultView?.open(whatsappUrl(message), '_blank', 'noopener');
  }

  private async price(items: CheckedLine[]): Promise<void> {
    const result = await this.calculate(items);
    this.pricing.set(result.pricing);
    this.promotionsFailed.set(result.failed);
  }

  /** With promotions; if they cannot be read, list prices marked "por confirmar". */
  private async calculate(items: CheckedLine[]): Promise<{ pricing: CartPricing; failed: boolean }> {
    const input = items.map(i => ({ productId: i.product.id, listPrice: i.product.price, quantity: i.line.quantity }));
    try {
      return { pricing: await firstValueFrom(this.pricingService.priceCart(input)), failed: false };
    } catch {
      return { pricing: priceCart(input, []), failed: true };
    }
  }

  private async noMoreStock(): Promise<void> {
    const toast = await this.toastCtrl.create({
      message: this.translate.instant('cart.noMoreStock'),
      duration: 1800,
      position: 'bottom',
      color: 'warning',
    });
    await toast.present();
  }
}
