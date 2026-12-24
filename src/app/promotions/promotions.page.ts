import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule, ViewWillEnter } from '@ionic/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BottomNavComponent } from '../core/bottom-nav/bottom-nav.component';
import { CatalogStore } from '../core/catalog-data/catalog-store.service';
import { promotionList } from '../core/catalog-data/promotion-list';
import { HeaderComponent } from '../core/header/header.component';
import { PageMetaService } from '../core/services/page-meta.service';
import { SiteFooterComponent } from '../core/site-footer/site-footer.component';
import { ComboOfferCardComponent } from './combo-offer-card.component';
import { KitOfferCardComponent } from './kit-offer-card.component';
import { PriceOfferCardComponent } from './price-offer-card.component';

/**
 * /promotions (spec 09, 9.66–9.69; mockups PromocionesWeb / PromocionesMovil): kits and combos
 * of the app, offers with an end date and offers without one. All from the app's promotions.
 */
@Component({
  selector: 'app-promotions',
  imports: [IonicModule, RouterLink, TranslatePipe, HeaderComponent, SiteFooterComponent, BottomNavComponent, KitOfferCardComponent, ComboOfferCardComponent, PriceOfferCardComponent],
  templateUrl: './promotions.page.html',
  styleUrls: ['./promotions.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PromotionsPage implements ViewWillEnter {
  readonly store = inject(CatalogStore);
  private readonly meta = inject(PageMetaService);

  readonly skeletons = [0, 1, 2, 3];
  readonly list = computed(() =>
    this.store.status() === 'ready'
      ? promotionList(
          this.store.models(),
          this.store.products(),
          this.store.catalogPricing(),
          items => this.store.priceItems(items),
          this.store.promotionsFailed(),
          new Date(this.store.clock()),
        )
      : null,
  );
  readonly empty = computed(() => {
    const l = this.list();
    return !!l && !l.kits.length && !l.combos.length && !l.timed.length && !l.others.length;
  });

  constructor() {
    effect(() => this.meta.set('promotions'));
  }

  ionViewWillEnter(): void {
    void this.store.ensureFresh();
  }

  retry(): void {
    void this.store.retry();
  }
}
