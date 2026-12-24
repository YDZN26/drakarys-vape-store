import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { IonContent, IonicModule, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs/operators';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { CatalogStore } from '../core/catalog-data/catalog-store.service';
import {
  CatalogFilters,
  NO_FILTERS,
  DurationKey,
  activeFilterCount,
  applyFilters,
  buildFacets,
  sortModels,
  sortOptionsFor,
  SortKey,
} from '../core/catalog-data/catalog-filters';
import { searchCatalog } from '../core/catalog-data/catalog-search';
import { CatalogTextService } from '../core/catalog-data/catalog-text.service';
import { CatalogQuery, catalogQueryParams, emptyQuery, parseCatalogQuery } from '../core/catalog-data/catalog-url';
import { StoreClosedNoticeComponent } from '../core/store-hours/store-closed-notice.component';
import { FlavorType } from '../core/config/product-attributes';
import { HeaderComponent } from '../core/header/header.component';
import { CategoryNamePipe } from '../core/pipes/category-name.pipe';
import { PageMetaService } from '../core/services/page-meta.service';
import { LanguageService } from '../core/services/language.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { formatBs } from '../shared/ui/price/format-bs';
import { CatalogFiltersComponent } from './filters/catalog-filters.component';
import { ModelCardComponent } from './model-card/model-card.component';
import { SearchResultsComponent } from './search-results/search-results.component';
import { CategoryService } from './services/category.service';

/** Categories with a description confirmed by Daniel (spec 09, 9.50). */
const DESCRIBED_CATEGORIES = [2];
/** Categories whose models have puff ranges: while loading, the phone keeps the place of the buttons. */
const DURATION_CATEGORIES = [2];

interface Chip {
  label: string;
  remove: Partial<CatalogFilters>;
}

function toParams(map: ParamMap): Record<string, string> {
  const params: Record<string, string> = {};
  map.keys.forEach(key => (params[key] = map.get(key) ?? ''));
  return params;
}

/**
 * Catalog (spec 09, phase 3): one card per model, filters, sort and count, all in
 * the page address. /catalog?search= shows the search results.
 */
@Component({
  selector: 'app-catalog',
  imports: [
    IonicModule,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    HeaderComponent,
    SiteFooterComponent,
    BottomNavComponent,
    CategoryNamePipe,
    ModelCardComponent,
    CatalogFiltersComponent,
    SearchResultsComponent,
    StoreClosedNoticeComponent,
  ],
  templateUrl: './catalog.page.html',
  styleUrls: ['./catalog.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  readonly store = inject(CatalogStore);
  readonly text = inject(CatalogTextService);

  private readonly content = viewChild(IonContent);
  private readonly filtersButton = viewChild<ElementRef<HTMLButtonElement>>('filtersButton');
  private readonly sheetTitle = viewChild<ElementRef<HTMLElement>>('sheetTitle');

  private readonly params = toSignal(this.route.queryParamMap.pipe(map(toParams)), {
    initialValue: toParams(this.route.snapshot.queryParamMap),
  });
  readonly categories = toSignal(inject(CategoryService).getCategories(), { initialValue: [] });

  readonly query = computed<CatalogQuery>(() => parseCatalogQuery(this.params()));
  /**
   * While the phone filter screen is open, changes go to a draft and reach the address
   * when it closes (X, "Ver N modelos", Escape or the back button), so the back button
   * never loses them.
   */
  private readonly sheetDraft = signal<CatalogFilters | null>(null);
  readonly filters = computed(() => this.sheetDraft() ?? this.query().filters);
  /** A category id that does not exist shows the whole catalog (9.48). */
  readonly category = computed(() => this.categories().find(c => c.id === this.query().categoryId) ?? null);
  /** From the address, so it shows before the categories arrive (nothing moves later). */
  readonly description = computed(() => {
    const id = this.query().categoryId;
    return id && DESCRIBED_CATEGORIES.includes(id) ? `catalog.description.${id}` : null;
  });
  readonly keepDurationsPlace = computed(() => DURATION_CATEGORIES.includes(this.query().categoryId ?? 0));

  readonly scoped = computed(() => {
    const id = this.category()?.id;
    return this.store.models().filter(m => id === undefined || m.categoryId === id);
  });
  readonly facets = computed(() => buildFacets(this.scoped(), this.filters()));
  readonly shown = computed(() => sortModels(applyFilters(this.scoped(), this.filters()), this.query().sort));
  readonly sortOptions = computed(() => sortOptionsFor(this.scoped()));
  readonly activeCount = computed(() => activeFilterCount(this.filters()));
  readonly chips = computed(() => this.buildChips());

  readonly search = computed(() => this.query().search);
  readonly searchResult = computed(() => (this.search() ? searchCatalog(this.store.models(), this.search()) : null));

  readonly sheetOpen = signal(false);
  private readonly document = inject(DOCUMENT);
  private sheetHistoryEntry = false;
  readonly skeletons = Array.from({ length: 8 }, (_, i) => i);

  private readonly pageMeta = inject(PageMetaService);

  constructor() {
    effect(() => this.pageMeta.set('catalog'));
    // A new category or search (header, strip, panel) starts at the top; coming back
    // from a product keeps the page as it was (Ionic keeps it in its stack).
    let last: string | null = null;
    effect(() => {
      const key = `${this.query().categoryId ?? ''}|${this.search()}`;
      if (last !== null && key !== last) {
        untracked(() => {
          void this.content()?.scrollToTop(0);
          this.sheetDraft.set(null);
          this.sheetOpen.set(false);
        });
      }
      last = key;
    });

    // The phone back button closes the filter screen, as in the search panel.
    const win = this.document.defaultView;
    const onPopState = () => {
      if (this.sheetOpen()) {
        this.sheetHistoryEntry = false;
        this.finishSheet();
      }
    };
    win?.addEventListener('popstate', onPopState);
    inject(DestroyRef).onDestroy(() => win?.removeEventListener('popstate', onPopState));
  }

  ionViewWillEnter(): void {
    void this.store.ensureFresh();
  }

  update(patch: Partial<CatalogFilters>): void {
    if (this.sheetDraft()) {
      this.sheetDraft.set({ ...this.filters(), ...patch });
      return;
    }
    this.navigate({ ...this.query(), filters: { ...this.filters(), ...patch } });
  }

  setSort(sort: string): void {
    this.navigate({ ...this.query(), sort: sort as SortKey });
  }

  clearFilters(): void {
    if (this.sheetDraft()) {
      this.sheetDraft.set({ ...NO_FILTERS });
      return;
    }
    this.navigate({ ...emptyQuery(this.query().categoryId), sort: this.query().sort });
  }

  toggleDuration(key: DurationKey): void {
    const current = this.filters().durations;
    this.update({ durations: current.includes(key) ? current.filter(k => k !== key) : [...current, key] });
  }

  openSheet(): void {
    // A history entry with the SAME address: the back button closes the screen only.
    const history = this.document.defaultView?.history;
    if (history) {
      history.pushState({ ...(history.state ?? {}), dkFilterScreen: true }, '', this.document.location.href);
      this.sheetHistoryEntry = true;
    }
    this.sheetDraft.set(this.filters());
    this.sheetOpen.set(true);
    setTimeout(() => this.sheetTitle()?.nativeElement.focus());
  }

  /** X, "Ver N modelos" and Escape: drop the extra history entry; popstate finishes. */
  closeSheet(): void {
    if (!this.sheetOpen()) return;
    if (this.sheetHistoryEntry) {
      this.sheetHistoryEntry = false;
      this.document.defaultView?.history.back();
      return;
    }
    this.finishSheet();
  }

  /** Closes the screen and puts its filters in the address. */
  private finishSheet(): void {
    const draft = this.sheetDraft();
    this.sheetDraft.set(null);
    this.sheetOpen.set(false);
    // After the router has handled the back button (it starts its own navigation to
    // the same address on popstate); otherwise that navigation would replace this one.
    setTimeout(() => {
      if (draft) this.navigate({ ...this.query(), filters: draft });
      this.filtersButton()?.nativeElement.focus();
    });
  }

  onSheetKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') this.closeSheet();
  }

  retry(): void {
    void this.store.retry();
  }

  countText(count: number): string {
    this.language.lang();
    const amount = count === 1 ? 'one' : 'many';
    return this.text.translateKey(`catalog.count.${this.filters().soldOut ? 'models' : 'available'}.${amount}`, { count });
  }

  private navigate(query: CatalogQuery): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: catalogQueryParams(query), replaceUrl: true });
  }

  private buildChips(): Chip[] {
    const f = this.filters();
    const lang = this.language.lang() === 'en' ? 'en' : 'es';
    const t = (key: string, params?: object) => this.text.translateKey(key, params);
    const chips: Chip[] = [];
    f.durations.forEach(d =>
      chips.push({ label: `${t('catalog.duration.' + d)} puffs`, remove: { durations: f.durations.filter(x => x !== d) } }),
    );
    f.brands.forEach(b => chips.push({ label: b, remove: { brands: f.brands.filter(x => x !== b) } }));
    f.flavors.forEach((type: FlavorType) =>
      chips.push({ label: t('catalog.flavor.' + type), remove: { flavors: f.flavors.filter(x => x !== type) } }),
    );
    if (f.maxPrice !== null) {
      chips.push({ label: t('catalog.filters.priceValue', { price: formatBs(f.maxPrice, lang) }), remove: { maxPrice: null } });
    }
    if (f.promotion) chips.push({ label: t('catalog.filters.promotion'), remove: { promotion: false } });
    if (f.soldOut) chips.push({ label: t('catalog.filters.soldOut'), remove: { soldOut: false } });
    return chips;
  }
}
