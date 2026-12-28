import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../../core/services/language.service';
import { formatBs } from './format-bs';

/**
 * Price as shown across the store: "Bs. 185", "Desde Bs. 145" and, with a
 * previous price, the old amount struck through next to the current one and, for a
 * price promotion, the whole percent off rounded down ("-30%").
 */
export function percentOff(amount: number, was: number): number {
  if (!(was > 0) || !(was > amount)) return 0;
  // A tiny margin so 30% computed as 29.9999… still shows 30.
  return Math.floor((1 - amount / was) * 100 + 1e-9);
}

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
        @if (off(); as pct) {
          <span class="price__off">-{{ pct }}%</span>
        }
      }
    </span>
  `,
  styles: `
    :host { display: inline-block; }
    .price { display: inline-flex; align-items: baseline; flex-wrap: wrap; gap: 0 6px; }
    .price__now { font-weight: 700; color: inherit; white-space: nowrap; }
    .price__from { font-weight: 600; }
    .price__was { color: var(--dk-text-2); font-size: 0.85em; white-space: nowrap; }
    .price__off {
      align-self: center; padding: 1px 6px; border-radius: 6px; font-size: 0.75em; font-weight: 700;
      line-height: 1.4; white-space: nowrap; color: var(--dk-on-dark); background: var(--dk-red);
    }
  `,
})
export class PriceComponent {
  /** Amount in bolivianos. */
  readonly amount = input.required<number>();
  /** Shows "Desde" / "From" before the amount. */
  readonly from = input(false);
  /** Previous price, struck through. Ignored unless it is higher than `amount`. */
  readonly was = input<number | null>(null);
  /** Shows the percent off next to the old price (price promotions). */
  readonly percent = input(false);

  private readonly lang = toSignal(inject(LanguageService).currentLang$, { initialValue: 'es' as const });

  readonly now = computed(() => formatBs(this.amount(), this.lang()));
  readonly before = computed(() => {
    const was = this.was();
    return was !== null && was > this.amount() ? formatBs(was, this.lang()) : null;
  });
  readonly off = computed(() => (this.percent() && this.was() !== null ? percentOff(this.amount(), this.was()!) : 0));
}
