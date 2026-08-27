import { Component, ElementRef, Input, OnDestroy, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subject, Subscription, catchError, debounceTime, of, switchMap } from 'rxjs';
import { CartService } from '../cart/cart.service';
import { ProductService } from '../../catalog/services/product.service';
import { Product } from '../models/product.model';
import { SortOption } from '../models/sort-option.model';

const SUGGESTION_LIMIT = 5;

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
  standalone: false,
})
export class HeaderComponent implements OnDestroy {
  @Input() showBackButton = false;
  @Input() backHref = '/home';
  @Input() titleKey: string | null = null;
  @Input() showCartIcon = true;
  @Input() showCatalogIcon = true;
  @Input() showSearchIcon = true;

  @ViewChild('searchInput') private readonly searchInputRef?: ElementRef<HTMLInputElement>;

  readonly cartItemCount$: Observable<number> = this.cartService.totalItemCount$;

  searchOpen = false;
  searchTerm = '';
  suggestions: Product[] = [];
  suggestionsLoading = false;

  private readonly searchTerm$ = new Subject<string>();
  private readonly subs = new Subscription();

  constructor(
    private readonly router: Router,
    private readonly cartService: CartService,
    private readonly productService: ProductService
  ) {
    this.subs.add(
      this.searchTerm$
        .pipe(
          debounceTime(300),
          switchMap(term => {
            if (!term) return of<Product[]>([]);
            return this.productService
              .getProducts({ searchTerm: term }, SortOption.Relevance, 0, SUGGESTION_LIMIT)
              .pipe(catchError(() => of<Product[]>([])));
          })
        )
        .subscribe(products => {
          this.suggestions = products;
          this.suggestionsLoading = false;
        })
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  goToHome(): void {
    this.router.navigate(['/home']);
  }

  goToCatalog(): void {
    this.router.navigate(['/catalog']);
  }

  goToCart(): void {
    this.router.navigate(['/cart']);
  }

  openSearch(): void {
    this.searchOpen = true;
    setTimeout(() => this.searchInputRef?.nativeElement.focus());
  }

  closeSearch(): void {
    this.searchOpen = false;
    this.searchTerm = '';
    this.suggestions = [];
    this.suggestionsLoading = false;
  }

  onSearchInput(value: string): void {
    this.searchTerm = value;
    const trimmed = value.trim();
    this.suggestions = [];
    this.suggestionsLoading = trimmed.length > 0;
    this.searchTerm$.next(trimmed);
  }

  submitSearch(): void {
    const term = this.searchTerm.trim();
    if (!term) return;
    this.router.navigate(['/catalog'], { queryParams: { search: term } });
    this.closeSearch();
  }

  selectSuggestion(product: Product): void {
    this.router.navigate(['/product', product.id]);
    this.closeSearch();
  }

  productImage(product: Product): string {
    return product.imageUrl ?? 'assets/icon/logo-head-master.png';
  }
}
