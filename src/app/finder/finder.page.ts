import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonicModule, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { CatalogStore } from '../core/catalog-data/catalog-store.service';
import { CatalogTextService, formatCount } from '../core/catalog-data/catalog-text.service';
import { ModelView } from '../core/catalog-data/model-view';
import { HeaderComponent } from '../core/header/header.component';
import { ProductNamePipe } from '../core/pipes/product-name.pipe';
import { LanguageService } from '../core/services/language.service';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { formatBs } from '../shared/ui/price/format-bs';
import { PriceComponent } from '../shared/ui/price/price.component';
import { BUDGETS, BUDGET_LIMITS, BUDGET_SLUGS, Budget, FINDER_USES, FinderOption, FinderUse, finderOptions, finderResult, parseFinder } from './finder-view';
import { ProductLinkPipe, ProductRefPipe } from '../core/pipes/product-link.pipe';

/** Options shown before "Ver más opciones". */
export const FINDER_FIRST = 6;

/**
 * /finder (spec 09, 9.67; mockups GuiaWeb / GuiaMovil): two questions, the options of the
 * store change as you choose. The choice lives in the address: /finder?use=cartridge&budget=de-150-a-300.
 */
import { PhotoComponent, PhotoFallbackDirective } from '../shared/ui/photo/photo.component';
@Component({
  selector: 'app-finder',
  imports: [ProductLinkPipe, ProductRefPipe, IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent, PriceComponent, ProductNamePipe, PhotoComponent, PhotoFallbackDirective],
  templateUrl: './finder.page.html',
  styleUrls: ['./finder.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinderPage implements ViewWillEnter {
  readonly store = inject(CatalogStore);
  readonly text = inject(CatalogTextService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly meta = inject(PageMetaService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  readonly uses = FINDER_USES;
  readonly budgets = BUDGETS;
  readonly showAll = signal(false);

  readonly choice = computed(() => parseFinder(this.query()?.get('use') ?? null, this.query()?.get('budget') ?? null));

  private readonly context = computed(() => {
    const pricing = this.store.catalogPricing();
    return {
      priceItems: (items: Parameters<CatalogStore['priceItems']>[0]) => this.store.priceItems(items),
      basePrice: (p: { id: number; price: number }) => pricing.prices?.get(p.id)?.price ?? p.price,
      kits: this.store.promotionsFailed() ? [] : pricing.kits,
    };
  });

  /** Every option of each use (for the photos of the first question and the results). */
  readonly byUse = computed(() => {
    const models = this.store.status() === 'ready' ? this.store.models() : [];
    const ctx = this.context();
    return new Map(FINDER_USES.map(u => [u, finderOptions(u, models, ctx)] as [FinderUse, FinderOption[]]));
  });

  readonly result = computed(() => {
    const { use, budget } = this.choice();
    return use ? finderResult(this.byUse().get(use) ?? [], budget) : null;
  });

  readonly shown = computed(() => {
    const options = this.result()?.options ?? [];
    return this.showAll() ? options : options.slice(0, FINDER_FIRST);
  });

  constructor() {
    effect(() => this.meta.set('finder'));
  }

  ionViewWillEnter(): void {
    void this.store.ensureFresh();
  }

  retry(): void {
    void this.store.retry();
  }

  choose(change: { use?: FinderUse; budget?: Budget }): void {
    const current = this.choice();
    const use = change.use ?? current.use;
    const budget = change.budget ?? current.budget;
    this.showAll.set(false);
    void this.router.navigate([], {
      queryParams: { use, budget: budget === null ? null : BUDGET_SLUGS[budget] },
      replaceUrl: true,
    });
  }

  photoOf(use: FinderUse): string | null {
    return this.byUse().get(use)?.find(o => o.model.photo)?.model.photo ?? null;
  }

  /** The brand, or the first word of the model when it has no known brand. */
  noPhotoLabel(model: ModelView): string {
    return model.brand ?? model.name.split(/\s+/)[0];
  }

  budgetLabel(budget: Budget): string {
    const lang = this.lang();
    const [low, high] = BUDGET_LIMITS.map(n => formatBs(n, lang));
    // "Bs. 150 a 300": the middle range says "Bs." once (the limits do not change).
    return this.text.translateKey(`finder.budget.${budget}`, { low, high, highNumber: formatCount(BUDGET_LIMITS[1], lang) });
  }

  bs(amount: number): string {
    return formatBs(amount, this.lang());
  }

  private lang(): 'es' | 'en' {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  }
}
