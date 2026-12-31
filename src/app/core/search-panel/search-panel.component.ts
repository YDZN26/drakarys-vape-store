import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { PriceComponent } from '../../shared/ui/price/price.component';
import { CatalogStore } from '../catalog-data/catalog-store.service';
import { SearchHit, searchCatalog } from '../catalog-data/catalog-search';
import { CatalogTextService } from '../catalog-data/catalog-text.service';
import { whatsappUrl } from '../constants/store-info';
import { ProductNamePipe } from '../pipes/product-name.pipe';
import { SearchPanelService } from './search-panel.service';
import { ProductLinkPipe } from '../pipes/product-link.pipe';

/** Breakpoint from spec 09 (9.21): phone layout up to 1023 px. */
export const DESKTOP_QUERY = '(min-width: 1024px)';
export const SUGGESTIONS_DESKTOP = 5;
export const SUGGESTIONS_MOBILE = 4;

type SearchView =
  | { kind: 'idle' }
  | { kind: 'loading'; term: string }
  | { kind: 'error'; term: string }
  | { kind: 'empty'; term: string }
  | { kind: 'results'; term: string; hits: SearchHit[]; total: number; similar: boolean; soldOut: boolean };

/** Removes characters that would break WhatsApp formatting (spec 09, 4.7). */
export function cleanForWhatsApp(text: string): string {
  return text.replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Search panel (spec 09, 4.6). Suggestions come from the catalog in memory, grouped by
 * model, with the same rules as the results page: no request per key, so a slow
 * answer can never replace the current one.
 */
import { PhotoComponent, PhotoFallbackDirective } from '../../shared/ui/photo/photo.component';
@Component({
  selector: 'app-search-panel',
  imports: [ProductLinkPipe, TranslatePipe, PriceComponent, ProductNamePipe, PhotoComponent, PhotoFallbackDirective],
  templateUrl: './search-panel.component.html',
  styleUrls: ['./search-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class SearchPanelComponent {
  private readonly document = inject(DOCUMENT);
  private readonly store = inject(CatalogStore);
  readonly text = inject(CatalogTextService);
  readonly panel = inject(SearchPanelService);

  private readonly input = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly term = signal('');

  readonly view = computed<SearchView>(() => {
    const raw = this.term();
    const term = raw.trim();
    if (!term) return { kind: 'idle' };
    const status = this.store.status();
    if (status === 'error') return { kind: 'error', term };
    if (status !== 'ready') return { kind: 'loading', term };
    const result = searchCatalog(this.store.models(), raw);
    if (!result.hits.length) return { kind: 'empty', term };
    return {
      kind: 'results',
      term,
      hits: result.hits.slice(0, this.limit()),
      total: result.hits.length,
      similar: result.similar,
      soldOut: result.soldOutOnly,
    };
  });

  constructor() {
    // Fresh panel every time it opens; focus goes to the input; old data is read again.
    effect(() => {
      if (this.panel.isOpen()) {
        untracked(() => {
          this.term.set('');
          void this.store.ensureFresh();
        });
        setTimeout(() => this.input()?.nativeElement.focus());
      }
    });
  }

  onInput(value: string): void {
    this.term.set(value);
  }

  pickChip(label: string): void {
    this.term.set(label);
    this.input()?.nativeElement.focus();
  }

  retry(): void {
    void this.store.retry();
  }

  submit(event?: Event): void {
    event?.preventDefault();
    const term = this.term().trim();
    if (term) {
      void this.panel.navigateTo(this.resultsUrl(term));
    }
  }

  open(hit: SearchHit, event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    void this.panel.navigateTo(this.store.productPath(hit.productId));
  }

  seeResults(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    this.submit();
  }

  askOnWhatsApp(term: string): void {
    // Always in Spanish so the shop understands it (spec 09, 4.7).
    const message = `Hola Drakarys, ¿tienen ${cleanForWhatsApp(term)}?`;
    this.document.defaultView?.open(whatsappUrl(message), '_blank', 'noopener');
  }

  onEscape(): void {
    if (this.panel.isOpen()) this.panel.close();
  }

  resultsUrl(term: string): string {
    return `/catalog?search=${encodeURIComponent(term)}`;
  }

  initials(name: string): string {
    return name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase();
  }

  /** Line under the name: the matched flavors, or "6.000 puffs, 3 sabores". */
  line(hit: SearchHit): string {
    return hit.byName ? this.text.info(hit.model) : this.text.matched(hit.matchedVariants);
  }

  private limit(): number {
    const wide = this.document.defaultView?.matchMedia?.(DESKTOP_QUERY).matches ?? false;
    return wide ? SUGGESTIONS_DESKTOP : SUGGESTIONS_MOBILE;
  }
}
