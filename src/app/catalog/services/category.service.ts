import { Injectable, inject } from '@angular/core';
import { Observable, defer, of } from 'rxjs';
import { catchError, map, shareReplay, tap } from 'rxjs/operators';
import { Category } from '../../core/models/category.model';
import { SupabaseService } from '../../core/supabase/supabase.service';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly supabaseService = inject(SupabaseService);

  /** Last successful result, shared by every header and page. Errors are never cached. */
  private cache$: Observable<Category[]> | null = null;

  getCategories(): Observable<Category[]> {
    if (!this.cache$) {
      const request$ = defer(() =>
        this.supabaseService.client
          .from('categoria')
          .select('categoria_id, nombre, orden')
          // Same order the owner sets in the POS (Opciones → Categorías).
          .order('orden', { ascending: true, nullsFirst: false })
      ).pipe(
        map(({ data, error }) => {
          if (error) throw error;
          return (data ?? []).map(row => this.mapToCategory(row));
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

      this.cache$ = request$.pipe(
        tap({ error: () => (this.cache$ = null) }), // next call tries again
        catchError(error => {
          console.error('[CategoryService] Failed to load categories', error);
          return of([]);
        }),
      );
    }
    return this.cache$;
  }

  private mapToCategory(row: { categoria_id: number; nombre: string }): Category {
    return {
      id: row.categoria_id,
      name: row.nombre,
    };
  }
}
