import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of } from 'rxjs';
import { CategoryService } from '../catalog/services/category.service';
import { CartService } from '../core/cart/cart.service';
import { FirstVapeGuidePage } from '../first-vape-guide/first-vape-guide.page';
import { SaltVsFreebaseGuidePage } from '../salt-vs-freebase-guide/salt-vs-freebase-guide.page';
import { GuidesPage } from './guides.page';

@Component({ selector: 'app-stub', template: 'stub' })
class StubComponent {}

describe('Guides', () => {
  let harness: RouterTestingHarness;
  const el = (): HTMLElement => harness.routeNativeElement!;

  async function open(url: string) {
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), TranslateModule.forRoot()],
      providers: [
        provideRouter([
          { path: 'guides', component: GuidesPage },
          { path: 'guides/first-vape', component: FirstVapeGuidePage },
          { path: 'guides/salt-vs-freebase', component: SaltVsFreebaseGuidePage },
          { path: '**', component: StubComponent },
        ]),
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: CartService, useValue: { totalItemCount$: new BehaviorSubject(0) } },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  it('/guides lists the two published guides and not Eco III', async () => {
    await open('/guides');
    const links = Array.from(el().querySelectorAll('.guide-card a')).map(a => a.getAttribute('href'));
    expect(links).toEqual(['/guides/first-vape', '/guides/salt-vs-freebase']);
    expect(el().textContent).not.toMatch(/eco ?iii|eco3/i);
    expect(el().querySelectorAll('h1').length).toBe(1);
  });

  for (const [url, title] of [
    ['/guides/first-vape', 'guides.primerVape.title'],
    ['/guides/salt-vs-freebase', 'common.salesVsFreebaseTitle'],
  ]) {
    it(`${url}: published title, back to all guides and it ends with the finder`, async () => {
      await open(url);
      expect(el().querySelector('h1')?.textContent?.trim()).toBe(title);
      expect(el().querySelector('.guide__back')?.getAttribute('href')).toBe('/guides');
      const article = el().querySelector('article')!;
      const last = article.lastElementChild!;
      expect(last.tagName.toLowerCase()).toBe('app-guide-end');
      expect(last.querySelector('a')?.getAttribute('href')).toBe('/finder');
      // Headings in order: one h1, then h2 only.
      expect(article.querySelectorAll('h1').length).toBe(1);
      expect(article.querySelectorAll('h3, h4').length).toBe(0);
    });
  }
});
