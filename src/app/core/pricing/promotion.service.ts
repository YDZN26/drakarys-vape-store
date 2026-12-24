import { Injectable, inject } from '@angular/core';
import { Observable, defer, from } from 'rxjs';
import { SupabaseService } from '../supabase/supabase.service';
import { Discount, Promotion, PromotionGroup, PromotionMode } from './promotion.model';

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
  /** Combos in "producto" mode: the group that goes down. */
  modo?: string | null;
  valor?: number | string | null;
}

interface ProductRow {
  promocion_id: number;
  grupo_id: number | null;
  producto_id: number;
  /** Price promotions: this product's own discount (wins over the general one). */
  modo?: string | null;
  valor?: number | string | null;
}

const toNumber = (value: number | string | null): number | null =>
  value === null || value === undefined || value === '' ? null : Number(value);

const KINDS: Record<string, Promotion['kind']> = { kit: 'kit', precio: 'price', combo: 'combo' };
const MODES: Record<string, PromotionMode> = { fijo: 'fixed', porcentaje: 'percent', monto: 'amount', producto: 'product' };

/** The mode of a promotion, only when it is one its type uses; otherwise null (never guessed). */
function modeOf(kind: Promotion['kind'], modo: string | null): PromotionMode | null {
  const mode = modo ? MODES[modo] ?? null : null;
  if (kind === 'price') return mode === 'fixed' || mode === 'percent' ? mode : null;
  if (kind === 'combo') return mode === 'amount' || mode === 'percent' || mode === 'product' ? mode : null;
  return null;
}

/** modo and valor of a group or product row: a valid discount, or null. */
function discountOfRow(row: { modo?: string | null; valor?: number | string | null }): Discount | null {
  const value = toNumber(row.valor ?? null);
  const mode = row.modo === 'fijo' ? 'fixed' : row.modo === 'porcentaje' ? 'percent' : null;
  if (!mode || value === null || !(value > 0) || (mode === 'percent' && value >= 100)) return null;
  return { mode, value };
}

/**
 * Builds the promotions from the three tables. Order of the rows does not matter.
 * A type the web does not know is left out, so it never changes a price.
 */
export function buildPromotions(rows: PromotionRow[], groups: GroupRow[], products: ProductRow[]): Promotion[] {
  return rows
    .filter(row => Object.prototype.hasOwnProperty.call(KINDS, row.tipo))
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
          discount: discountOfRow(g),
        }));
      const kind = KINDS[row.tipo];
      const loose = own.filter(p => p.grupo_id === null || p.grupo_id === undefined);
      const productDiscounts: Record<number, Discount> = {};
      for (const p of loose) {
        const discount = discountOfRow(p);
        if (discount) productDiscounts[p.producto_id] = discount;
      }
      return {
        id: row.promocion_id,
        name: row.nombre,
        kind,
        kitPrice: toNumber(row.precio_kit),
        mode: modeOf(kind, row.modo),
        value: toNumber(row.valor),
        start: parseUtc(row.inicio) ?? new Date(0),
        end: parseUtc(row.fin),
        active: row.activo === true,
        groups: kind === 'price' ? [] : promotionGroups.map(g => (kind === 'combo' ? g : { ...g, discount: null })),
        productIds: kind === 'price' ? loose.map(p => p.producto_id).sort((a, b) => a - b) : [],
        productDiscounts: kind === 'price' ? productDiscounts : {},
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
        .select('grupo_id, promocion_id, nombre, cantidad, orden, modo, valor')
        .order('orden', { ascending: true })
        .order('grupo_id', { ascending: true }),
      db
        .from('promocion_producto')
        .select('promocion_id, grupo_id, producto_id, modo, valor')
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
