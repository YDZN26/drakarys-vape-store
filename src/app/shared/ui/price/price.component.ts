import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../../core/services/language.service';
import { formatBs } from './format-bs';

/**
 * Price as shown across the store: "Bs. 185", "Desde Bs. 145" and, with a
 * previous price, the old amount struck through next to the current one.
 */
@Component({
  selector: 'app-price',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="price">
      @if (from()) {
        <span class="price__from">{{ 'price.from' | translate }}</span>
      }
      <span class="price__now">{{ now() }}</span>
      @if (before(); as old) {
        <s class="price__was"><span class="dk-visually-hidden">{{ 'price.before' | translate }}</span>{{ old }}</s>
      }
    </span>
  `,
  styles: `
    :host { display: inline-block; }
    .price { display: inline-flex; align-items: baseline; flex-wrap: wrap; gap: 0 6px; }
    .price__now { font-weight: 700; color: inherit; white-space: nowrap; }
    .price__from { font-weight: 600; }
    .price__was { color: var(--dk-text-2); font-size: 0.85em; white-space: nowrap; }
  `,
})
export class PriceComponent {
  /** Amount in bolivianos. */
  readonly amount = input.required<number>();
  /** Shows "Desde" / "From" before the amount. */
  readonly from = input(false);
  /** Previous price, struck through. Ignored unless it is higher than `amount`. */
  readonly was = input<number | null>(null);

  private readonly lang = toSignal(inject(LanguageService).currentLang$, { initialValue: 'es' as const });

  readonly now = computed(() => formatBs(this.amount(), this.lang()));
  readonly before = computed(() => {
    const was = this.was();
    return was !== null && was > this.amount() ? formatBs(was, this.lang()) : null;
  });
}
