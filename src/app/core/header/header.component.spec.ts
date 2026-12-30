import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router, provideRouter } from '@angular/router';
import { CATALOG_CHILDREN } from '../../catalog/catalog.routes';
import { IonicModule } from '@ionic/angular';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CategoryService } from '../../catalog/services/category.service';
import { CartService } from '../cart/cart.service';
import { LanguageService, SupportedLang } from '../services/language.service';
import { SearchPanelService } from '../search-panel/search-panel.service';
import { HeaderComponent } from './header.component';

// Database order (orden), not alphabetical and not the mockup order.
const CATEGORIES = [
  { id: 2, name: 'Desechable' },
  { id: 23, name: 'Cartuchos y baterías' },
  { id: 5, name: 'Base libre' },
  { id: 24, name: 'Sales' },
  { id: 4, name: 'Repuesto' },
  { id: 1, name: 'Recargable' },
  { id: 3, name: 'Tabaqueria' },
];

@Component({ selector: 'app-catalog-stub', template: '' })
class CatalogStubComponent {}

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let lang$: BehaviorSubject<SupportedLang>;
  let count$: BehaviorSubject<number>;
  let searchPanel: { isOpen: () => boolean; open: jasmine.Spy };

  const el = (): HTMLElement => fixture.nativeElement;

  beforeEach(async () => {
    lang$ = new BehaviorSubject<SupportedLang>('es');
    count$ = new BehaviorSubject(0);
    searchPanel = { isOpen: () => false, open: jasmine.createSpy('open') };

    await TestBed.configureTestingModule({
      imports: [HeaderComponent, IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([{ path: 'catalog', component: CatalogStubComponent, children: CATALOG_CHILDREN }]),
        { provide: CategoryService, useValue: { getCategories: () => of(CATEGORIES) } },
        { provide: CartService, useValue: { totalItemCount$: count$.asObservable() } },
        {
          provide: LanguageService,
          useValue: {
            currentLang$: lang$.asObservable(),
            setLanguage: (l: SupportedLang) => lang$.next(l),
            getCategoryDisplayName: (id: number, name: string) =>
              ({ es: { 2: 'Desechables', 5: 'Bases libres' }, en: { 2: 'Disposables', 5: 'Freebase E-Liquids', 24: 'Nic Salts' } } as any)[lang$.value][id] ?? name,
          },
        },
        { provide: SearchPanelService, useValue: searchPanel },
      ],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      header: { cart: 'Carrito ({{count}})', promotions: 'Promociones', guides: 'Guías', store: 'La tienda', back: 'Volver' },
      search: { open: 'Buscar' },
    });
    translate.use('es');

    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  });

  it('lists the categories in the database order, with their display names', () => {
    const links = Array.from(el().querySelectorAll('.dk-header__nav a')).map(a => a.textContent?.trim());
    expect(links).toEqual([
      'Desechables', 'Cartuchos y baterías', 'Bases libres', 'Sales', 'Repuesto', 'Recargable', 'Tabaqueria',
      'Promociones', 'Guías', 'La tienda',
    ]);
  });

  it('links each category to the catalog filtered by it, and the sections to their pages', () => {
    const hrefs = Array.from(el().querySelectorAll('.dk-header__nav a')).map(a => a.getAttribute('href'));
    expect(hrefs.slice(0, 7)).toEqual([
      '/catalog/desechables', '/catalog/cartuchos-y-baterias', '/catalog/bases-libres', '/catalog/sales', '/catalog/repuestos', '/catalog/recargables', '/catalog/tabaqueria',
    ]);
    expect(hrefs.slice(-3)).toEqual(['/promotions', '/guides', '/store']);
  });

  it('marks the category being shown in the catalog', async () => {
    const current = () => el().querySelectorAll('.dk-header__nav a[aria-current="page"]');
    await TestBed.inject(Router).navigateByUrl('/catalog/cartuchos-y-baterias?brand=waka');
    fixture.detectChanges();
    expect(Array.from(current()).map(a => a.textContent?.trim())).toEqual(['Cartuchos y baterías']);
    await TestBed.inject(Router).navigateByUrl('/catalog?categoryId=5'); // old address
    fixture.detectChanges();
    expect(Array.from(current()).map(a => a.textContent?.trim())).toEqual(['Bases libres']);
    await TestBed.inject(Router).navigateByUrl('/catalog/base-libre'); // old name
    fixture.detectChanges();
    expect(Array.from(current()).map(a => a.textContent?.trim())).toEqual(['Bases libres']);
    await TestBed.inject(Router).navigateByUrl('/catalog/esencias'); // older name
    fixture.detectChanges();
    expect(Array.from(current()).map(a => a.textContent?.trim())).toEqual(['Bases libres']);
    await TestBed.inject(Router).navigateByUrl('/catalog/sales');
    fixture.detectChanges();
    expect(Array.from(current()).map(a => a.textContent?.trim())).toEqual(['Sales']);
    await TestBed.inject(Router).navigateByUrl('/catalog?search=uva');
    fixture.detectChanges();
    expect(current().length).toBe(0);
  });

  it('opens the search panel from both search buttons, passing the button for focus return', () => {
    const buttons = el().querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]');
    expect(buttons.length).toBe(2); // computer and phone versions
    buttons[1].click();
    expect(searchPanel.open).toHaveBeenCalledWith(buttons[1]);
  });

  it('every icon-only control has an accessible name', () => {
    fixture.componentRef.setInput('backHref', '/catalog');
    fixture.detectChanges();
    const iconOnly = el().querySelectorAll('.dk-icon-btn');
    expect(iconOnly.length).toBeGreaterThan(0);
    iconOnly.forEach(control => expect(control.getAttribute('aria-label')).toBeTruthy());
  });

  it('shows the cart count and a badge only when there are items', () => {
    expect(el().querySelector('.dk-header__badge')).toBeNull();
    count$.next(3);
    fixture.detectChanges();
    expect(el().querySelector('.dk-header__badge')?.textContent?.trim()).toBe('3');
    expect(el().querySelector('.dk-header__cart')?.textContent).toContain('Carrito (3)');
  });

  it('shows the back arrow only when the page gives a back address', () => {
    expect(el().querySelector('.dk-header__back')).toBeNull();
    fixture.componentRef.setInput('backHref', '/catalog');
    fixture.detectChanges();
    expect(el().querySelector('.dk-header__back')).not.toBeNull();
  });

  it('back goes to the previous page if there is one, otherwise to the back address', async () => {
    fixture.componentRef.setInput('backHref', '/catalog');
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const back = spyOn(TestBed.inject(Location), 'back');

    (el().querySelector('.dk-header__back') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith('/catalog');
    expect(back).not.toHaveBeenCalled();

    spyOnProperty(router, 'lastSuccessfulNavigation').and.returnValue({ previousNavigation: {} } as any);
    (el().querySelector('.dk-header__back') as HTMLElement).click();
    expect(back).toHaveBeenCalled();
  });

  it('switches the language with the EN / ES button and updates the category names', () => {
    const toggle = el().querySelector('.lang-btn') as HTMLButtonElement;
    expect(toggle.textContent?.trim()).toBe('EN');
    expect(toggle.getAttribute('lang')).toBe('en');
    expect(toggle.getAttribute('aria-label')).toBe('Switch to English');

    toggle.click();
    fixture.detectChanges();
    expect(lang$.value).toBe('en');
    expect(toggle.textContent?.trim()).toBe('ES');
    expect(toggle.getAttribute('aria-label')).toBe('Cambiar a español');
    expect(el().querySelector('.dk-header__nav a')?.textContent?.trim()).toBe('Disposables');
  });
});
