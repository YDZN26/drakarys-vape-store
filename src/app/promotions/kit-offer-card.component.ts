import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { CatalogTextService, formatCount } from '../core/catalog-data/catalog-text.service';
import { KitOffer } from '../core/catalog-data/promotion-list';
import { localizedProductName } from '../core/i18n/product-glossary';
import { Product } from '../core/models/product.model';
import { LanguageService } from '../core/services/language.service';
import { PhotoComponent } from '../shared/ui/photo/photo.component';
import { PriceComponent } from '../shared/ui/price/price.component';
import { ProductLinkPipe, ProductRefPipe } from '../core/pipes/product-link.pipe';

function photoOf(product: Product): string | null {
  return product.imageUrl || product.images?.find(Boolean) || null;
}

/**
 * One kit of the app (mockups PromocionesWeb / PromocionesMovil): the kit price and, crossed
 * out, the same pieces bought apart. "Elegir sabor" opens that cartridge with that battery
 * marked, so the product page shows the same total (spec 09, 9.67).
 */
@Component({
  selector: 'app-kit-offer-card',
  imports: [ProductLinkPipe, ProductRefPipe, RouterLink, TranslatePipe, PriceComponent, PhotoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let k = offer();
    <article class="kit-offer" [class.kit-offer--yellow]="yellow()" [attr.aria-labelledby]="'kit-' + k.promotion.id">
      <div class="kit-offer__photos" aria-hidden="true">
        @for (photo of photos(); track $index) {
          <app-photo class="kit-offer__photo" [src]="photo" />
        }
      </div>
      <div class="kit-offer__text">
        <!-- The name of the promotion as it is in the app. -->
        <h3 class="dk-title kit-offer__name" [id]="'kit-' + k.promotion.id">{{ k.promotion.name }}</h3>
        <p class="kit-offer__parts">{{ description() }}</p>
        <app-price class="kit-offer__price" [amount]="k.total" [was]="k.was"></app-price>
        <a
          class="dk-btn dk-btn--dark kit-offer__btn"
          [routerLink]="k.productId | productLink"
          [queryParams]="k.batteryId ? { battery: k.batteryId | productRef } : null"
          [attr.aria-describedby]="'kit-' + k.promotion.id"
          >{{ 'promotions.chooseFlavor' | translate }}</a
        >
      </div>
    </article>
  `,
  styleUrls: ['./offer-cards.scss'],
})
export class KitOfferCardComponent {
  private readonly text = inject(CatalogTextService);
  private readonly language = inject(LanguageService);

  readonly offer = input.required<KitOffer>();
  readonly yellow = input(false);

  readonly photos = computed(() =>
    this.offer()
      .parts.map(p => photoOf(p.product))
      .filter((p): p is string => !!p)
      .slice(0, 2),
  );

  /** "Batería y un cartucho de 10.000 puffs"; other kits list their pieces. */
  readonly description = computed(() => {
    this.language.textVersion();
    const lang = this.language.lang();
    const k = this.offer();
    const roles = k.parts.map(p => p.role);
    const puffs = k.model?.duration ?? null;
    if (roles.length === 2 && roles.includes('battery') && roles.includes('cartridge')) {
      const key = `promotions.parts.${k.withAdapter ? 'batteryAdapterCartridge' : 'batteryCartridge'}${puffs ? 'Puffs' : ''}`;
      return this.text.translateKey(key, { puffs: puffs ? formatCount(puffs, lang) : '' });
    }
    return k.parts.map(p => `${p.quantity} × ${localizedProductName(p.product.name, lang)}`).join(' + ');
  });
}
