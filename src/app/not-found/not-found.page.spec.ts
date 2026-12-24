import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CategoryService } from '../catalog/services/category.service';
import { CartService } from '../core/cart/cart.service';
import { SearchPanelService } from '../core/search-panel/search-panel.service';
import { NotFoundPage } from './not-found.page';

describe('NotFoundPage', () => {
  let harness: RouterTestingHarness;
  const open = jasmine.createSpy('open');
  const el = (): HTMLElement => harness.routeNativeElement!;

  beforeEach(async () => {
    open.calls.reset();
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([{ path: '**', component: NotFoundPage }]),
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
        { provide: SearchPanelService, useValue: { open, close: () => undefined, isOpen: () => false } },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/esto-no-existe');
    harness.detectChanges();
  });

  it('message, "Ir al inicio" and "Buscar un producto"', () => {
    expect(el().querySelector('h1')?.textContent?.trim()).toBe('notFound.title');
    const home = el().querySelector('.not-found a');
    expect(home?.getAttribute('href')).toBe('/home');
    expect(home?.textContent?.trim()).toBe('notFound.home');
  });

  it('"Buscar un producto" opens the search panel', () => {
    const button = el().querySelector<HTMLButtonElement>('.not-found button')!;
    button.click();
    expect(open).toHaveBeenCalledWith(button);
  });

  it('is not indexed', () => {
    expect(TestBed.inject(Meta).getTag('name="robots"')?.content).toBe('noindex');
  });
});
