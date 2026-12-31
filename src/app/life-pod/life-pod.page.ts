import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { CatalogStore } from '../core/catalog-data/catalog-store.service';
import { CatalogTextService, formatCount } from '../core/catalog-data/catalog-text.service';
import { HeaderComponent } from '../core/header/header.component';
import { PageMetaService } from '../core/services/page-meta.service';
import { LanguageService } from '../core/services/language.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { formatBs } from '../shared/ui/price/format-bs';
import { ecoIIIKits, lifePodColumns } from './life-pod-view';
import { ProductLinkPipe } from '../core/pipes/product-link.pipe';

/** Life Pod comparison (spec 09, 9.5 and 9.55; mockups LifePodWeb and LifePodMovil). */
import { PhotoComponent } from '../shared/ui/photo/photo.component';
@Component({
  selector: 'app-life-pod',
  imports: [ProductLinkPipe, IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent, PhotoComponent],
  templateUrl: './life-pod.page.html',
  styleUrls: ['./life-pod.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LifePodPage implements ViewWillEnter {
  readonly store = inject(CatalogStore);
  private readonly language = inject(LanguageService);
  readonly text = inject(CatalogTextService);
  private readonly pageMeta = inject(PageMetaService);

  constructor() {
    effect(() => this.pageMeta.set('lifePod'));
  }

  readonly columns = computed(() => {
    const prices = this.store.catalogPricing().prices;
    return lifePodColumns(this.store.models(), items => this.store.priceItems(items), p => prices?.get(p.id)?.price ?? p.price);
  });
  readonly kits = computed(() => ecoIIIKits(this.store.models(), this.store.promotionsFailed() ? [] : this.store.catalogPricing().kits));
  /** "En Eco Pro, Eco II y Eco III el precio es el del kit", only with the models that have one today. */
  readonly kitNote = computed(() => {
    const lang = this.lang();
    const labels = this.columns().filter(c => c.startIsKit).map(c => c.label);
    if (!labels.length) return null;
    const and = lang === 'en' ? ' and ' : ' y ';
    const models = labels.length > 1 ? labels.slice(0, -1).join(', ') + and + labels[labels.length - 1] : labels[0];
    return this.text.translateKey('lifePod.kitNote', { models });
  });
  readonly ecoII = computed(() => this.columns().find(c => c.label === 'Eco II')?.cartridge ?? null);

  ionViewWillEnter(): void {
    void this.store.ensureFresh();
  }

  retry(): void {
    void this.store.retry();
  }

  private lang(): 'es' | 'en' {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  }

  bs(amount: number | null): string {
    return amount === null ? '—' : formatBs(amount, this.lang());
  }

  puffs(value: number | null): string {
    return value === null ? '—' : this.text.translateKey('catalog.puffs', { count: formatCount(value, this.lang()) });
  }
}
