import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { SearchHit, SearchResult } from '../../core/catalog-data/catalog-search';
import { CatalogTextService } from '../../core/catalog-data/catalog-text.service';
import { whatsappUrl } from '../../core/constants/store-info';
import { ProductNamePipe } from '../../core/pipes/product-name.pipe';
import { cleanForWhatsApp } from '../../core/search-panel/search-panel.component';
import { PriceComponent } from '../../shared/ui/price/price.component';
import { ProductLinkPipe } from '../../core/pipes/product-link.pipe';

/** Results shown at first and with every "Ver más modelos" (mockups ResultadosWeb / ResultadosMovil). */
export const RESULTS_PAGE = 9;

import { PhotoComponent, PhotoFallbackDirective } from '../../shared/ui/photo/photo.component';
@Component({
  selector: 'app-search-results',
  imports: [ProductLinkPipe, RouterLink, TranslatePipe, ProductNamePipe, PriceComponent, PhotoComponent, PhotoFallbackDirective],
  templateUrl: './search-results.component.html',
  styleUrls: ['./search-results.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchResultsComponent {
  private readonly document = inject(DOCUMENT);
  readonly text = inject(CatalogTextService);

  readonly term = input.required<string>();
  readonly result = input.required<SearchResult>();

  readonly visible = signal(RESULTS_PAGE);
  readonly hits = computed(() => this.result().hits.slice(0, this.visible()));
  readonly hasMore = computed(() => this.result().hits.length > this.visible());
  /** "N modelos tienen ese sabor" when the search matched flavors, else "N modelos". */
  readonly byFlavor = computed(() => this.result().hits.some(h => !h.byName));

  constructor() {
    // A new search starts again with the first results.
    effect(() => {
      this.term();
      this.visible.set(RESULTS_PAGE);
    });
  }

  showMore(): void {
    this.visible.update(n => n + RESULTS_PAGE);
  }

  line(hit: SearchHit): string {
    return hit.byName ? this.text.info(hit.model) : this.text.matched(hit.matchedVariants);
  }

  initials(name: string): string {
    return name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase();
  }

  countText(): string {
    const count = this.result().hits.length;
    const kind = this.byFlavor() ? 'withFlavor' : 'models';
    return this.text.translateKey(`search.results.${kind}.${count === 1 ? 'one' : 'many'}`, { count });
  }

  askOnWhatsApp(): void {
    // Always in Spanish so the shop understands it (spec 09, 4.7).
    const message = `Hola Drakarys, ¿tienen ${cleanForWhatsApp(this.term())}?`;
    this.document.defaultView?.open(whatsappUrl(message), '_blank', 'noopener');
  }
}
