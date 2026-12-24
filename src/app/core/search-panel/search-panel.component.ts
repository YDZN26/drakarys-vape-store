import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subject, of } from 'rxjs';
import { catchError, debounceTime, map, startWith, switchMap } from 'rxjs/operators';
import { ProductService } from '../../catalog/services/product.service';
import { PriceComponent } from '../../shared/ui/price/price.component';
import { whatsappUrl } from '../constants/store-info';
import { Product } from '../models/product.model';
import { ProductNamePipe } from '../pipes/product-name.pipe';
import { SearchPanelService } from './search-panel.service';

/** Breakpoint from spec 09 (9.21): phone layout up to 1023 px. */
export const DESKTOP_QUERY = '(min-width: 1024px)';
export const SUGGESTIONS_DESKTOP = 5;
export const SUGGESTIONS_MOBILE = 4;
const TYPING_DELAY_MS = 250;

type SearchState =
  | { kind: 'idle' }
  | { kind: 'loading'; term: string }
  | { kind: 'results'; term: string; products: Product[] }
  | { kind: 'empty'; term: string }
  | { kind: 'error'; term: string };

interface SearchRequest {
  term: string;
  limit: number;
  /** Typing waits a moment; "Reintentar" and chips search right away. */
  immediate: boolean;
}

/** Removes characters that would break WhatsApp formatting (spec 09, 4.7). */
export function cleanForWhatsApp(text: string): string {
  return text.replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim();
}

@Component({
  selector: 'app-search-panel',
  imports: [TranslatePipe, PriceComponent, ProductNamePipe],
  templateUrl: './search-panel.component.html',
  styleUrls: ['./search-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class SearchPanelComponent {
  private readonly productService = inject(ProductService);
  private readonly document = inject(DOCUMENT);
  readonly panel = inject(SearchPanelService);

  private readonly input = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly term = signal('');
  readonly state = signal<SearchState>({ kind: 'idle' });

  private readonly requests$ = new Subject<SearchRequest>();

  constructor() {
    this.requests$
      .pipe(
        // Each new request cancels the previous one: a slow answer for an older
        // text can never replace the answer for the current text (spec 09, 9.27).
        switchMap(request => this.run(request)),
        takeUntilDestroyed(),
      )
      .subscribe(state => this.state.set(state));

    // Fresh panel every time it opens; focus goes to the input.
    effect(() => {
      if (this.panel.isOpen()) {
        this.term.set('');
        this.state.set({ kind: 'idle' });
        setTimeout(() => this.input()?.nativeElement.focus());
      } else {
        this.requests$.next({ term: '', limit: 0, immediate: true });
      }
    });
  }

  onInput(value: string): void {
    this.term.set(value);
    this.requests$.next({ term: value.trim(), limit: this.limit(), immediate: false });
  }

  pickChip(label: string): void {
    this.term.set(label);
    this.requests$.next({ term: label, limit: this.limit(), immediate: true });
    this.input()?.nativeElement.focus();
  }

  retry(): void {
    this.requests$.next({ term: this.term().trim(), limit: this.limit(), immediate: true });
  }

  submit(event?: Event): void {
    event?.preventDefault();
    const term = this.term().trim();
    if (term) {
      void this.panel.navigateTo(this.resultsUrl(term));
    }
  }

  open(product: Product, event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    void this.panel.navigateTo(`/product/${product.id}`);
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

  initials(product: Product): string {
    return product.name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase();
  }

  private run(request: SearchRequest): Observable<SearchState> {
    if (!request.term) {
      return of<SearchState>({ kind: 'idle' });
    }
    const search$ = this.productService.searchSuggestions(request.term, request.limit).pipe(
      map((products): SearchState =>
        products.length
          ? { kind: 'results', term: request.term, products }
          : { kind: 'empty', term: request.term },
      ),
      catchError(() => of<SearchState>({ kind: 'error', term: request.term })),
    );
    const delayed$ = request.immediate
      ? search$
      : of(null).pipe(debounceTime(TYPING_DELAY_MS), switchMap(() => search$));
    return delayed$.pipe(startWith<SearchState>({ kind: 'loading', term: request.term }));
  }

  private limit(): number {
    const wide = this.document.defaultView?.matchMedia?.(DESKTOP_QUERY).matches ?? false;
    return wide ? SUGGESTIONS_DESKTOP : SUGGESTIONS_MOBILE;
  }

}
