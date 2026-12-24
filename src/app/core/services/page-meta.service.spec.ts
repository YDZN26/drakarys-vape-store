import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { PageMetaService } from './page-meta.service';

describe('PageMetaService', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] }));

  it('sets the title and the description of a page, with its values', () => {
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', { meta: { product: { title: '{{name}} | Tienda', description: '{{name}}: {{price}}' } } });
    translate.use('es');
    TestBed.inject(PageMetaService).set('product', { name: 'Kit Life Pod Eco III', price: 'Bs. 405' });
    expect(TestBed.inject(Title).getTitle()).toBe('Kit Life Pod Eco III | Tienda');
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toBe('Kit Life Pod Eco III: Bs. 405');
  });

  it('"page not found" is not indexed, and the next page removes the noindex', () => {
    const meta = TestBed.inject(Meta);
    const service = TestBed.inject(PageMetaService);
    service.set('notFound', {}, { noindex: true });
    expect(meta.getTag('name="robots"')?.content).toBe('noindex');
    service.set('store');
    expect(meta.getTag('name="robots"')).toBeNull();
  });

  it('before the texts arrive it keeps the current title', () => {
    TestBed.inject(Title).setTitle('Drakarys Vape Store');
    TestBed.inject(PageMetaService).set('finder');
    expect(TestBed.inject(Title).getTitle()).toBe('Drakarys Vape Store');
  });
});
