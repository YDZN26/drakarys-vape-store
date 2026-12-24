import { Injectable } from '@angular/core';
import { from, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Product } from '../../core/models/product.model';
import { mapToProduct } from '../../core/models/product.mapper';
import { ProductFilters } from '../../core/models/product-filters.model';
import { SortOption } from '../../core/models/sort-option.model';
import { SupabaseService } from '../../core/supabase/supabase.service';

const PRODUCT_COLUMNS =
  'producto_id, nombre, descripcion, precio, stock, estado, imagen, images, flavor, nicotine_mg, product_type, featured, categoria_id';

/**
 * Product reads still used by the home page (phase 6) and the product page (phase 4).
 * The catalog and the search use ProductCatalogService and the catalog search (spec 09, phase 3).
 */
@Injectable({ providedIn: 'root' })
export class ProductService {
  constructor(private supabaseService: SupabaseService) {}

  getProducts(
    filters: ProductFilters,
    sort: SortOption,
    page: number,
    pageSize = 20
  ): Observable<Product[]> {
    let query = this.supabaseService.client.from('producto').select(PRODUCT_COLUMNS);

    if (filters.categoryId !== undefined) {
      query = query.eq('categoria_id', filters.categoryId);
    }

    query = this.applySort(query, sort);

    const start = page * pageSize;
    query = query.range(start, start + pageSize - 1);

    return from(query).pipe(
      map(({ data, error }) => {
        if (error) throw error;
        // Second layer of defense: never trust RLS silently, filter estado
        // client-side too even though anon SELECT is already scoped to it.
        return (data ?? []).map(row => mapToProduct(row)).filter(product => product.isActive);
      }),
      catchError(error => {
        console.error('[ProductService] Failed to load products', error);
        return of([]);
      })
    );
  }

  getProductById(id: number): Observable<Product | null> {
    return from(
      this.supabaseService.client
        .from('producto')
        .select(PRODUCT_COLUMNS)
        .eq('producto_id', id)
        .eq('estado', true)
        .single()
    ).pipe(
      map(({ data, error }) => {
        if (error || !data) return null;
        return mapToProduct(data);
      }),
      catchError(error => {
        console.error('[ProductService] Failed to load product by id', error);
        return of(null);
      })
    );
  }

  private applySort(query: any, sort: SortOption): any {
    query = query.order('disponible', { ascending: false });

    switch (sort) {
      case SortOption.PriceLowToHigh:
        return query.order('precio', { ascending: true });
      case SortOption.PriceHighToLow:
        return query.order('precio', { ascending: false });
      case SortOption.Newest:
        return query.order('producto_id', { ascending: false });
      default:
        return query.order('nombre', { ascending: true });
    }
  }
}
