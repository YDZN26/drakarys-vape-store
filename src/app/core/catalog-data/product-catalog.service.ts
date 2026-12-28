import { Injectable, inject } from '@angular/core';
import { Observable, defer, from } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { Product } from '../models/product.model';
import { mapToProduct } from '../models/product.mapper';
import { SupabaseService } from '../supabase/supabase.service';
import { ProductModel, groupByModel, isHiddenTestProduct } from './model-grouping';

const CATALOG_COLUMNS =
  'producto_id, nombre, descripcion, precio, stock, estado, imagen, images, flavor, nicotine_mg, product_type, featured, categoria_id';

/** Supabase returns at most 1,000 rows per request (spec 09, 4.1). */
export const CATALOG_PAGE_SIZE = 1000;

interface PageResult {
  data: unknown[] | null;
  error: unknown;
}

/**
 * Reads every page until one comes back incomplete, so the catalog never gets cut
 * silently when it grows past one page.
 */
export async function readAllPages(
  readPage: (from: number, to: number) => PromiseLike<PageResult>,
  pageSize = CATALOG_PAGE_SIZE,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await readPage(start, start + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

/**
 * All active products, read once and grouped in the browser (spec 09, 4.1).
 * Ordered by producto_id so pages never overlap or skip rows.
 * The result is kept only when the reading worked; after an error the next call tries again.
 */
@Injectable({ providedIn: 'root' })
export class ProductCatalogService {
  private readonly supabase = inject(SupabaseService);
  private products$: Observable<Product[]> | null = null;

  getProducts(): Observable<Product[]> {
    this.products$ ??= defer(() => from(this.readProducts())).pipe(
      catchError(error => {
        this.products$ = null;
        throw error;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.products$;
  }

  /** Reads again, ignoring what is kept (data older than 5 minutes, spec 09 9.47). */
  reload(): Observable<Product[]> {
    this.products$ = null;
    return this.getProducts();
  }

  getModels(): Observable<ProductModel[]> {
    return this.getProducts().pipe(map(groupByModel));
  }

  private async readProducts(): Promise<Product[]> {
    const rows = await readAllPages((start, end) =>
      this.supabase.client
        .from('producto')
        .select(CATALOG_COLUMNS)
        .eq('estado', true)
        .order('producto_id', { ascending: true })
        .range(start, end),
    );
    return rows
      .map(row => mapToProduct(row))
      .filter(product => product.isActive && !isHiddenTestProduct(product.name));
  }
}
