import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CATALOG_CHILDREN } from '../../catalog/catalog.routes';
import { Router, provideRouter } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { CartService } from '../cart/cart.service';
import { BottomNavComponent } from './bottom-nav.component';

@Component({ selector: 'app-page-stub', template: '' })
class PageStubComponent {}

describe('BottomNavComponent', () => {
  let count$: BehaviorSubject<number>;

  beforeEach(() => {
    count$ = new BehaviorSubject(0);
    TestBed.configureTestingModule({
      imports: [BottomNavComponent, IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'home', component: PageStubComponent },
          { path: 'catalog', component: PageStubComponent, children: CATALOG_CHILDREN },
        ]),
        { provide: CartService, useValue: { totalItemCount$: count$.asObservable() } },
      ],
    });
  });

  it('links to Inicio, Catálogo, Carrito and Ayuda (the store page)', () => {
    const fixture = TestBed.createComponent(BottomNavComponent);
    fixture.detectChanges();
    const hrefs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a')).map(a => a.getAttribute('href'));
    expect(hrefs).toEqual(['/home', '/catalog', '/cart', '/store']);
  });

  it('marks the current section and shows the cart count', async () => {
    const fixture = TestBed.createComponent(BottomNavComponent);
    await TestBed.inject(Router).navigateByUrl('/catalog/desechables');
    count$.next(2);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/catalog');
    expect(el.querySelector('.dk-bottom-nav__badge')?.textContent?.trim()).toBe('2');
  });
});
