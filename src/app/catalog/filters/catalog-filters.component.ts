import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { formatCount } from '../../core/catalog-data/catalog-text.service';
import { CatalogFilters, DurationKey, Facets } from '../../core/catalog-data/catalog-filters';
import { FlavorType } from '../../core/config/product-attributes';
import { LanguageService } from '../../core/services/language.service';
import { formatBs } from '../../shared/ui/price/format-bs';

export type FilterGroup = 'duration' | 'brand' | 'flavor' | 'price' | 'show';

/**
 * Filter groups of the catalog (mockups CatalogoWeb and FiltrosMovil). The same
 * component is the computer column and the phone filter screen. Every change is
 * emitted at once; the page puts it in the address.
 */
@Component({
  selector: 'app-catalog-filters',
  imports: [TranslatePipe],
  templateUrl: './catalog-filters.component.html',
  styleUrls: ['./catalog-filters.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogFiltersComponent {
  private readonly language = inject(LanguageService);

  readonly facets = input.required<Facets>();
  readonly filters = input.required<CatalogFilters>();
  /** Groups to show here (the phone shows the duration on the page, not in the screen). */
  readonly groups = input<FilterGroup[]>(['duration', 'brand', 'flavor', 'price', 'show']);
  /** Prefix for ids, so the column and the screen never repeat one. */
  readonly idPrefix = input('f');
  /** "Hasta 5.000 puffs" on the computer; "Hasta 5.000" where space is short. */
  readonly puffsInLabel = input(true);

  readonly changed = output<Partial<CatalogFilters>>();

  readonly allBrands = signal(false);
  /** Price while the bar moves (the address changes when it is released). */
  readonly draftPrice = signal<number | null>(null);

  readonly brands = computed(() => (this.allBrands() ? this.facets().brands : this.facets().topBrands));
  readonly hasMoreBrands = computed(() => this.facets().brands.length > this.facets().topBrands.length);
  readonly priceValue = computed(() => {
    const price = this.facets().price;
    return this.draftPrice() ?? this.filters().maxPrice ?? price?.max ?? 0;
  });

  has(group: FilterGroup): boolean {
    const show = this.facets().show;
    if (!this.groups().includes(group)) return false;
    return group === 'show' ? show.promotion || show.soldOut : show[group];
  }

  bs(amount: number): string {
    return formatBs(amount, this.language.lang() === 'en' ? 'en' : 'es');
  }

  count(value: number): string {
    return formatCount(value, this.language.lang());
  }

  toggleDuration(key: DurationKey): void {
    const current = this.filters().durations;
    this.changed.emit({ durations: current.includes(key) ? current.filter(k => k !== key) : [...current, key] });
  }

  toggleBrand(brand: string): void {
    const current = this.filters().brands;
    this.changed.emit({ brands: current.includes(brand) ? current.filter(b => b !== brand) : [...current, brand] });
  }

  toggleFlavor(type: FlavorType): void {
    const current = this.filters().flavors;
    this.changed.emit({ flavors: current.includes(type) ? current.filter(t => t !== type) : [...current, type] });
  }

  movePrice(value: string): void {
    this.draftPrice.set(Number(value));
  }

  setPrice(value: string): void {
    const max = this.facets().price?.max ?? 0;
    const price = Number(value);
    this.draftPrice.set(null);
    this.changed.emit({ maxPrice: price >= max ? null : price });
  }

  togglePromotion(): void {
    this.changed.emit({ promotion: !this.filters().promotion });
  }

  toggleSoldOut(): void {
    this.changed.emit({ soldOut: !this.filters().soldOut });
  }
}
