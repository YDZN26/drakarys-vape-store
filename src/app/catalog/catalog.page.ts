import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { IonContent, IonicModule, ViewDidEnter, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map } from 'rxjs/operators';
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
import { SearchResult, searchCatalog } from '../core/catalog-data/catalog-search';
import { keepInPlace } from '../core/catalog-data/keep-in-place';
import { ModelView } from '../core/catalog-data/model-view';
import { CatalogTextService } from '../core/catalog-data/catalog-text.service';
import { CatalogAddress, CatalogQuery, catalogAddressOf, catalogQueryParams, emptyQuery, parseCatalogQuery } from '../core/catalog-data/catalog-url';
import { CATEGORY_SLUGS, canonicalCategoryUrl, categoryPath } from '../core/catalog-data/category-address';
import { SITE_ORIGIN } from '../core/catalog-data/product-address';
import { CategoryLinkPipe } from '../core/pipes/category-link.pipe';
import { NotFoundContentComponent } from '../not-found/not-found-content.component';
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
import { revealActive } from './strip-scroll';

/** Categories with a description confirmed by Daniel (spec 09, 9.50, 9.83 and 9.84): all seven. */
const DESCRIBED_CATEGORIES = [2, 23, 5, 24, 4, 1, 3];
const DISPOSABLES = 2;
const REFILLABLES = 1;
/** Bases libres and Sales: "¿No sabes cuál usa tu equipo?", the guide and the other one (9.83). */
export const LIQUID_PAIR: Readonly<Record<number, number>> = { 5: 24, 24: 5 };
/** Categories whose models have puff ranges: while loading, the phone keeps the place of the buttons. */
const DURATION_CATEGORIES = [2];

interface Chip {
  label: string;
  remove: Partial<CatalogFilters>;
}

/**
 * Catalog (spec 09, phase 3): one card per model, filters, sort and count, all in
 * the page address. /catalog/<category> (4.2) shows a category, /catalog?search= the
 * search results. One page for all of them: the category comes from the address.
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
    CategoryLinkPipe,
    NotFoundContentComponent,
  ],
  templateUrl: './catalog.page.html',
  styleUrls: ['./catalog.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPage implements ViewWillEnter, ViewDidEnter {
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  readonly store = inject(CatalogStore);
  readonly text = inject(CatalogTextService);

  private readonly content = viewChild(IonContent);
  private readonly filtersButton = viewChild<ElementRef<HTMLButtonElement>>('filtersButton');
  private readonly sheetTitle = viewChild<ElementRef<HTMLElement>>('sheetTitle');
  private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');
  private readonly injector = inject(Injector);

  /**
   * The catalog address (category and parameters). Read from the router, so it follows the
   * address while this page is shown and keeps the last one while a product is on top.
   */
  private readonly address = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => catalogAddressOf(this.router.parseUrl(e.urlAfterRedirects))),
      filter((a): a is CatalogAddress => a !== null),
    ),
    { initialValue: this.initialAddress() },
  );
  private readonly categoryList = toSignal(inject(CategoryService).getCategories());
  readonly categories = computed(() => this.categoryList() ?? []);

  readonly query = computed<CatalogQuery>(() => parseCatalogQuery(this.address().params, this.address().segment));
  /**
   * While the phone filter screen is open, changes go to a draft and reach the address
   * when it closes (X, "Ver N modelos", Escape or the back button), so the back button
   * never loses them.
   */
  private readonly sheetDraft = signal<CatalogFilters | null>(null);
  readonly filters = computed(() => this.sheetDraft() ?? this.query().filters);
  readonly category = computed(() => this.categories().find(c => c.id === this.query().categoryId) ?? null);
  /**
   * A category that does not exist shows the page not found (4.2). The six with a fixed
   * name exist before the list arrives; if the list could not be read, no other is refused.
   */
  readonly categoryMissing = computed(() => {
    const query = this.query();
    if (!query.categoryAsked || query.search) return false;
    const id = query.categoryId;
    if (id === null) return true;
    if (CATEGORY_SLUGS.has(id)) return false;
    const list = this.categoryList();
    return !!list?.length && !list.some(c => c.id === id);
  });
  /** From the address, so it shows before the categories arrive (nothing moves later). */
  readonly description = computed(() => {
    const id = this.query().categoryId;
    return id && DESCRIBED_CATEGORIES.includes(id) ? `catalog.description.${id}` : null;
  });
  /** The other liquid category (Bases libres ↔ Sales), with its address and name. */
  readonly liquidPair = computed(() => {
    const id = this.query().categoryId;
    const other = id && !this.query().search ? LIQUID_PAIR[id] : undefined;
    if (!other) return null;
    this.language.lang();
    const name = this.categories().find(c => c.id === other)?.name ?? '';
    return { path: categoryPath(other, name), name: this.language.getCategoryDisplayName(other, name) };
  });
  /**
   * Disposables and refillables are not confused (9.84): the charging-port notice and a link
   * to Recargables in Desechables; a link to Desechables in Recargables.
   */
  readonly related = computed(() => {
    const id = this.query().categoryId;
    const other = id === DISPOSABLES ? REFILLABLES : id === REFILLABLES ? DISPOSABLES : null;
    if (!other || this.query().search) return null;
    const name = this.categories().find(c => c.id === other)?.name ?? '';
    return {
      notice: id === DISPOSABLES ? 'catalog.related.disposableNotice' : null,
      key: id === DISPOSABLES ? 'catalog.related.toRefillables' : 'catalog.related.toDisposables',
      path: categoryPath(other, name),
    };
  });
  readonly keepDurationsPlace = computed(() => DURATION_CATEGORIES.includes(this.query().categoryId ?? 0));

  readonly scoped = computed(() => {
    const id = this.query().categoryId;
    return this.store.models().filter(m => !id || m.categoryId === id);
  });
  readonly facets = computed(() => buildFacets(this.scoped(), this.filters()));
  /** The list as it would be shown from scratch; its length is the count shown. */
  readonly freshShown = computed(() => sortModels(applyFilters(this.scoped(), this.filters()), this.query().sort));
  /** What is on screen: the same view updated with new data keeps its places (9.85). */
  private readonly view = computed(() => `${this.query().categoryId ?? ''}|${this.query().sort ?? ''}|${JSON.stringify(this.filters())}`);
  readonly shown = linkedSignal<{ view: string; fresh: ModelView[]; scoped: ModelView[] }, ModelView[]>({
    source: () => ({ view: this.view(), fresh: this.freshShown(), scoped: this.scoped() }),
    computation: (source, previous) => {
      if (!previous || previous.source.view !== source.view) return source.fresh;
      const all = new Set(applyFilters(source.scoped, { ...this.filters(), soldOut: true }));
      const soldOut = new Map(Array.from(all).filter(m => !m.available).map(m => [m.key, m]));
      return keepInPlace(previous.value, source.fresh, soldOut, m => m.key);
    },
  });
  readonly sortOptions = computed(() => sortOptionsFor(this.scoped()));
  readonly activeCount = computed(() => activeFilterCount(this.filters()));
  readonly chips = computed(() => this.buildChips());

  readonly search = computed(() => this.query().search);
  /** The same search with new data keeps its places; a model that sold out stays marked (9.85). */
  readonly searchResult = linkedSignal<{ term: string; models: ModelView[] }, SearchResult | null>({
    source: () => ({ term: this.search(), models: this.store.models() }),
    computation: (source, previous) => {
      if (!source.term) return null;
      const fresh = searchCatalog(source.models, source.term);
      const before = previous?.source.term === source.term ? previous.value : null;
      if (!before) return fresh;
      const byKey = new Map(source.models.map(m => [m.key, m]));
      const soldOut = new Map(
        before.hits
          .map(hit => ({ ...hit, model: byKey.get(hit.model.key)! }))
          .filter(hit => hit.model && !hit.model.available)
          .map(hit => [hit.model.key, hit]),
      );
      return { ...fresh, hits: keepInPlace(before.hits, fresh.hits, soldOut, hit => hit.model.key) };
    },
  });

  readonly sheetOpen = signal(false);
  private readonly document = inject(DOCUMENT);
  private sheetHistoryEntry = false;
  readonly skeletons = Array.from({ length: 8 }, (_, i) => i);

  private readonly pageMeta = inject(PageMetaService);

  constructor() {
    // Title, description and canonical address of each category (4.2); the canonical has no filters.
    effect(() => {
      const query = this.query();
      if (this.categoryMissing()) {
        this.pageMeta.set('notFound', {}, { noindex: true });
      } else if (query.search) {
        this.pageMeta.set('catalog');
      } else if (query.categoryId) {
        const id = query.categoryId;
        const name = this.category()?.name ?? '';
        const shown = this.language.getCategoryDisplayName(id, name);
        if (!shown) return; // a new category before the list arrives
        this.pageMeta.set('catalogCategory', { category: shown }, { canonical: canonicalCategoryUrl(id, name) });
      } else {
        this.pageMeta.set('catalog', {}, { canonical: SITE_ORIGIN + '/catalog' });
      }
    });
    // An old (?categoryId=) or misspelled category address becomes the category's own,
    // without reloading or a new history entry, keeping the other parameters.
    effect(() => {
      const query = this.query();
      const address = this.address();
      const id = query.categoryId;
      if (!id || query.search || this.categoryMissing()) return;
      const fixed = CATEGORY_SLUGS.has(id);
      const category = this.category();
      if (!fixed && !category) return; // a new category: its name arrives with the list
      const path = categoryPath(id, category?.name);
      const current = '/catalog' + (address.segment !== null ? '/' + address.segment : '');
      if (current === path && !('categoryId' in address.params)) return;
      untracked(() => {
        const here = catalogAddressOf(this.router.parseUrl(this.router.url));
        if (!here || here.segment !== address.segment) return; // another page is shown
        const { categoryId: _old, ...rest } = address.params;
        void this.router.navigate([path], { queryParams: rest, replaceUrl: true });
      });
    });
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

    // The phone strip shows the active category whole (9.82), after it is drawn.
    effect(() => {
      this.query().categoryId;
      this.search();
      this.categories();
      untracked(() => this.revealActiveCategory());
    });

    // A change made in the app does not move what the customer is looking at (9.85): the
    // card at the top of the screen keeps its place (Ionic's scroller does not do it itself).
    let models = this.store.models();
    effect(() => {
      const now = this.store.models();
      if (now === models) return;
      models = now;
      untracked(() => this.holdScrollPosition());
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

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private scroller: HTMLElement | null = null;

  /** Before the new data is drawn: the first card on screen; after: the scroll moves by what it moved. */
  private holdScrollPosition(): void {
    const scroller = this.scroller;
    if (!scroller) return;
    const top = scroller.getBoundingClientRect().top;
    const anchor = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('app-model-card, .results__list > li')).find(
      card => card.getBoundingClientRect().top >= top,
    );
    if (!anchor) return;
    const before = anchor.getBoundingClientRect().top;
    afterNextRender(
      {
        write: () => {
          if (!anchor.isConnected) return;
          const moved = anchor.getBoundingClientRect().top - before;
          if (Math.abs(moved) >= 1) scroller.scrollTop += moved;
        },
      },
      { injector: this.injector },
    );
  }

  ionViewDidEnter(): void {
    void this.content()
      ?.getScrollElement()
      .then(element => (this.scroller = element))
      .catch(() => undefined);
    this.revealActiveCategory();
  }

  private revealActiveCategory(): void {
    afterNextRender(
      () => {
        const strip = this.strip()?.nativeElement;
        if (strip) revealActive(strip, this.document.defaultView);
      },
      { injector: this.injector },
    );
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

  /** Filters and sort replace the address (no new history entry); the category stays in the path. */
  private navigate(query: CatalogQuery): void {
    const path = categoryPath(query.categoryId, this.category()?.name);
    void this.router.navigate([path], { queryParams: catalogQueryParams(query), replaceUrl: true });
  }

  /** The address being opened when the page is created (the navigation has not ended yet). */
  private initialAddress(): CatalogAddress {
    const tree = this.router.getCurrentNavigation()?.finalUrl ?? this.router.parseUrl(this.router.url);
    return catalogAddressOf(tree) ?? { segment: null, params: {} };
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
