import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CategoryService } from '../catalog/services/category.service';
import { CartService } from '../core/cart/cart.service';
import { STORE_ADDRESS, STORE_MAPS_URL, whatsappDisplay } from '../core/constants/store-info';
import { StorePage } from './store.page';

@Component({ selector: 'app-stub', template: 'stub' })
class StubComponent {}

/** Stands in for IntersectionObserver: the map part "arrives" only when the test says so. */
class FakeObserver {
  static last: FakeObserver | null = null;
  constructor(readonly callback: IntersectionObserverCallback) {
    FakeObserver.last = this;
  }
  observe(): void {}
  disconnect(): void {}
  reach(): void {
    this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

describe('StorePage', () => {
  let harness: RouterTestingHarness;
  let realObserver: typeof IntersectionObserver;
  const el = (): HTMLElement => harness.routeNativeElement!;
  const text = (selector: string) => el().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  beforeEach(async () => {
    realObserver = window.IntersectionObserver;
    (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = FakeObserver;
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'store', component: StorePage },
          { path: '**', component: StubComponent },
        ]),
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/store');
    harness.detectChanges();
  });

  afterEach(() => {
    window.IntersectionObserver = realObserver;
    FakeObserver.last = null;
  });

  it('address, hours and WhatsApp come from store-info', () => {
    const values = Array.from(el().querySelectorAll('.store__data dd')).map(d => d.textContent?.trim());
    expect(values).toEqual([STORE_ADDRESS, 'Lunes a sábado, de 10:30 a 21:00', whatsappDisplay()]);
  });

  it('"Cómo llegar" is the Maps link of the store, and works before the map exists', () => {
    expect(el().querySelector('iframe')).toBeNull();
    const directions = Array.from(el().querySelectorAll('a')).find(a => a.textContent?.includes('store.directions'));
    expect(directions?.getAttribute('href')).toBe(STORE_MAPS_URL);
    expect(directions?.getAttribute('target')).toBe('_blank');
  });

  it('the map is created only when its part reaches the screen, with a name', () => {
    expect(FakeObserver.last).not.toBeNull();
    FakeObserver.last!.reach();
    harness.detectChanges();
    const map = el().querySelector('iframe')!;
    expect(map.getAttribute('src')).toContain('q=-19.0460561,-65.2601491');
    expect(map.getAttribute('title')).toBe('store.mapTitle');
  });

  it('headings in order and the four questions, the first one open', () => {
    expect(text('h1')).toBe('store.title');
    expect(Array.from(el().querySelectorAll('h2')).map(h => h.textContent?.trim())).toEqual([
      'store.where', 'store.warranty.title', 'store.original.title', 'store.faq.title',
    ]);
    const questions = Array.from(el().querySelectorAll('details'));
    expect(questions.map(d => d.querySelector('summary')?.textContent?.trim())).toEqual([
      'store.faq.order.q', 'store.faq.delivery.q', 'store.faq.payment.q', 'store.faq.minors.q',
    ]);
    expect(questions.map(d => d.open)).toEqual([true, false, false, false]);
  });
});
