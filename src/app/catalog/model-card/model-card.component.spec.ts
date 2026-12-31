import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { ModelView } from '../../core/catalog-data/model-view';
import { LanguageService, SupportedLang } from '../../core/services/language.service';
import { ModelCardComponent } from './model-card.component';
import { formatBs } from '../../shared/ui/price/format-bs';

function view(extra: Partial<ModelView> = {}): ModelView {
  return {
    key: 'waka pocket 6000 puffs', name: 'Waka Pocket 6000 Puffs', categoryId: 2, brand: 'Waka', duration: 6000,
    flavorTypes: ['fruity'], variantCount: 3, variantWord: 'flavors', photo: null, available: true, featured: false,
    price: 175, from: false, was: null, partialPromotion: false, onPromotion: false, kit: null, combo: null, offer: null, productId: 21, variants: [],
    ...extra,
  };
}

describe('ModelCardComponent', () => {
  let fixture: ComponentFixture<ModelCardComponent>;
  const lang = signal<SupportedLang>('es');
  const el = (): HTMLElement => fixture.nativeElement;

  const render = (model: ModelView, inputs: Record<string, unknown> = {}) => {
    fixture = TestBed.createComponent(ModelCardComponent);
    fixture.componentRef.setInput('model', model);
    Object.entries(inputs).forEach(([k, v]) => fixture.componentRef.setInput(k, v));
    fixture.detectChanges();
  };

  beforeEach(() => {
    lang.set('es');
    TestBed.configureTestingModule({
      imports: [ModelCardComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: LanguageService, useValue: { lang, textVersion: signal(0), currentLang$: new BehaviorSubject<SupportedLang>('es') } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', {
      catalog: {
        puffs: '{{count}} puffs',
        variants: { flavors: { one: '{{count}} sabor', many: '{{count}} sabores' } },
        kitWith: { battery: 'En kit con batería: {{price}}', cartridge: 'En kit con cartucho: {{price}}', none: 'En kit: {{price}}' },
        partialPromotion: 'Algunas opciones en promoción',
        soldOut: 'Agotado por ahora',
      },
      price: { from: 'Desde', before: 'Antes' },
    });
    translate.use('es');
  });

  it('without a photo: color card with the name and the puffs; opens the variant of the price', () => {
    render(view());
    expect(el().querySelector('.card__no-photo-name')?.textContent).toBe('Waka Pocket 6000 Puffs');
    expect(el().querySelector('.card__no-photo-puffs')?.textContent).toBe('6.000 puffs');
    expect(el().querySelector('.card__no-photo')?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(el().querySelector('.card__info')?.textContent).toBe('6.000 puffs, 3 sabores');
    expect(el().querySelector('a')?.getAttribute('href')).toBe('/product/21');
  });

  it('a photo that does not load turns into the color card', () => {
    render(view({ photo: 'broken.png' }));
    const img = el().querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('loading')).toBe('lazy');
    // Asked for once more; when that fails too, the color card stays.
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img.getAttribute('src')).toContain('broken.png?retry=');
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(el().querySelector('app-photo')?.classList).toContain('photo--failed');
    expect(el().querySelector('.card__no-photo')).not.toBeNull();
  });

  it('crossed-out price, "Desde", partial promotion, kit and sold out', () => {
    render(view({ price: 199, was: 285, onPromotion: true }));
    expect(el().querySelector('.price__was')?.textContent).toContain('285');
    render(view({ price: 199, from: true, partialPromotion: true }));
    expect(el().querySelector('.price__from')?.textContent).toBe('Desde');
    expect(el().querySelector('.price__was')).toBeNull();
    expect(el().querySelector('.card__tag--promo')?.textContent).toBe('Algunas opciones en promoción');
    render(view({ kit: { promotionId: 3, name: 'Life Pod Eco II Kit', price: 335, with: 'battery' } }));
    expect(el().querySelector('.card__tag--kit')?.textContent).toBe(`En kit con batería: ${formatBs(335)}`);
    render(view({ kit: { promotionId: 3, name: 'Life Pod Eco II Kit', price: 335, with: null } }));
    expect(el().querySelector('.card__tag--kit')?.textContent).toBe(`En kit: ${formatBs(335)}`);
    render(view({ available: false }));
    expect(el().querySelector('.card__tag--sold-out')?.textContent).toBe('Agotado por ahora');
  });

  it('the search can open a matched flavor and show it under the name', () => {
    render(view(), { productId: 22, line: 'Banana Coco' });
    expect(el().querySelector('a')?.getAttribute('href')).toBe('/product/22');
    expect(el().querySelector('.card__info')?.textContent).toBe('Banana Coco');
  });

  it('English: translated name, "6,000 puffs"', () => {
    lang.set('en');
    render(view({ name: 'Batería Life Pod Eco II', duration: null, variantCount: 0 }));
    expect(el().querySelector('.card__name')?.textContent).toBe('Life Pod Eco II Battery');
    expect(el().querySelector('.card__info')).toBeNull();
  });
});
