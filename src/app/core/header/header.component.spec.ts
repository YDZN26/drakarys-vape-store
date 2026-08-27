import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { HeaderComponent } from './header.component';
import { LanguageToggleComponent } from '../language-toggle/language-toggle.component';
import { CartService } from '../cart/cart.service';
import { ProductService } from '../../catalog/services/product.service';
import { Product } from '../models/product.model';
import { SortOption } from '../models/sort-option.model';

function mockProduct(id: number, name: string): Product {
  return {
    id,
    categoryId: 1,
    name,
    description: null,
    price: 100 + id,
    stock: 10,
    isActive: true,
    imageUrl: null,
    images: [],
    flavor: null,
    nicotineMg: null,
    productType: null,
    featured: false,
  };
}

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;
  let routerSpy: jasmine.SpyObj<Router>;
  let cartServiceSpy: jasmine.SpyObj<CartService>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;

  beforeEach(async () => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    (routerSpy as any).events = of();
    cartServiceSpy = jasmine.createSpyObj('CartService', ['addItem']);
    (cartServiceSpy as any).totalItemCount$ = of(0);
    productServiceSpy = jasmine.createSpyObj('ProductService', ['getProducts']);
    productServiceSpy.getProducts.and.returnValue(of([]));

    await TestBed.configureTestingModule({
      declarations: [HeaderComponent, LanguageToggleComponent],
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: CartService, useValue: cartServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
      ],
    }).compileComponents();

    const translateService = TestBed.inject(TranslateService);
    translateService.setTranslation(
      'es',
      { common: { noResults: 'Sin resultados', seeMoreResults: 'Ver más resultados' } },
      true
    );
    translateService.use('es');

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('debounces suggestion queries by 300ms', fakeAsync(() => {
    component.onSearchInput('life');
    expect(productServiceSpy.getProducts).not.toHaveBeenCalled();

    tick(299);
    expect(productServiceSpy.getProducts).not.toHaveBeenCalled();

    tick(1);
    expect(productServiceSpy.getProducts).toHaveBeenCalledTimes(1);
  }));

  it('queries with the typed term and limits results to 5', fakeAsync(() => {
    component.onSearchInput('pod');
    tick(300);

    expect(productServiceSpy.getProducts).toHaveBeenCalledWith(
      { searchTerm: 'pod' },
      SortOption.Relevance,
      0,
      5
    );
  }));

  it('populates suggestions once the debounced query resolves', fakeAsync(() => {
    const products = [mockProduct(1, 'Life Pod Eco 2'), mockProduct(2, 'Life Pod Eco 3')];
    productServiceSpy.getProducts.and.returnValue(of(products));

    component.onSearchInput('life pod');
    tick(300);

    expect(component.suggestions).toEqual(products);
    expect(component.suggestionsLoading).toBeFalse();
  }));

  it('does not show stale suggestions from a previous search while the new one is in flight', fakeAsync(() => {
    const products = [mockProduct(1, 'Life Pod Eco 2')];
    productServiceSpy.getProducts.and.returnValue(of(products));

    component.onSearchInput('life');
    tick(300);
    expect(component.suggestions).toEqual(products);

    component.onSearchInput('life p');
    expect(component.suggestions).toEqual([]);
    expect(component.suggestionsLoading).toBeTrue();

    tick(300);
    expect(component.suggestionsLoading).toBeFalse();
  }));

  it('navigates to the product detail and closes search when a suggestion is clicked', () => {
    const product = mockProduct(7, 'Waka Creator');
    component.searchOpen = true;
    component.searchTerm = 'waka';

    component.selectSuggestion(product);

    expect(routerSpy.navigate).toHaveBeenCalledWith(['/product', 7]);
    expect(component.searchOpen).toBeFalse();
    expect(component.searchTerm).toBe('');
  });

  it('"Ver más resultados" (submitSearch) navigates to the catalog with the full search term', fakeAsync(() => {
    component.searchOpen = true;
    component.onSearchInput('life pod');
    tick(300);

    component.submitSearch();

    expect(routerSpy.navigate).toHaveBeenCalledWith(['/catalog'], { queryParams: { search: 'life pod' } });
    expect(component.searchOpen).toBeFalse();
  }));

  it('shows the empty state when the query resolves with no results', fakeAsync(() => {
    productServiceSpy.getProducts.and.returnValue(of([]));

    component.searchOpen = true;
    component.onSearchInput('nonexistent');
    tick(300);
    fixture.detectChanges();

    expect(component.suggestions.length).toBe(0);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.suggestion-empty')?.textContent).toContain('Sin resultados');
  }));

  it('renders one suggestion item per result plus a "see more results" item', fakeAsync(() => {
    const products = [mockProduct(1, 'Life Pod Eco 2'), mockProduct(2, 'Life Pod Eco 3')];
    productServiceSpy.getProducts.and.returnValue(of(products));

    component.searchOpen = true;
    component.onSearchInput('life pod');
    tick(300);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('.suggestion-item').length).toBe(2);
    expect(compiled.querySelector('.suggestion-view-all')).toBeTruthy();
  }));

  it('shows the search icon by default', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.search-toggle-btn')).toBeTruthy();
  });

  it('hides the search icon when showSearchIcon is false, without affecting the other inputs', () => {
    component.showSearchIcon = false;
    component.showBackButton = true;
    component.backHref = '/catalog';
    component.titleKey = 'catalog.title';
    component.showCartIcon = true;
    component.showCatalogIcon = false;
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.search-toggle-btn')).toBeFalsy();
    expect(compiled.querySelector('ion-back-button')).toBeTruthy();
    expect(compiled.querySelector('.cart-btn')).toBeTruthy();
    expect(compiled.querySelector('.header-icon-btn:not(.search-toggle-btn):not(.cart-btn)')).toBeFalsy();
  });
});
