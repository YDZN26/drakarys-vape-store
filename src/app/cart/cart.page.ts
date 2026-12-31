import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule, ViewDidLeave, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { CartNotice, CheckedLine, checkCart } from '../core/cart/cart-check';
import { buildOrderMessage } from '../core/cart/cart-message';
import { BATTERY_DISMISSED_KEY, CartService } from '../core/cart/cart.service';
import { CartLine } from '../core/cart/cart-storage';
import { MissingBattery, missingBatteries } from '../core/cart/missing-battery';
import { Delivery, EMPTY_DETAILS, NAME_MAX, OrderDetails, ZONE_INPUT_MAX, chosenLocation, loadDetails, saveDetails } from '../core/cart/order-details';
import { ACCURACY_WARNING_M, locate, removeLink, splitZone } from '../core/cart/order-location';
import {
  CHECK_TIMEOUT_MS,
  FRESH_ENOUGH_MS,
  ORDER_OPENED_KEY,
  openWaitingWindow,
  openWhatsAppWindow,
  previewLines,
  withinTime,
} from '../core/cart/whatsapp-send';
import { CatalogChange, CatalogStore } from '../core/catalog-data/catalog-store.service';
import { CatalogTextService } from '../core/catalog-data/catalog-text.service';
import { splitName } from '../core/catalog-data/model-grouping';
import { brandOf } from '../core/config/product-attributes';
import { whatsappUrl } from '../core/constants/store-info';
import { HeaderComponent } from '../core/header/header.component';
import { localizedProductName } from '../core/i18n/product-glossary';
import { CartPricing, priceCart } from '../core/pricing/pricing-engine';
import { LanguageService } from '../core/services/language.service';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { StoreClosedNoticeComponent } from '../core/store-hours/store-closed-notice.component';
import { FITTING_NOTICE } from '../product/content/compatibility';
import { formatBs } from '../shared/ui/price/format-bs';
import { ProductLinkPipe } from '../core/pipes/product-link.pipe';

const DISMISSED_KEY = BATTERY_DISMISSED_KEY;
/** A second tap this soon after opening WhatsApp is ignored. */
const DOUBLE_TAP_MS = 2_000;
/** How long "Producto eliminado · Deshacer" stays (spec 09, 9.82). */
export const UNDO_MS = 6_000;

/** The last product removed, for "Deshacer". */
export interface RemovedLine {
  removed: { line: CartLine; index: number };
  name: string;
  /** "Deshacer" could not bring it back: no stock now. */
  noStock?: boolean;
}

/** What happened with the last "Enviar pedido por WhatsApp". */
export type SendState = 'idle' | 'checking' | 'opened' | 'blocked' | 'timeout' | 'changed' | 'failed';

/** Messages shown after reading the data again (spec 09, 4.5 and 9.56). */
export interface PriceNotice {
  kind: 'expired' | 'priceChanged';
  names?: string;
}

function sessionStore(doc: Document): Storage | null {
  try {
    return doc.defaultView?.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Cart (spec 09, phase 5; CarritoWeb, CarritoMovil, CarritoVacioMovil, CarritoCerradoMovil).
 * Prices, kits and stock come from CatalogStore and the pricing engine (phase 4); the
 * order goes by WhatsApp in Spanish, opened from a button and never emptied on its own.
 */
@Component({
  selector: 'app-cart',
  imports: [ProductLinkPipe, IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, StoreClosedNoticeComponent],
  templateUrl: 'cart.page.html',
  styleUrls: ['cart.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPage implements ViewWillEnter, ViewDidLeave {
  private readonly cart = inject(CartService);
  readonly store = inject(CatalogStore);
  readonly language = inject(LanguageService);
  private readonly text = inject(CatalogTextService);
  private readonly document = inject(DOCUMENT);
  private readonly pageMeta = inject(PageMetaService);
  private readonly session = sessionStore(this.document);

  readonly nameMax = NAME_MAX;
  readonly zoneMax = ZONE_INPUT_MAX;

  private readonly statusBox = viewChild<ElementRef<HTMLElement>>('statusBox');
  private readonly undoButton = viewChild<ElementRef<HTMLButtonElement>>('undoButton');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** "Producto eliminado · Deshacer" (about 6 seconds). */
  readonly undo = signal<RemovedLine | null>(null);
  /** Said by the screen reader after "Deshacer". */
  readonly undoDone = signal<string | null>(null);
  private undoTimer: ReturnType<typeof setTimeout> | null = null;
  /** The time ran out while "Deshacer" had the focus: it goes when the focus leaves. */
  private undoOnBlur = false;
  /** The cart was emptied because of the time (shown once). */
  readonly expiredNotice = this.cart.expiredNotice;

  /** The saved lines, also while the catalog is being read (never emptied on an error). */
  readonly lines = this.cart.lines;
  /** Lines checked against the catalog; null until it was read successfully. */
  readonly check = computed(() => (this.store.status() === 'ready' ? checkCart(this.lines(), this.store.products()) : null));
  readonly items = computed<CheckedLine[]>(() => this.check()?.checked ?? []);
  readonly hasSoldOut = computed(() => this.items().some(i => i.soldOut));
  readonly notices = signal<CartNotice[]>([]);
  readonly priceNotice = signal<PriceNotice | null>(null);

  readonly pricing = computed<CartPricing>(() =>
    this.store.priceItems(
      this.items()
        .filter(i => !i.soldOut)
        .map(i => ({ productId: i.product.id, listPrice: i.product.price, quantity: i.line.quantity })),
    ),
  );
  readonly promotionsFailed = this.store.promotionsFailed;
  private readonly charged = computed(() => new Map(this.pricing().lines.map(l => [l.productId, l])));
  /** One line per kit, the same kit summed (as in the message). */
  readonly kitDiscounts = computed(() => {
    const byPromotion = new Map<number, { name: string; count: number; discount: number }>();
    for (const kit of this.pricing().kits) {
      const entry = byPromotion.get(kit.promotionId) ?? { name: kit.name, count: 0, discount: 0 };
      entry.count++;
      entry.discount = Math.round((entry.discount + kit.discount) * 100) / 100;
      byPromotion.set(kit.promotionId, entry);
    }
    return Array.from(byPromotion.values());
  });

  readonly details = signal<OrderDetails>(loadDetails(this.session));
  /** The location that goes in the message (only with delivery). */
  readonly location = computed(() => chosenLocation(this.details()));
  /** The pasted position was given with a margin of more than 100 m. */
  readonly inaccurate = computed(() => {
    const accuracy = this.location()?.accuracy;
    return accuracy != null && accuracy > ACCURACY_WARNING_M ? Math.round(accuracy) : null;
  });
  readonly otherLink = computed(() => this.details().delivery === 'delivery' && splitZone(this.details().zone).otherLink);
  readonly locating = signal<'idle' | 'busy' | 'failed'>('idle');
  private readonly dismissed = signal<ReadonlySet<string>>(this.readDismissed());
  readonly missing = computed<MissingBattery[]>(() =>
    this.store.status() === 'ready'
      ? missingBatteries(
          this.items()
            .filter(i => !i.soldOut)
            .map(i => ({ product: i.product, quantity: i.line.quantity })),
          { models: this.store.models(), priceItems: items => this.store.priceItems(items), dismissed: this.dismissed() },
        )
      : [],
  );

  readonly message = computed(() => {
    const items = this.items().filter(i => !i.soldOut);
    return buildOrderMessage({
      lines: items.map(i => i.line),
      products: new Map(items.map(i => [i.product.id, i.product])),
      pricing: this.pricing(),
      promotionsFailed: this.promotionsFailed(),
      details: this.details(),
    });
  });
  readonly preview = computed(() => previewLines(this.message()));

  readonly sendState = signal<SendState>('idle');
  /** The message that could not be opened, for "Copiar mensaje". */
  readonly blockedMessage = signal<string | null>(null);
  readonly copied = signal<'idle' | 'done' | 'failed'>('idle');
  /** WhatsApp was opened from this tab: "Ya envié mi pedido, vaciar carrito". */
  readonly orderOpened = signal(this.session?.getItem(ORDER_OPENED_KEY) === '1');
  /** "No tenemos más unidades disponibles por ahora" under that product. */
  readonly limitReached = signal<number | null>(null);
  /** Products whose photo failed to load: they show the brand box instead. */
  readonly failedPhotos = signal<ReadonlySet<number>>(new Set());

  photoFailed(id: number): void {
    this.failedPhotos.update(set => new Set(set).add(id));
  }

  private lastOpenedAt = -Infinity;
  readonly canSend = computed(() => this.items().length > 0 && !this.hasSoldOut() && this.sendState() !== 'checking');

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
    // A change made in the app while the cart is open (9.85): the total is already new; the
    // notice says why, only when it changes the customer's total or ends a promotion they use.
    effect(() => {
      const change = this.store.lastChange();
      if (!change || change.id <= this.handledChange) return;
      untracked(() => {
        this.handledChange = change.id;
        // Its own readings (opening, sending) compare by themselves.
        if (this.ownReads > 0 || this.sendState() === 'checking') return;
        this.noticeFor(change.before);
      });
    });
    effect(() => saveDetails(this.session, this.details()));
    effect(() => this.pageMeta.set('cart'));
    // The cart emptied itself (9.82): name, delivery and location go too.
    let expiries = this.cart.expiries();
    effect(() => {
      const now = this.cart.expiries();
      if (now === expiries) return;
      expiries = now;
      untracked(() => this.resetAfterExpiry());
    });
    inject(DestroyRef).onDestroy(() => this.clearUndoTimer());
  }

  ionViewDidLeave(): void {
    // "Vaciamos tu carrito…" is shown once.
    this.cart.dismissExpiredNotice();
  }

  private resetAfterExpiry(): void {
    this.details.set(EMPTY_DETAILS);
    this.orderOpened.set(false);
    this.sendState.set('idle');
    this.blockedMessage.set(null);
    this.notices.set([]);
    this.priceNotice.set(null);
    this.limitReached.set(null);
    this.dismissed.set(new Set());
    this.locating.set('idle');
    this.closeUndo();
  }

  ionViewWillEnter(): void {
    // Products and promotions are read again when the cart opens (spec 09, 4.5).
    if (this.store.status() === 'ready') void this.readAgain();
    else void this.store.ensureFresh();
  }

  retry(): void {
    void this.store.retry();
  }

  // ── Texts ───────────────────────────────────────────────────────────────────

  private lang(): 'es' | 'en' {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  }

  bs(amount: number): string {
    return formatBs(amount, this.lang());
  }

  t(key: string, params?: object): string {
    this.lang();
    return this.text.translateKey(key, params);
  }

  /** Model name (title) and variant of a product, in the page language. */
  nameParts(item: CheckedLine): { title: string; variant: string | null } {
    const parts = splitName(localizedProductName(item.product.name, this.lang()));
    return { title: parts.model, variant: parts.variant };
  }

  lineTotal(item: CheckedLine): number {
    const unit = this.charged().get(item.product.id)?.unitPrice ?? item.product.price;
    return unit * item.line.quantity;
  }

  onPromotion(item: CheckedLine): boolean {
    const line = this.charged().get(item.product.id);
    return !!line && line.unitPrice < line.listPrice - 0.005;
  }

  noticeText(notice: CartNotice): string {
    if (notice.kind === 'removed') return this.t('cart.notices.removed');
    // The name is the one of the app (Spanish): shown in the visitor's language.
    const name = localizedProductName(notice.name, this.lang());
    if (notice.kind === 'reduced') return this.t('cart.notices.reduced', { name, quantity: notice.quantity });
    return this.t('cart.notices.soldOut', { name });
  }

  batteryTitle(m: MissingBattery): string {
    return this.t('cart.battery.title', { battery: splitName(localizedProductName(m.battery.name, this.lang())).model });
  }

  fittingText(m: MissingBattery): string | null {
    return m.fitting ? FITTING_NOTICE[m.fitting][this.lang()] : null;
  }

  photo(item: CheckedLine): string | null {
    return item.product.imageUrl || item.product.images?.find(Boolean) || null;
  }

  /** Without a photo: the brand (or the first word) inside the box, as in /finder. */
  noPhotoLabel(item: CheckedLine): string {
    const model = splitName(item.product.name).model;
    return brandOf(model) ?? model.split(/\s+/)[0];
  }

  // ── Lines ───────────────────────────────────────────────────────────────────

  increase(item: CheckedLine): void {
    if (this.cart.add(item.product.id, 1, item.product.stock) === 0) this.limitReached.set(item.product.id);
  }

  decrease(item: CheckedLine): void {
    // From 1 to 0 is removing it: with "Deshacer".
    if (item.line.quantity <= 1) {
      this.removeItem(item);
      return;
    }
    this.limitReached.set(null);
    this.cart.setQuantity(item.product.id, item.line.quantity - 1);
  }

  /** "Eliminar [producto]" (spec 09, 9.82). */
  removeLabel(item: CheckedLine): string {
    return this.t('cart.removeNamed', { name: localizedProductName(item.product.name, this.lang()) });
  }

  /**
   * Removes the whole product with one tap, whatever the quantity, without asking; then
   * "Producto eliminado · Deshacer" for about 6 seconds. The focus goes to the next product
   * (or the previous one); with the cart empty, to "Deshacer".
   */
  removeItem(item: CheckedLine): void {
    this.limitReached.set(null);
    const position = this.items().findIndex(i => i.product.id === item.product.id);
    const removed = this.cart.remove(item.product.id);
    if (!removed) return;
    this.undoDone.set(null);
    this.undo.set({ removed, name: localizedProductName(item.product.name, this.lang()) });
    this.startUndoTimer();
    this.focusAfter(() => {
      const buttons = this.removeButtons();
      return buttons[Math.min(position, buttons.length - 1)] ?? this.undoButton()?.nativeElement ?? null;
    });
  }

  /** "Deshacer": back to its place with the same quantity, up to the current stock. */
  undoRemove(): void {
    const undo = this.undo();
    if (!undo) return;
    const product = this.store.products().find(p => p.id === undo.removed.line.productId);
    const restored = this.cart.restore(undo.removed, product?.stock ?? undo.removed.line.quantity);
    if (!restored) {
      this.undo.set({ ...undo, noStock: true });
      return;
    }
    this.closeUndo();
    this.undoDone.set(this.t('cart.undo.restored', { name: undo.name }));
    const id = undo.removed.line.productId;
    this.focusAfter(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-remove="${id}"]`));
  }

  /** The focus left "Deshacer" after its time ran out. */
  undoBlurred(): void {
    if (this.undoOnBlur) this.closeUndo();
  }

  private startUndoTimer(): void {
    this.clearUndoTimer();
    this.undoOnBlur = false;
    this.undoTimer = setTimeout(() => {
      this.undoTimer = null;
      // Never taken away under the keyboard focus.
      if (this.undoButton()?.nativeElement === this.document.activeElement) this.undoOnBlur = true;
      else this.closeUndo();
    }, UNDO_MS);
  }

  private clearUndoTimer(): void {
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = null;
  }

  private closeUndo(): void {
    this.clearUndoTimer();
    this.undoOnBlur = false;
    this.undo.set(null);
  }

  private removeButtons(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.cart-line__remove'));
  }

  private focusAfter(target: () => HTMLElement | null): void {
    setTimeout(() => target()?.focus());
  }

  addBattery(m: MissingBattery): void {
    this.cart.add(m.battery.id, 1, m.battery.stock);
  }

  dismissBattery(m: MissingBattery): void {
    const next = new Set(this.dismissed());
    next.add(m.key);
    this.dismissed.set(next);
    try {
      this.session?.setItem(DISMISSED_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // Closed for this visit only.
    }
  }

  // ── Name and delivery ───────────────────────────────────────────────────────

  setName(value: string): void {
    this.details.update(d => ({ ...d, name: value.slice(0, NAME_MAX) }));
  }

  setDelivery(delivery: Delivery): void {
    this.details.update(d => ({ ...d, delivery }));
  }

  setZone(value: string): void {
    this.details.update(d => {
      const zone = value.slice(0, ZONE_INPUT_MAX);
      // A new Google Maps link is the last location set: it wins over the current position.
      const link = splitZone(zone).link;
      const changed = link !== null && link !== splitZone(d.zone).link;
      const locationFrom = changed ? 'link' : link === null && d.locationFrom === 'link' ? (d.gps ? 'gps' : null) : d.locationFrom;
      return { ...d, zone, locationFrom };
    });
  }

  /** "Usar mi ubicación actual": the browser asks for permission only now. */
  async useMyLocation(): Promise<void> {
    if (this.locating() === 'busy') return;
    this.locating.set('busy');
    try {
      const gps = await locate(this.document.defaultView?.navigator.geolocation);
      this.details.update(d => ({ ...d, gps, locationFrom: 'gps' }));
      this.locating.set('idle');
    } catch {
      // No permission, more than 10 s or no support: the order can still be sent.
      this.locating.set('failed');
    }
  }

  /** "Quitar": the location shown goes away; the other one, if any, stays. */
  removeLocation(): void {
    const shown = this.location();
    if (!shown) return;
    this.details.update(d =>
      shown.source === 'gps'
        ? { ...d, gps: null, locationFrom: splitZone(d.zone).link ? 'link' : null }
        : { ...d, zone: removeLink(d.zone, shown.url), locationFrom: d.gps ? 'gps' : null },
    );
  }

  // ── Sending (spec 09, 9.57–9.59) ────────────────────────────────────────────

  async sendOrder(): Promise<void> {
    // A double tap never opens two windows: one sending at a time, and a pause after opening.
    if (!this.canSend() || this.store.clock() - this.lastOpenedAt < DOUBLE_TAP_MS) return;
    const view = this.document.defaultView;
    if (!view) return;
    this.copied.set('idle');

    if (this.store.clock() - this.store.readAt() < FRESH_ENOUGH_MS) {
      this.open(openWhatsAppWindow(view, whatsappUrl(this.message())), this.message());
      return;
    }

    this.sendState.set('checking');
    const waiting = openWaitingWindow(view, this.t('cart.send.opening'), this.lang());
    // The cart never empties itself in the middle of sending.
    const result = await this.cart.holdWhileSending(this.readAgain(CHECK_TIMEOUT_MS));
    if (result !== 'same') {
      waiting?.close();
      this.sendState.set(result);
      this.focusStatus();
      return;
    }
    const message = this.message();
    if (waiting) {
      try {
        waiting.location.replace(whatsappUrl(message));
      } catch {
        waiting.close();
        this.open(null, message);
        return;
      }
    }
    this.open(waiting, message);
  }

  /** "Reintentar" after a blocked window: WhatsApp in this same tab; the cart, name and delivery stay. */
  openHere(): void {
    const message = this.blockedMessage() ?? this.message();
    this.markOpened();
    this.document.location.assign(whatsappUrl(message));
  }

  async copyMessage(): Promise<void> {
    const message = this.blockedMessage() ?? this.message();
    try {
      await this.document.defaultView!.navigator.clipboard.writeText(message);
      this.copied.set('done');
    } catch {
      // The text stays on screen, selectable.
      this.copied.set('failed');
    }
  }

  /** "Ya envié mi pedido, vaciar carrito". */
  clearAfterSending(): void {
    this.cart.clear();
    this.orderOpened.set(false);
    this.sendState.set('idle');
    this.blockedMessage.set(null);
    this.notices.set([]);
    this.priceNotice.set(null);
    try {
      this.session?.removeItem(ORDER_OPENED_KEY);
    } catch {
      // Nothing else to clear.
    }
  }

  private open(opened: Window | null, message: string): void {
    this.lastOpenedAt = this.store.clock();
    if (opened) {
      this.blockedMessage.set(null);
      this.sendState.set('opened');
      this.markOpened();
    } else {
      this.blockedMessage.set(message);
      this.sendState.set('blocked');
    }
    this.focusStatus();
  }

  private markOpened(): void {
    this.orderOpened.set(true);
    this.cart.markSent();
    try {
      this.session?.setItem(ORDER_OPENED_KEY, '1');
    } catch {
      // The button still shows on this visit.
    }
  }

  private focusStatus(): void {
    setTimeout(() => this.statusBox()?.nativeElement.focus());
  }

  /**
   * Reads products and promotions again and compares: "same" when the order can go as
   * shown; otherwise the cart shows what changed (expired promotion, new total, stock).
   */
  private async readAgain(limitMs?: number): Promise<SendState | 'same'> {
    this.ownReads++;
    try {
      return await this.compareAfterReading(limitMs);
    } finally {
      this.ownReads--;
      this.handledChange = this.store.lastChange()?.id ?? 0;
    }
  }

  private async compareAfterReading(limitMs?: number): Promise<SendState | 'same'> {
    const before = this.snapshot();
    const readAt = this.store.readAt();
    const work = this.store.retry();
    if (limitMs !== undefined && !(await withinTime(work, limitMs))) return 'timeout';
    await work;
    if (this.store.readAt() === readAt || this.store.status() !== 'ready') return 'failed';

    const check = checkCart(this.lines(), this.store.products());
    const after = this.snapshot();
    const promotionIds = new Set((this.store.catalogPricing().promotions ?? []).map(p => p.id));
    const expired = this.store.promotionsFailed() ? [] : before.promotions.filter(p => !promotionIds.has(p.id));

    if (expired.length) this.priceNotice.set({ kind: 'expired', names: expired.map(p => p.name).join(', ') });
    else if (Math.abs(after.total - before.total) > 0.005 || after.failed !== before.failed) this.priceNotice.set({ kind: 'priceChanged' });
    const changed = check.changed || check.notices.length > 0 || expired.length > 0 || Math.abs(after.total - before.total) > 0.005 || after.failed !== before.failed;
    return changed ? 'changed' : 'same';
  }

  private ownReads = 0;
  private handledChange = this.store.lastChange()?.id ?? 0;

  /** The notice for a change read in the background: what this cart cost and used before. */
  private noticeFor(before: CatalogChange['before']): void {
    const lines = this.items()
      .filter(i => !i.soldOut)
      .map(i => ({ id: i.product.id, quantity: i.line.quantity }));
    const products = new Map(before.products.map(p => [p.id, p]));
    const items = lines
      .filter(l => products.has(l.id))
      .map(l => ({ productId: l.id, listPrice: products.get(l.id)!.price, quantity: l.quantity }));
    const old = priceCart(items, before.promotionsFailed ? [] : before.pricing.promotions ?? []);
    const used = new Set<number>();
    old.kits.forEach(k => used.add(k.promotionId));
    old.lines.forEach(l => l.pricePromotionId !== null && used.add(l.pricePromotionId));
    const now = new Set((this.store.catalogPricing().promotions ?? []).map(p => p.id));
    const names = new Map((before.pricing.promotions ?? []).map(p => [p.id, p.name]));
    const expired = this.store.promotionsFailed() ? [] : Array.from(used).filter(id => !now.has(id));
    if (expired.length) {
      this.priceNotice.set({ kind: 'expired', names: expired.map(id => names.get(id) ?? '').filter(Boolean).join(', ') });
    } else if (items.length === lines.length && Math.abs(old.total - this.pricing().total) > 0.005) {
      this.priceNotice.set({ kind: 'priceChanged' });
    }
  }

  /** Total and the promotions it uses, to compare after reading again. */
  private snapshot(): { total: number; failed: boolean; promotions: { id: number; name: string }[] } {
    const pricing = this.pricing();
    const names = new Map((this.store.catalogPricing().promotions ?? []).map(p => [p.id, p.name]));
    const ids = new Set<number>();
    pricing.kits.forEach(k => ids.add(k.promotionId));
    pricing.lines.forEach(l => l.pricePromotionId !== null && ids.add(l.pricePromotionId));
    return {
      total: pricing.total,
      failed: this.store.promotionsFailed(),
      promotions: Array.from(ids).map(id => ({ id, name: names.get(id) ?? pricing.kits.find(k => k.promotionId === id)?.name ?? '' })),
    };
  }

  private readDismissed(): ReadonlySet<string> {
    try {
      const raw = this.session?.getItem(DISMISSED_KEY);
      const list = raw ? (JSON.parse(raw) as unknown) : [];
      return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  }
}
