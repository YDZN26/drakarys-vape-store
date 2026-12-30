import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { IonicModule, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { CategoryService } from '../catalog/services/category.service';
import { ModelCardComponent } from '../catalog/model-card/model-card.component';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { CatalogStore } from '../core/catalog-data/catalog-store.service';
import { CatalogTextService, formatCount } from '../core/catalog-data/catalog-text.service';
import { isAvailable } from '../core/catalog-data/model-grouping';
import { promotionList, timedStrip } from '../core/catalog-data/promotion-list';
import { HeaderComponent } from '../core/header/header.component';
import { localizedProductName } from '../core/i18n/product-glossary';
import { CategoryNamePipe } from '../core/pipes/category-name.pipe';
import { ProductNamePipe } from '../core/pipes/product-name.pipe';
import { LanguageService } from '../core/services/language.service';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { lifePodColumns } from '../life-pod/life-pod-view';
import { KitOfferCardComponent } from '../promotions/kit-offer-card.component';
import { PriceComponent } from '../shared/ui/price/price.component';
import { formatBs } from '../shared/ui/price/format-bs';
import { DISPOSABLE_CATEGORY_ID } from '../finder/finder-view';
import { COVER_LABEL, brandCards, categoryCards, durationCards, featuredModels, homeCover, sealedKit } from './home-view';
import { ProductLinkPipe } from '../core/pipes/product-link.pipe';
import { CategoryLinkPipe } from '../core/pipes/category-link.pipe';

/** Photos of the cover: up to 5 different flavors of the cover model. */
const COVER_PHOTOS = 5;

/**
 * New home (spec 09, 9.65–9.66; mockups Main and InicioWeb). Every number and price comes
 * from the database and the pricing service. It sits behind the age check as before (9.25).
 */
@Component({
  selector: 'app-home',
  imports: [ProductLinkPipe, CategoryLinkPipe,
    IonicModule,
    RouterLink,
    TranslatePipe,
    HeaderComponent,
    SiteFooterComponent,
    BottomNavComponent,
    ModelCardComponent,
    KitOfferCardComponent,
    PriceComponent,
    CategoryNamePipe,
    ProductNamePipe,
  ],
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements ViewWillEnter {
  readonly store = inject(CatalogStore);
  readonly text = inject(CatalogTextService);
  private readonly language = inject(LanguageService);
  private readonly meta = inject(PageMetaService);

  readonly disposablesId = DISPOSABLE_CATEGORY_ID;
  // Seven, as the categories (9.83): nothing moves when they arrive.
  readonly skeletons = [0, 1, 2, 3, 4, 5, 6];

  private readonly categories = toSignal(inject(CategoryService).getCategories(), { initialValue: [] });
  private readonly models = computed(() => (this.store.status() === 'ready' ? this.store.models() : []));
  private readonly promotions = computed(() =>
    promotionList(this.models(), this.store.products(), this.store.catalogPricing(), items => this.store.priceItems(items), this.store.promotionsFailed(), new Date(this.store.clock())),
  );

  readonly cover = computed(() => homeCover(this.models()));
  readonly coverPhotos = computed(() => {
    const model = this.cover()?.model;
    if (!model) return [];
    const photos = model.variants.filter(isAvailable).map(v => v.imageUrl || v.images?.find(Boolean) || null);
    return Array.from(new Set(photos.filter((p): p is string => !!p))).slice(0, COVER_PHOTOS);
  });
  readonly strip = computed(() => timedStrip(this.promotions().timed));
  readonly stripPhoto = computed(() => {
    const first = this.strip()?.offers[0];
    return first ? first.product.imageUrl || first.product.images?.find(Boolean) || first.model.photo : null;
  });
  /** Each category with its own photo, none from the section just before (cover and strip). */
  /** Category photos that finished loading: until then (or if one fails) the color card shows. */
  readonly loadedPhotos = signal<ReadonlySet<string>>(new Set());

  photoLoaded(src: string): void {
    this.loadedPhotos.update(set => new Set(set).add(src));
  }

  readonly categoryCards = computed(() => categoryCards(this.categories(), this.models(), [...this.coverPhotos(), this.stripPhoto()]));
  readonly lifePod = computed(() => {
    const prices = this.store.catalogPricing().prices;
    return lifePodColumns(this.models(), items => this.store.priceItems(items), p => prices?.get(p.id)?.price ?? p.price).filter(
      c => c.battery?.available && c.cartridge?.available,
    );
  });
  readonly sealedKit = computed(() => sealedKit(this.models()));
  readonly durations = computed(() => durationCards(this.models()));
  readonly kits = computed(() => this.promotions().kits);
  readonly featured = computed(() => featuredModels(this.models()));
  readonly brands = computed(() => brandCards(this.models()));

  constructor() {
    effect(() => this.meta.set('home'));
  }

  ionViewWillEnter(): void {
    void this.store.ensureFresh();
  }

  retry(): void {
    void this.store.retry();
  }

  lang(): 'es' | 'en' {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  }

  bs(amount: number): string {
    return formatBs(amount, this.lang());
  }

  count(value: number): string {
    return formatCount(value, this.lang());
  }

  /** "Life Pod Eco II en 2 sabores" for the cover, or the name of the featured model. */
  coverTitle(): string {
    const cover = this.cover();
    if (!cover) return '';
    if (cover.isCover) {
      const key = cover.flavors === 1 ? 'home.cover.title.one' : 'home.cover.title.many';
      return this.text.translateKey(key, { model: COVER_LABEL, count: cover.flavors });
    }
    return localizedProductName(cover.model.name, this.lang());
  }

  coverText(): string {
    const cover = this.cover();
    if (!cover) return '';
    if (cover.isCover && cover.model.duration) {
      return this.text.translateKey('home.cover.text', { puffs: this.count(cover.model.duration), price: this.bs(cover.model.price) });
    }
    return [this.text.info(cover.model), this.bs(cover.model.price)].filter(Boolean).join(', ');
  }

  modelsCount(count: number): string {
    return this.text.translateKey(count === 1 ? 'home.models.one' : 'home.models.many', { count });
  }
}
