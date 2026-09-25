import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';

import { CatalogPage } from './catalog.page';
import { CoreModule } from '../core/core.module';
import { CatalogStateService } from './services/catalog-state.service';
import { CategoryService } from './services/category.service';
import { ProductService } from './services/product.service';
import { Product } from '../core/models/product.model';

const MOCK_PRODUCT: Partial<Product> = { id: 1, name: 'Life Pod Eco II' };

describe('CatalogPage', () => {
  let component: CatalogPage;
  let fixture: ComponentFixture<CatalogPage>;
  let catalogState: CatalogStateService;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let queryParams$: Subject<Record<string, string>>;

  beforeEach(async () => {
    queryParams$ = new Subject<Record<string, string>>();

    productServiceSpy = jasmine.createSpyObj('ProductService', ['getProducts']);
    productServiceSpy.getProducts.and.returnValue(of([MOCK_PRODUCT as Product]));

    const categoryServiceSpy = jasmine.createSpyObj('CategoryService', ['getCategories']);
    categoryServiceSpy.getCategories.and.returnValue(of([]));

    await TestBed.configureTestingModule({
      declarations: [CatalogPage],
      imports: [IonicModule.forRoot(), TranslateModule.forRoot(), CoreModule],
      providers: [
        CatalogStateService,
        { provide: ProductService, useValue: productServiceSpy },
        { provide: CategoryService, useValue: categoryServiceSpy },
        { provide: ActivatedRoute, useValue: { queryParams: queryParams$.asObservable() } },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  // CatalogStateService's constructor subscribes to a debounceTime(300)
  // pipeline (see catalog-state.service.spec.ts). That timer must be
  // scheduled inside the same fakeAsync zone that later calls tick(), so
  // fixture creation (which instantiates the service via DI) happens inside
  // each fakeAsync test instead of this plain beforeEach.
  function createFixture(): void {
    fixture = TestBed.createComponent(CatalogPage);
    component = fixture.componentInstance;
    catalogState = TestBed.inject(CatalogStateService);
  }

  it('creates the component', fakeAsync(() => {
    createFixture();
    fixture.detectChanges();
    tick(400);
    expect(component).toBeTruthy();
  }));

  it('clears a previous search when the URL stops carrying a search param (hero banner -> header catalog icon)', fakeAsync(() => {
    createFixture();
    spyOn(catalogState, 'setSearch').and.callThrough();
    spyOn(catalogState, 'clearSearch').and.callThrough();

    fixture.detectChanges(); // ngOnInit subscribes to queryParams
    tick(400);
    productServiceSpy.getProducts.calls.reset();

    // Click on hero banner -> /catalog?search=Life+Pod+Eco+II
    queryParams$.next({ search: 'Life Pod Eco II' });
    tick(400);

    expect(catalogState.setSearch).toHaveBeenCalledWith('Life Pod Eco II');
    expect(catalogState.clearSearch).not.toHaveBeenCalled();
    expect(productServiceSpy.getProducts).toHaveBeenCalledWith(
      jasmine.objectContaining({ searchTerm: 'Life Pod Eco II' }),
      jasmine.anything(),
      jasmine.anything(),
      jasmine.anything()
    );

    // Click on header catalog icon -> /catalog (no query params at all)
    queryParams$.next({});
    tick(400);

    expect(catalogState.clearSearch).toHaveBeenCalled();
    expect(catalogState.currentFilters.categoryId).toBeUndefined();
    expect(productServiceSpy.getProducts).toHaveBeenCalledWith(
      jasmine.objectContaining({ searchTerm: undefined }),
      jasmine.anything(),
      jasmine.anything(),
      jasmine.anything()
    );
  }));

  it('removes a previous category filter when the URL stops carrying categoryId', fakeAsync(() => {
    createFixture();
    spyOn(catalogState, 'removeFilter').and.callThrough();

    fixture.detectChanges();
    tick(400);

    queryParams$.next({ categoryId: '3' });
    tick(400);
    expect(catalogState.currentFilters.categoryId).toBe(3);

    queryParams$.next({});
    tick(400);

    expect(catalogState.removeFilter).toHaveBeenCalledWith('categoryId');
    expect(catalogState.currentFilters.categoryId).toBeUndefined();
  }));
});
