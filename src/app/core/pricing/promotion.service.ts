import { Injectable, inject } from '@angular/core';
import { Observable, defer, from } from 'rxjs';
import { SupabaseService } from '../supabase/supabase.service';
import { Promotion, PromotionGroup } from './promotion.model';

/** Database times have no time zone and are UTC (spec 09, 4.5). */
export function parseUtc(value: string | null | undefined): Date | null {
  if (!value) return null;
  const hasZone = /(z|[+-]\d{2}(:?\d{2})?)$/i.test(value.trim());
  const date = new Date(hasZone ? value : `${value.trim()}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

interface PromotionRow {
  promocion_id: number;
  nombre: string;
  tipo: string;
  precio_kit: number | string | null;
  modo: string | null;
  valor: number | string | null;
  inicio: string;
  fin: string | null;
  activo: boolean;
}

interface GroupRow {
  grupo_id: number;
  promocion_id: number;
  nombre: string;
  cantidad: number;
  orden: number;
}

interface ProductRow {
  promocion_id: number;
  grupo_id: number | null;
  producto_id: number;
}

const toNumber = (value: number | string | null): number | null =>
  value === null || value === undefined || value === '' ? null : Number(value);

/** Builds the promotions from the three tables. Order of the rows does not matter. */
export function buildPromotions(rows: PromotionRow[], groups: GroupRow[], products: ProductRow[]): Promotion[] {
  return rows
    .map((row): Promotion => {
      const own = products.filter(p => p.promocion_id === row.promocion_id);
      const promotionGroups: PromotionGroup[] = groups
        .filter(g => g.promocion_id === row.promocion_id)
        .sort((a, b) => a.orden - b.orden || a.grupo_id - b.grupo_id)
        .map(g => ({
          id: g.grupo_id,
          name: g.nombre,
          quantity: g.cantidad,
          order: g.orden,
          productIds: own.filter(p => p.grupo_id === g.grupo_id).map(p => p.producto_id).sort((a, b) => a - b),
        }));
      const kind = row.tipo === 'kit' ? 'kit' : 'price';
      return {
        id: row.promocion_id,
        name: row.nombre,
        kind,
        kitPrice: toNumber(row.precio_kit),
        mode: row.modo === 'porcentaje' ? 'percent' : row.modo === 'fijo' ? 'fixed' : null,
        value: toNumber(row.valor),
        start: parseUtc(row.inicio) ?? new Date(0),
        end: parseUtc(row.fin),
        active: row.activo === true,
        groups: kind === 'kit' ? promotionGroups : [],
        productIds: kind === 'price' ? own.map(p => p.producto_id).sort((a, b) => a - b) : [],
      };
    })
    .sort((a, b) => b.id - a.id);
}

/**
 * Reads the promotions in force. The database decides which ones are in force (anon
 * only sees those). Every call reads again: the cart reads when it opens and right
 * before sending the order (spec 09, 4.5).
 * A failed reading is an ERROR, never "no promotions": showing normal prices as if
 * there were none would give the customer a wrong total.
 */
@Injectable({ providedIn: 'root' })
export class PromotionService {
  private readonly supabase = inject(SupabaseService);

  getPromotions(): Observable<Promotion[]> {
    return defer(() => from(this.read()));
  }

  private async read(): Promise<Promotion[]> {
    const db = this.supabase.client;
    const [promotions, groups, products] = await Promise.all([
      // Explicit order, newest first: on a tie between price promotions the newest wins.
      // `creado_por` is not requested: anon cannot read it and the web does not need it.
      db
        .from('promocion')
        .select('promocion_id, nombre, tipo, precio_kit, modo, valor, inicio, fin, activo')
        .order('promocion_id', { ascending: false }),
      db
        .from('promocion_grupo')
        .select('grupo_id, promocion_id, nombre, cantidad, orden')
        .order('orden', { ascending: true })
        .order('grupo_id', { ascending: true }),
      db
        .from('promocion_producto')
        .select('promocion_id, grupo_id, producto_id')
        .order('promocion_id', { ascending: true })
        .order('producto_id', { ascending: true }),
    ]);
    const failed = promotions.error ?? groups.error ?? products.error;
    if (failed) throw failed;
    return buildPromotions(
      (promotions.data ?? []) as PromotionRow[],
      (groups.data ?? []) as GroupRow[],
      (products.data ?? []) as ProductRow[],
    );
  }
}
