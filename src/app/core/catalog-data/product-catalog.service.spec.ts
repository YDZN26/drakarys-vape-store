import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SupabaseService } from '../supabase/supabase.service';
import { CATALOG_PAGE_SIZE, ProductCatalogService, readAllPages } from './product-catalog.service';

const row = (id: number, nombre = `Producto ${id}`) => ({
  producto_id: id,
  nombre,
  precio: 10,
  stock: 1,
  estado: true,
  categoria_id: 2,
});

describe('ProductCatalogService', () => {
  describe('readAllPages', () => {
    it('reads pages of 1,000 until one comes back incomplete', async () => {
      const all = Array.from({ length: 2345 }, (_, i) => i + 1);
      const asked: [number, number][] = [];
      const rows = await readAllPages(async (from, to) => {
        asked.push([from, to]);
        return { data: all.slice(from, to + 1), error: null };
      });
      expect(rows.length).toBe(2345);
      expect(asked).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
    });

    it('asks one more page when the last one is exactly full', async () => {
      const asked: number[] = [];
      const rows = await readAllPages(async from => {
        asked.push(from);
        return { data: from === 0 ? new Array(CATALOG_PAGE_SIZE).fill(0) : [], error: null };
      });
      expect(rows.length).toBe(CATALOG_PAGE_SIZE);
      expect(asked).toEqual([0, 1000]);
    });

    it('fails instead of returning part of the catalog', async () => {
      await expectAsync(
        readAllPages(async from => (from === 0
          ? { data: new Array(CATALOG_PAGE_SIZE).fill(0), error: null }
          : { data: null, error: new Error('timeout') })),
      ).toBeRejectedWithError('timeout');
    });
  });

  describe('getProducts', () => {
    let calls: { ranges: [number, number][]; filters: unknown[][]; orders: unknown[][] };
    let responses: { data: unknown[] | null; error: unknown }[];

    const setUp = () => {
      calls = { ranges: [], filters: [], orders: [] };
      let n = 0;
      const query = {
        select: () => query,
        eq: (...args: unknown[]) => (calls.filters.push(args), query),
        order: (...args: unknown[]) => (calls.orders.push(args), query),
        range: (from: number, to: number) => {
          calls.ranges.push([from, to]);
          return Promise.resolve(responses[Math.min(n++, responses.length - 1)]);
        },
      };
      TestBed.configureTestingModule({
        providers: [{ provide: SupabaseService, useValue: { client: { from: () => query } } }],
      });
      return TestBed.inject(ProductCatalogService);
    };

    it('reads active products ordered by producto_id and hides the test products', async () => {
      responses = [{ data: [row(3), row(338, 'Producto Prueba'), row(392, 'producto prueba 2'), row(7)], error: null }];
      const products = await firstValueFrom(setUp().getProducts());
      expect(products.map(p => p.id)).toEqual([3, 7]);
      expect(calls.filters).toEqual([['estado', true]]);
      expect(calls.orders).toEqual([['producto_id', { ascending: true }]]);
    });

    it('reads once and shares the result', async () => {
      responses = [{ data: [row(1)], error: null }];
      const service = setUp();
      await firstValueFrom(service.getProducts());
      await firstValueFrom(service.getModels());
      expect(calls.ranges.length).toBe(1);
    });

    it('does not keep an error: the next call tries again', async () => {
      responses = [{ data: null, error: new Error('offline') }, { data: [row(1)], error: null }];
      const service = setUp();
      await expectAsync(firstValueFrom(service.getProducts())).toBeRejected();
      expect((await firstValueFrom(service.getProducts())).length).toBe(1);
    });

    it('groups the products by model', async () => {
      responses = [{ data: [row(1, 'Waka (Uva)'), row(2, 'Waka (Menta)'), row(3, 'Otro')], error: null }];
      const models = await firstValueFrom(setUp().getModels());
      expect(models.map(m => [m.name, m.variants.length])).toEqual([['Waka', 2], ['Otro', 1]]);
    });
  });
});
