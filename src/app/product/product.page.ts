import { DOCUMENT, Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonicModule, ToastController, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { HeaderComponent } from '../core/header/header.component';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { CartService } from '../core/cart/cart.service';
import { CatalogStore } from '../core/catalog-data/catalog-store.service';
import { scoreText } from '../core/catalog-data/catalog-search';
import { CatalogTextService } from '../core/catalog-data/catalog-text.service';
import { timedOfferOf } from '../core/catalog-data/model-view';
import { FlavorType, FLAVOR_TYPES } from '../core/config/product-attributes';
import { whatsappUrl } from '../core/constants/store-info';
import { localizedProductName, spanishLine } from '../core/i18n/product-glossary';
import { Product } from '../core/models/product.model';
import { ProductNamePipe } from '../core/pipes/product-name.pipe';
import { BasePrice } from '../core/pricing/pricing-engine';
import { PageMetaService } from '../core/services/page-meta.service';
import { canonicalProductUrl, productIdFromAddress, productPath } from '../core/catalog-data/product-address';
import { LanguageService } from '../core/services/language.service';
import { PhotoComponent, PhotoFallbackDirective } from '../shared/ui/photo/photo.component';
import { PriceComponent } from '../shared/ui/price/price.component';
import { formatBs } from '../shared/ui/price/format-bs';
import { NotFoundContentComponent } from '../not-found/not-found-content.component';
import { BATTERY_CARTRIDGES, FITTING_NOTICE } from './content/compatibility';
import { comboSelection, productCombo } from './product-combo';
import { DISPOSABLE_CATEGORY_ID, NEEDS_E_LIQUID, REFILLABLE_CATEGORY_ID, Text, WARRANTY, contentOf } from './content/model-content';
import {
  BatteryOffer,
  SealedKitOffer,
  VariantView,
  addOptions,
  modelByName,
  modelOfProduct,
  variantsOf,
} from './product-view';
import { ProductLinkPipe } from '../core/pipes/product-link.pipe';

/** Variants shown before "Ver los N sabores" (mockup ProductoMovil). */
export const VARIANTS_FIRST = 9;

const LIFE_POD_CARTRIDGES = [
  'Cartucho Life Pod Eco Pro 8000 Puffs',
  'Cartucho Life Pod Eco II 10000 Puffs',
  'Cartucho Life Pod Eco III 20000 Puffs',
];
const LIFE_POD_MODELS = [...LIFE_POD_CARTRIDGES, 'Batería Life Pod Eco I', 'Batería Life Pod Eco II', 'Batería Life Pod Eco III + Adaptador Eco II', 'Kit Life Pod Eco III'];

type AddChoice = 'alone' | 'battery' | 'sealedKit';

/**
 * Product page, one per model (spec 09, phase 4; mockups ProductoWeb, ProductoMovil,
 * ProductoColorWeb and ProductoColorMovil). /product/<name>-<id> opens that variant
 * (spec 09, 4.2): only the number counts, and the address is corrected to the name.
 */
@Component({
  selector: 'app-product',
  imports: [ProductLinkPipe, IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, ProductNamePipe, PriceComponent, NotFoundContentComponent, PhotoComponent, PhotoFallbackDirective],
  templateUrl: './product.page.html',
  styleUrls: ['./product.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);
  private readonly cart = inject(CartService);
  private readonly toastCtrl = inject(ToastController);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  readonly store = inject(CatalogStore);
  readonly text = inject(CatalogTextService);

  /** Product of the address; the variant chosen on the page replaces it. */
  readonly selectedId = signal(productIdFromAddress(this.route.snapshot.paramMap.get('id')) ?? 0);
  /** Id in the address bar while this page shows it (another page may be on top). */
  private addressId = this.selectedId();

  /** Model shown on this page; if the variant chosen is turned off in the app, the model stays (9.85). */
  private readonly shownModelKey = signal<string | null>(null);
  readonly model = computed(() => {
    const models = this.store.models();
    const key = this.shownModelKey();
    return modelOfProduct(models, this.selectedId()) ?? (key ? models.find(m => m.key === key) ?? null : null);
  });
  readonly variants = computed(() => (this.model() ? variantsOf(this.model()!) : []));
  readonly selected = computed(() => this.variants().find(v => v.product.id === this.selectedId()) ?? null);
  /** The variant that was chosen and is no longer sold (another one is chosen instead). */
  readonly variantGone = signal<string | null>(null);
  /** The product was on screen and was turned off in the app: "ya no está disponible", announced. */
  readonly gone = computed(() => this.store.status() === 'ready' && !this.model() && this.shownModelKey() !== null);
  readonly hasVariants = computed(() => this.variants().some(v => v.name));
  readonly content = computed(() => (this.model() ? contentOf(this.model()!.name) : {}));

  // ── Variant picker ──────────────────────────────────────────────────────────
  readonly variantSearch = signal('');
  readonly variantType = signal<FlavorType | null>(null);
  readonly showAllVariants = signal(false);
  /** Search and flavor types only with many flavors. */
  readonly manyFlavors = computed(() => this.model()?.variantWord === 'flavors' && this.variants().length > VARIANTS_FIRST);
  readonly variantTypes = computed(() =>
    FLAVOR_TYPES.filter(t => this.variants().some(v => v.flavorTypes.includes(t))),
  );
  readonly filteredVariants = computed(() => {
    const term = this.variantSearch().trim();
    const type = this.variantType();
    // Available ones first, then the sold-out ones (marked), each in the app order.
    return this.variants()
      .filter(v => (!type || v.flavorTypes.includes(type)) && (!term || scoreText(term, v.name ?? v.product.name) !== null))
      .sort((a, b) => Number(b.available) - Number(a.available));
  });
  readonly browsing = computed(() => this.manyFlavors() && !this.variantSearch().trim() && !this.variantType() && !this.showAllVariants());
  readonly shownVariants = computed(() => {
    const list = this.filteredVariants();
    if (!this.browsing()) return list;
    const first = list.slice(0, VARIANTS_FIRST);
    const chosen = this.selected();
    return chosen && !first.includes(chosen) ? [...first, chosen] : first;
  });

  // ── Price ──────────────────────────────────────────────────────────────────
  readonly price = computed<BasePrice | null>(() => {
    const variant = this.selected();
    if (!variant) return null;
    return this.store.catalogPricing().prices?.get(variant.product.id) ?? { price: variant.product.price, listPrice: variant.product.price, promotionId: null };
  });
  readonly promotionEndsText = computed(() => {
    const offer = timedOfferOf(this.price()?.promotionId ?? null, this.store.catalogPricing());
    return offer ? this.text.offerUntil(offer) : null;
  });

  // ── Add ────────────────────────────────────────────────────────────────────
  readonly quantity = signal(1);
  readonly choice = signal<AddChoice>('alone');
  readonly chosenBatteryId = signal<number | null>(null);
  /**
   * "Elegir sabor" from /promotions: `?battery=` marks that battery (spec 09, 9.67). With its
   * name and number like an address (4.2); only the number counts, "36" also works.
   */
  private readonly preferredBatteryId = productIdFromAddress(this.route.snapshot.queryParamMap?.get('battery') ?? null);
  private preferredApplied = false;
  readonly limitReached = signal(false);

  readonly options = computed(() => {
    const model = this.model();
    const variant = this.selected();
    if (!model || !variant) return { offers: [], batteryInCart: false };
    const prices = this.store.catalogPricing().prices;
    return addOptions(model, variant, this.quantity(), {
      models: this.store.models(),
      cart: this.cart.lines(),
      priceItems: items => this.store.priceItems(items),
      basePrice: p => prices?.get(p.id)?.price ?? p.price,
      promotionsFailed: this.store.promotionsFailed(),
      kits: this.store.catalogPricing().kits,
      preferredBatteryId: this.preferredBatteryId,
    });
  });
  readonly batteryOffer = computed(() => this.options().offers.find((o): o is BatteryOffer => o.kind === 'battery') ?? null);
  readonly sealedKitOffer = computed(() => this.options().offers.find((o): o is SealedKitOffer => o.kind === 'sealedKit') ?? null);
  /** The battery to add: the one offered, or another available color of it. */
  readonly battery = computed<Product | null>(() => {
    const offer = this.batteryOffer();
    if (!offer) return null;
    return offer.batteryChoices.find(b => b.id === this.chosenBatteryId()) ?? offer.battery;
  });

  /** What "Agregar" adds, priced by the same engine as the cart. */
  readonly selection = computed(() => {
    const variant = this.selected();
    if (!variant) return null;
    const qty = this.quantity();
    const choice = this.choice();
    const kit = this.sealedKitOffer();
    const battery = this.battery();
    const items =
      choice === 'sealedKit' && kit
        ? [{ product: kit.kit, quantity: qty }]
        : choice === 'battery' && battery
          ? [{ product: variant.product, quantity: qty }, { product: battery, quantity: 1 }]
          : [{ product: variant.product, quantity: qty }];
    const pricing = this.store.priceItems(items.map(i => ({ productId: i.product.id, listPrice: i.product.price, quantity: i.quantity })));
    return { items, total: pricing.total };
  });

  /** Highest quantity: the stock of what is added (never shown as a number). */
  readonly maxQuantity = computed(() => {
    const variant = this.selected();
    if (!variant) return 0;
    const main = this.choice() === 'sealedKit' && this.sealedKitOffer() ? this.sealedKitOffer()!.kit : variant.product;
    return Math.max(0, main.stock - this.cart.quantityOf(main.id));
  });

  // ── Combo ("Llévalo en combo") ─────────────────────────────────────────────
  private readonly productsById = computed(() => new Map(this.store.products().map(p => [p.id, p])));
  /** Product chosen by the customer for each other group of the combo (group index → id). */
  readonly comboChosen = signal<ReadonlyMap<number, number>>(new Map());
  private readonly comboOffer = computed(() => {
    const variant = this.selected();
    const pricing = this.store.catalogPricing();
    if (!variant?.available || this.store.promotionsFailed() || !pricing.prices || !pricing.combos?.length) return null;
    const prices = pricing.prices;
    return productCombo(variant.product, {
      combos: pricing.combos,
      products: this.productsById(),
      basePrice: p => prices.get(p.id)?.price ?? p.price,
      priceItems: items => this.store.priceItems(items),
    });
  });
  /** The combo with what is chosen, its total and savings from the pricing engine. */
  readonly combo = computed(() => {
    const offer = this.comboOffer();
    const variant = this.selected();
    if (!offer || !variant) return null;
    const ids = this.comboChosen();
    const chosen = new Map(offer.others.map(g => [g.group, g.choices.find(p => p.id === ids.get(g.group)) ?? g.choices[0]]));
    const selection = comboSelection(offer, variant.product, chosen, items => this.store.priceItems(items));
    return selection ? { offer, chosen, selection } : null;
  });

  // ── Other pieces ───────────────────────────────────────────────────────────
  readonly cartridgeLinks = computed(() => {
    const model = this.model();
    if (!model) return [];
    return (BATTERY_CARTRIDGES[model.name] ?? [])
      .map(name => modelByName(this.store.models(), name))
      .filter((m): m is NonNullable<typeof m> => !!m && m.available);
  });
  readonly otherLifePods = computed(() => {
    const model = this.model();
    if (!model || !LIFE_POD_MODELS.includes(model.name)) return [];
    return LIFE_POD_CARTRIDGES.filter(name => name !== model.name)
      .map(name => modelByName(this.store.models(), name))
      .filter((m): m is NonNullable<typeof m> => !!m);
  });
  readonly isRefillable = computed(() => this.model()?.categoryId === REFILLABLE_CATEGORY_ID);
  /** "¿Se puede recargar?" in every disposable (9.84); no model is said to have a charging port. */
  readonly isDisposable = computed(() => this.model()?.categoryId === DISPOSABLE_CATEGORY_ID);

  private readonly pageMeta = inject(PageMetaService);

  constructor() {
    // Title and description with the name and price of the model (ES / EN).
    effect(() => {
      this.entered();
      const model = this.model();
      if (!model) {
        // A product that does not exist is not indexed (same as an unknown address).
        if (this.store.status() === 'ready') this.pageMeta.set('notFound', {}, { noindex: true });
        return;
      }
      const lang = this.lang();
      const product = this.selected()?.product;
      this.pageMeta.set(
        'product',
        { name: localizedProductName(model.name, lang), price: formatBs(model.price, lang) },
        { canonical: product ? canonicalProductUrl(product.id, product.name) : undefined },
      );
    });
    // The model shown is remembered; if its chosen variant is turned off, another one is chosen.
    effect(() => {
      const model = this.model();
      if (!model) return;
      untracked(() => {
        if (this.shownModelKey() !== model.key) this.shownModelKey.set(model.key);
        if (this.selected()) return;
        const gone = this.lastSelectedName;
        const next = this.variants().find(v => v.available) ?? this.variants()[0];
        if (!next) return;
        this.variantGone.set(gone);
        this.selectedId.set(next.product.id);
      });
    });
    effect(() => {
      const variant = this.selected();
      if (variant) this.lastSelectedName = this.variantLabel(variant);
    });
    // The address always has the name of the variant shown (old ids, wrong names, other flavor).
    effect(() => {
      const product = this.selected()?.product;
      if (product) untracked(() => this.correctAddress(product));
    });
    // The page reads its product id once; later variants replace the address.
    // A battery asked in the address is marked once, when its offer exists.
    effect(() => {
      const offer = this.batteryOffer();
      if (this.preferredApplied || this.preferredBatteryId === null || !offer) return;
      if (offer.battery.id !== this.preferredBatteryId) return;
      this.preferredApplied = true;
      untracked(() => {
        this.chosenBatteryId.set(offer.battery.id);
        this.choice.set('battery');
      });
    });
  }

  private lastSelectedName: string | null = null;

  /** Counts the times the page is shown, so going back to it sets its title and canonical again. */
  private readonly entered = signal(0);

  ionViewWillEnter(): void {
    this.entered.update(n => n + 1);
    void this.store.ensureFresh();
  }

  lang(): 'es' | 'en' {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  }

  t(text: Text): string {
    return text[this.lang()];
  }

  warranty(): string {
    return this.t(WARRANTY);
  }

  needsELiquid(): string {
    return this.t(NEEDS_E_LIQUID);
  }

  fittingNotice(offer: BatteryOffer): string | null {
    return offer.fitting ? this.t(FITTING_NOTICE[offer.fitting]) : null;
  }

  /** Variant name in the current language. */
  variantLabel(variant: VariantView): string {
    if (!variant.name) return localizedProductName(variant.product.name, this.lang());
    const local = localizedProductName(variant.product.name, this.lang());
    const match = local.match(/\(([^()]*)\)\s*$/);
    return match ? match[1] : variant.name;
  }

  /** Spanish page: the Spanish words under an English variant ("Sandía · Helado"). */
  spanishUnder(variant: VariantView): string | null {
    return this.lang() === 'es' ? spanishLine(variant.name) : null;
  }

  bs(amount: number): string {
    return formatBs(amount, this.lang());
  }

  choose(variant: VariantView): void {
    this.variantGone.set(null);
    this.selectedId.set(variant.product.id);
    this.quantity.set(1);
    this.limitReached.set(false);
    if (this.choice() === 'sealedKit') this.choice.set('alone');
    // The address follows the variant (effect above), without a new history entry (spec 09, 9.51).
  }

  /**
   * Replaces the address with the product's own, without reloading or a new history entry,
   * and keeping its parameters (?battery=…). Only while this page is the one in the address.
   */
  private correctAddress(product: Product): void {
    const [path, query = ''] = this.location.path().split('?');
    const segment = path.match(/^\/product\/([^/]+)$/)?.[1];
    if (!segment || productIdFromAddress(segment) !== this.addressId) return;
    const target = productPath(product.id, product.name);
    this.addressId = product.id;
    if (path !== target) this.location.replaceState(target, query);
  }

  setChoice(choice: AddChoice): void {
    this.choice.set(choice);
    this.quantity.set(Math.min(this.quantity(), Math.max(1, this.maxQuantity())));
  }

  less(): void {
    this.limitReached.set(false);
    this.quantity.set(Math.max(1, this.quantity() - 1));
  }

  more(): void {
    if (this.quantity() >= this.maxQuantity()) {
      this.limitReached.set(true);
      return;
    }
    this.quantity.set(this.quantity() + 1);
  }

  async add(): Promise<void> {
    const selection = this.selection();
    const variant = this.selected();
    if (!selection || !variant?.available) return;
    let added = 0;
    for (const item of selection.items) added += this.cart.add(item.product.id, item.quantity, item.product.stock);
    const name = localizedProductName(selection.items[0].product.name, this.lang());
    const toast = await this.toastCtrl.create({
      message: this.translate.instant(added ? 'product.addedToCartToast' : 'cart.noMoreStock', { productName: name }),
      duration: 1800,
      position: 'bottom',
      color: added ? 'success' : 'warning',
    });
    await toast.present();
    if (added) {
      this.quantity.set(1);
      this.choice.set('alone');
    }
  }

  chooseComboPart(group: number, productId: number): void {
    const chosen = new Map(this.comboChosen());
    chosen.set(group, productId);
    this.comboChosen.set(chosen);
  }

  /** Adds this product and what the combo still needs; the cart builds the combo. */
  async addCombo(): Promise<void> {
    const combo = this.combo();
    if (!combo) return;
    let added = 0;
    for (const part of combo.selection.parts) added += this.cart.add(part.product.id, part.quantity, part.product.stock);
    const toast = await this.toastCtrl.create({
      message: this.translate.instant(added ? 'product.combo.added' : 'cart.noMoreStock', { name: combo.offer.promotion.name }),
      duration: 1800,
      position: 'bottom',
      color: added ? 'success' : 'warning',
    });
    await toast.present();
  }

  /** Always in Spanish, with the exact name of the app (spec 09, 4.7). */
  askOnWhatsApp(product: Product): void {
    const message = `Hola Drakarys, ¿cuándo llega ${product.name}?`;
    this.document.defaultView?.open(whatsappUrl(message), '_blank', 'noopener');
  }

  retry(): void {
    void this.store.retry();
  }

  selectVariantSearch(value: string): void {
    this.variantSearch.set(value);
  }

  toggleType(type: FlavorType | null): void {
    this.variantType.set(this.variantType() === type ? null : type);
  }
}
