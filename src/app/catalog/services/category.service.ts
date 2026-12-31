import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, from } from 'rxjs';
import { filter, switchMap } from 'rxjs/operators';
import { Category } from '../../core/models/category.model';
import { SupabaseService } from '../../core/supabase/supabase.service';

/**
 * Categories in the order the owner sets in the POS, shared by every header and page.
 * - The first reading is shared; an error is never kept: the next call tries again, and
 *   meanwhile the list is empty.
 * - refresh() reads again when the app changes a category (spec 09, 9.85). Whoever shows
 *   the list gets the new one; a failed reading keeps the one shown.
 */
@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly supabaseService = inject(SupabaseService);

  /** Last list; null until the first reading answered. */
  private readonly list$ = new BehaviorSubject<Category[] | null>(null);
  private readonly shown$ = this.list$.pipe(filter((list): list is Category[] => list !== null));
  private loaded = false;
  private reading: Promise<void> | null = null;

  getCategories(): Observable<Category[]> {
    if (this.loaded) return this.shown$;
    return from(this.firstReading()).pipe(switchMap(() => this.shown$));
  }

  /** Reads again, only once the list was read (nothing shows it otherwise). */
  async refresh(): Promise<void> {
    if (!this.loaded) return;
    try {
      const list = await this.read();
      const current = this.list$.value;
      if (JSON.stringify(current) !== JSON.stringify(list)) this.list$.next(list);
    } catch {
      // The list shown stays.
    }
  }

  private firstReading(): Promise<void> {
    this.reading ??= this.read()
      .then(list => {
        this.loaded = true;
        this.list$.next(list);
      })
      .catch(error => {
        console.error('[CategoryService] Failed to load categories', error);
        if (this.list$.value === null) this.list$.next([]);
      })
      .finally(() => (this.reading = null));
    return this.reading;
  }

  private async read(): Promise<Category[]> {
    const { data, error } = await this.supabaseService.client
      .from('categoria')
      .select('categoria_id, nombre, orden')
      // Same order the owner sets in the POS (Opciones → Categorías).
      .order('orden', { ascending: true, nullsFirst: false });
    if (error) throw error;
    return (data ?? []).map(row => this.mapToCategory(row));
  }

  private mapToCategory(row: { categoria_id: number; nombre: string }): Category {
    return {
      id: row.categoria_id,
      name: row.nombre,
    };
  }
}
