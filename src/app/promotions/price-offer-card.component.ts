import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogTextService } from '../core/catalog-data/catalog-text.service';
import { PriceOffer } from '../core/catalog-data/promotion-list';
import { ProductNamePipe } from '../core/pipes/product-name.pipe';
import { PriceComponent } from '../shared/ui/price/price.component';
import { ProductLinkPipe } from '../core/pipes/product-link.pipe';

/**
 * A product on a price promotion. With an end date it carries the same red tag as the
 * catalog card and the product page: "Promo Navideña, hasta el 31 de diciembre" (9.66).
 */
@Component({
  selector: 'app-price-offer-card',
  imports: [ProductLinkPipe, RouterLink, ProductNamePipe, PriceComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let o = offer();
    <a class="price-offer" [routerLink]="o.product.id | productLink">
      @if (photo() && !photoFailed()) {
        <span class="price-offer__photo"><img [src]="photo()" alt="" width="160" height="160" loading="lazy" decoding="async" (error)="photoFailed.set(true)" /></span>
      } @else {
        <span class="price-offer__no-photo" aria-hidden="true">{{ o.model.name | productName }}</span>
      }
      @if (o.offer; as timed) {
        <span class="price-offer__tag">{{ text.offerUntil(timed) }}</span>
      } @else {
        <span class="price-offer__tag price-offer__tag--plain">{{ o.promotionName }}</span>
      }
      <!-- An offer on every available flavor names the model, never one flavor. -->
      <strong class="price-offer__name">{{ (o.coversAll ? o.model.name : o.product.name) | productName }}</strong>
      @if (o.coversAll && text.variants(o.model); as variants) {
        <span class="price-offer__info">{{ variants }}</span>
      }
      <app-price class="price-offer__price" [amount]="o.price" [was]="o.was" [percent]="true"></app-price>
    </a>
  `,
  styleUrls: ['./offer-cards.scss'],
})
export class PriceOfferCardComponent {
  readonly text = inject(CatalogTextService);
  readonly offer = input.required<PriceOffer>();
  readonly photoFailed = signal(false);
  readonly photo = computed(() => {
    const o = this.offer();
    return o.product.imageUrl || o.product.images?.find(Boolean) || o.model.photo;
  });
}
