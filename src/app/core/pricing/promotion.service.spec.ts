import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SupabaseService } from '../supabase/supabase.service';
import { PromotionService, buildPromotions, parseUtc } from './promotion.service';

type Result = { data: unknown[] | null; error: unknown };

const PROMOTIONS = [
  { promocion_id: 3, nombre: 'Life Pod Eco II Kit', tipo: 'kit', precio_kit: 335, modo: null, valor: null, inicio: '2026-12-22T17:02:00', fin: null, activo: true },
  { promocion_id: 9, nombre: 'Promo Navideña', tipo: 'precio', precio_kit: null, modo: 'fijo', valor: '199', inicio: '2026-12-23T22:51:00', fin: '2027-01-01T03:59:59', activo: true },
  { promocion_id: 12, nombre: 'Diez por ciento', tipo: 'precio', precio_kit: null, modo: 'porcentaje', valor: 10, inicio: '2026-12-23T00:00:00+00:00', fin: null, activo: true },
];
const GROUPS = [
  { grupo_id: 6, promocion_id: 3, nombre: 'Cartucho Life Pod Eco II 10000 Puffs', cantidad: 1, orden: 2 },
  { grupo_id: 5, promocion_id: 3, nombre: 'Bateria Life Pod Eco II', cantidad: 1, orden: 1 },
];
const PRODUCTS = [
  { promocion_id: 9, grupo_id: null, producto_id: 148 },
  { promocion_id: 3, grupo_id: 6, producto_id: 38 },
  { promocion_id: 3, grupo_id: 5, producto_id: 36 },
  { promocion_id: 9, grupo_id: null, producto_id: 147 },
  { promocion_id: 3, grupo_id: 6, producto_id: 37 },
  { promocion_id: 12, grupo_id: null, producto_id: 600 },
];

describe('PromotionService', () => {
  it('reads database times as UTC', () => {
    expect(parseUtc('2027-01-01T03:59:59')!.toISOString()).toBe('2027-01-01T03:59:59.000Z');
    expect(parseUtc('2026-12-23T00:00:00+00:00')!.toISOString()).toBe('2026-12-23T00:00:00.000Z');
    expect(parseUtc('2026-12-23T00:00:00Z')!.toISOString()).toBe('2026-12-23T00:00:00.000Z');
    expect(parseUtc(null)).toBeNull();
    expect(parseUtc('not a date')).toBeNull();
  });

  it('builds the same promotions whatever the order of the rows', () => {
    const expected = buildPromotions(PROMOTIONS, GROUPS, PRODUCTS);
    const reversed = buildPromotions([...PROMOTIONS].reverse(), [...GROUPS].reverse(), [...PRODUCTS].reverse());
    expect(reversed).toEqual(expected);
    // Newest first, groups by `orden`, products sorted.
    expect(expected.map(p => p.id)).toEqual([12, 9, 3]);
    const ecoKit = expected[2];
    expect(ecoKit.kind).toBe('kit');
    expect(ecoKit.groups.map(g => [g.id, g.order, g.productIds])).toEqual([[5, 1, [36]], [6, 2, [37, 38]]]);
    expect(ecoKit.productIds).toEqual([]);
    const navidad = expected[1];
    expect(navidad).toEqual(jasmine.objectContaining({ kind: 'price', mode: 'fixed', value: 199, productIds: [147, 148], groups: [] }));
    expect(navidad.end!.toISOString()).toBe('2027-01-01T03:59:59.000Z');
    expect(expected[0]).toEqual(jasmine.objectContaining({ mode: 'percent', value: 10 }));
  });

  it('reads own discounts, combos and their groups; an unknown type or mode is left out', () => {
    const rows = [
      { promocion_id: 9, nombre: 'Promo Navideña', tipo: 'precio', precio_kit: null, modo: null, valor: null, inicio: '2026-12-23T22:51:00', fin: null, activo: true },
      { promocion_id: 17, nombre: 'Combo Nord', tipo: 'combo', precio_kit: null, modo: 'monto', valor: '60', inicio: '2026-12-24T17:10:00', fin: null, activo: true },
      { promocion_id: 18, nombre: 'Combo Sal', tipo: 'combo', precio_kit: null, modo: 'producto', valor: null, inicio: '2026-12-24T17:10:00', fin: null, activo: true },
      { promocion_id: 19, nombre: 'Raro', tipo: 'combo', precio_kit: null, modo: 'regalo', valor: 5, inicio: '2026-12-24T17:10:00', fin: null, activo: true },
      { promocion_id: 20, nombre: 'Tipo nuevo', tipo: 'sorteo', precio_kit: null, modo: null, valor: null, inicio: '2026-12-24T17:10:00', fin: null, activo: true },
    ];
    const groups = [
      { grupo_id: 33, promocion_id: 17, nombre: 'Nord', cantidad: 1, orden: 1, modo: null, valor: null },
      { grupo_id: 34, promocion_id: 17, nombre: 'Vaplucky', cantidad: 1, orden: 2, modo: null, valor: null },
      { grupo_id: 35, promocion_id: 18, nombre: 'Recargable', cantidad: 1, orden: 1, modo: null, valor: null },
      { grupo_id: 36, promocion_id: 18, nombre: 'Esencia', cantidad: 1, orden: 2, modo: 'porcentaje', valor: '50' },
    ];
    const products = [
      { promocion_id: 9, grupo_id: null, producto_id: 67, modo: 'fijo', valor: '290' },
      { promocion_id: 9, grupo_id: null, producto_id: 147, modo: null, valor: null },
      { promocion_id: 17, grupo_id: 33, producto_id: 284 },
      { promocion_id: 17, grupo_id: 34, producto_id: 441 },
      { promocion_id: 18, grupo_id: 35, producto_id: 250 },
      { promocion_id: 18, grupo_id: 36, producto_id: 400 },
    ];
    const built = buildPromotions(rows, groups, products);
    expect(built.map(p => [p.id, p.kind, p.mode])).toEqual([[19, 'combo', null], [18, 'combo', 'product'], [17, 'combo', 'amount'], [9, 'price', null]]);
    const navidad = built[3];
    expect(navidad.productIds).toEqual([67, 147]);
    expect(navidad.productDiscounts).toEqual({ 67: { mode: 'fixed', value: 290 } });
    expect(built[2].value).toBe(60);
    expect(built[2].groups.map(g => [g.order, g.productIds, g.discount])).toEqual([[1, [284], null], [2, [441], null]]);
    expect(built[1].groups[1].discount).toEqual({ mode: 'percent', value: 50 });
  });

  describe('reading', () => {
    let calls: { table: string; select: string; orders: [string, unknown][] }[];

    const setUp = (results: Record<string, Result>) => {
      calls = [];
      const client = {
        from: (table: string) => {
          const call = { table, select: '', orders: [] as [string, unknown][] };
          calls.push(call);
          const query = {
            select: (columns: string) => ((call.select = columns), query),
            order: (column: string, options: unknown) => (call.orders.push([column, options]), query),
            then: (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) =>
              Promise.resolve(results[table]).then(resolve, reject),
          };
          return query;
        },
      };
      TestBed.configureTestingModule({ providers: [{ provide: SupabaseService, useValue: { client } }] });
      return TestBed.inject(PromotionService);
    };

    const ok = { promocion: { data: PROMOTIONS, error: null }, promocion_grupo: { data: GROUPS, error: null }, promocion_producto: { data: PRODUCTS, error: null } };

    it('asks with an explicit order (newest promotion first) and without creado_por', async () => {
      const promotions = await firstValueFrom(setUp(ok).getPromotions());
      expect(promotions.map(p => p.id)).toEqual([12, 9, 3]);
      const promocion = calls.find(c => c.table === 'promocion')!;
      expect(promocion.orders).toEqual([['promocion_id', { ascending: false }]]);
      expect(promocion.select).not.toContain('creado_por');
      expect(calls.find(c => c.table === 'promocion_grupo')!.orders[0]).toEqual(['orden', { ascending: true }]);
    });

    it('reads again on every call (cart opened, order about to be sent)', async () => {
      const service = setUp(ok);
      await firstValueFrom(service.getPromotions());
      await firstValueFrom(service.getPromotions());
      expect(calls.filter(c => c.table === 'promocion').length).toBe(2);
    });

    for (const table of ['promocion', 'promocion_grupo', 'promocion_producto']) {
      it(`a failed reading of ${table} is an error, not "no promotions"`, async () => {
        const service = setUp({ ...ok, [table]: { data: null, error: new Error(`${table} offline`) } });
        await expectAsync(firstValueFrom(service.getPromotions())).toBeRejectedWithError(`${table} offline`);
      });
    }
  });
});
