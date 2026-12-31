import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { CatalogTextService } from '../core/catalog-data/catalog-text.service';
import { splitName } from '../core/catalog-data/model-grouping';
import { ComboOffer } from '../core/catalog-data/promotion-list';
import { localizedProductName } from '../core/i18n/product-glossary';
import { Product } from '../core/models/product.model';
import { boliviaDate } from '../core/pricing/bolivia-date';
import { LanguageService } from '../core/services/language.service';
import { PhotoComponent } from '../shared/ui/photo/photo.component';
import { PriceComponent } from '../shared/ui/price/price.component';
import { ProductLinkPipe } from '../core/pipes/product-link.pipe';

function photoOf(product: Product): string | null {
  return product.imageUrl || product.images?.find(Boolean) || null;
}

/** Models listed by name before saying "N modelos". */
const MODELS_LISTED = 3;

/**
 * One combo of the app (spec 09, 4.5; app Spec 25): its name, what each group brings, how
 * the price goes down, the end date if it has one, and an example with real products
 * priced by the engine (crossed-out price: the same products bought apart).
 */
@Component({
  selector: 'app-combo-offer-card',
  imports: [ProductLinkPipe, RouterLink, TranslatePipe, PriceComponent, PhotoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = offer();
    <article class="combo-offer" [attr.aria-labelledby]="'combo-' + c.promotion.id">
      <div class="combo-offer__photos" aria-hidden="true">
        @for (photo of photos(); track $index) {
          <app-photo class="combo-offer__photo" [src]="photo" />
        }
      </div>
      <div class="combo-offer__text">
        <span class="combo-offer__tags">
          <span class="combo-offer__tag">{{ 'promotions.combo.tag' | translate }}</span>
          @if (until(); as date) {
            <span class="combo-offer__tag combo-offer__tag--date">{{ date }}</span>
          }
        </span>
        <!-- The name of the promotion as it is in the app. -->
        <h3 class="dk-title combo-offer__name" [id]="'combo-' + c.promotion.id">{{ c.promotion.name }}</h3>
        <ul class="combo-offer__groups">
          @for (g of groups(); track $index) {
            <li>{{ g }}</li>
          }
        </ul>
        <p class="combo-offer__discount">{{ discount() }}</p>
        <p class="combo-offer__example">{{ example() }}</p>
        <app-price class="combo-offer__price" [amount]="c.example.total" [was]="c.example.was"></app-price>
        <a class="dk-btn combo-offer__btn" [routerLink]="c.example.parts[0].product | productLink" [attr.aria-describedby]="'combo-' + c.promotion.id">{{
          'promotions.combo.see' | translate
        }}</a>
      </div>
    </article>
  `,
  styleUrls: ['./offer-cards.scss'],
})
export class ComboOfferCardComponent {
  private readonly text = inject(CatalogTextService);
  private readonly language = inject(LanguageService);

  readonly offer = input.required<ComboOffer>();

  private lang(): 'es' | 'en' {
    this.language.textVersion();
    return this.language.lang() === 'en' ? 'en' : 'es';
  }

  readonly photos = computed(() =>
    this.offer()
      .example.parts.map(p => photoOf(p.product))
      .filter((p): p is string => !!p)
      .slice(0, 2),
  );

  readonly until = computed(() => {
    const end = this.offer().promotion.end;
    return end ? this.text.translateKey('promotions.combo.until', { date: boliviaDate(end, this.lang()) }) : null;
  });

  /** "1 × Smok Nord 50W Kit" / "1 × Waka Pocket, Waka 25000 o 3 modelos más". */
  readonly groups = computed(() => {
    const lang = this.lang();
    return this.offer().groups.map(g => {
      const names = g.models.map(m => localizedProductName(m.name, lang));
      const list = names.length > MODELS_LISTED
        ? this.text.translateKey('promotions.combo.andMore', { list: names.slice(0, MODELS_LISTED - 1).join(', '), count: names.length - (MODELS_LISTED - 1) })
        : names.join(this.text.translateKey('promotions.combo.or'));
      return `${g.quantity} × ${list}`;
    });
  });

  readonly discount = computed(() => this.text.comboDiscount(this.offer().promotion));

  /** "Ejemplo: Smok Nord 50W Kit + Sale Vaplucky 5ml": the models, never one flavor. */
  readonly example = computed(() => {
    const lang = this.lang();
    const names = this.offer().example.parts.map(p => {
      const name = localizedProductName(splitName(p.product.name).model, lang);
      return p.quantity > 1 ? `${p.quantity} × ${name}` : name;
    });
    return this.text.translateKey('promotions.combo.example', { list: names.join(' + ') });
  });
}
