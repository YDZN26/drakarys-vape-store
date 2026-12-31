import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { CatalogStore } from '../../core/catalog-data/catalog-store.service';
import { CatalogTextService } from '../../core/catalog-data/catalog-text.service';
import { ModelView } from '../../core/catalog-data/model-view';
import { ProductNamePipe } from '../../core/pipes/product-name.pipe';
import { PhotoComponent, PhotoFallbackDirective } from '../../shared/ui/photo/photo.component';
import { PriceComponent } from '../../shared/ui/price/price.component';

/**
 * One catalog card per model (spec 09, phase 3; mockups CatalogoWeb and CatalogoMovil).
 * Without a photo, or when the photo does not load, a color card with the name.
 */
@Component({
  selector: 'app-model-card',
  imports: [RouterLink, TranslatePipe, ProductNamePipe, PriceComponent, PhotoComponent, PhotoFallbackDirective],
  templateUrl: './model-card.component.html',
  styleUrls: ['./model-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelCardComponent {
  readonly text = inject(CatalogTextService);
  private readonly store = inject(CatalogStore);

  readonly model = input.required<ModelView>();
  /** Variant to open instead of the model's (a flavor the search matched). */
  readonly productId = input<number | null>(null);
  /** Line under the name instead of "6.000 puffs, 3 sabores" (the matched flavors). */
  readonly line = input<string | null>(null);

  readonly link = computed(() => this.store.productPath(this.productId() ?? this.model().productId));
}
