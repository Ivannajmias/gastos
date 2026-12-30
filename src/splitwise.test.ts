import { describe, expect, it } from 'vitest';
import type { Gasto } from './db';
import { posiblesDuplicados } from './dominio/duplicados';
import { convertir, type GastoSplitwise } from './splitwise';

const YO = 7;
const cena = (parcial: Partial<GastoSplitwise>): GastoSplitwise => ({
  id: 100,
  description: 'Cena',
  currency_code: 'UYU',
  date: '2026-12-13T01:30:00Z',
  payment: false,
  deleted_at: null,
  users: [
    { user_id: YO, paid_share: '1000.0', owed_share: '400.0' },
    { user_id: 8, paid_share: '0.0', owed_share: '600.0' },
  ],
  ...parcial,
});

describe('Splitwise', () => {
  it('cuenta solo mi parte y guarda lo que puse', () => {
    expect(convertir(cena({}), YO)).toEqual({
      tipo: 'gasto',
      // 01:30 UTC del 13 es 22:30 del 12 en Uruguay
      gasto: { id: 'sw:100', fecha: '2026-12-12', centavos: 40000, moneda: 'UYU', origen: 'splitwise', nota: 'Cena', borrado: false, pagado: 100000 },
    });
  });
  it('si pagó otro, mi parte cuenta igual y no puse nada', () => {
    expect(convertir(cena({}), 8)).toMatchObject({ tipo: 'gasto', gasto: { centavos: 60000, pagado: 0 } });
  });
  it('ignora los pagos entre amigos', () => expect(convertir(cena({ payment: true }), YO)).toEqual({ tipo: 'ignorar' }));
  it('si no participo (o me sacaron al editarlo), se saca', () => expect(convertir(cena({}), 99)).toEqual({ tipo: 'borrar', id: 'sw:100' }));
  it('un gasto borrado se saca', () => expect(convertir(cena({ deleted_at: '2026-12-14T00:00:00Z' }), YO)).toEqual({ tipo: 'borrar', id: 'sw:100' }));
  it('si al editarlo mi parte quedó en cero, se saca', () => {
    const editado = cena({ users: [{ user_id: YO, paid_share: '1000.0', owed_share: '0.0' }] });
    expect(convertir(editado, YO)).toEqual({ tipo: 'borrar', id: 'sw:100' });
  });
  it('moneda desconocida va a revisar', () => {
    expect(convertir(cena({ currency_code: 'ARS' }), YO)).toMatchObject({ tipo: 'revisar', revisar: { banco: 'splitwise', asunto: 'Cena', motivo: 'Moneda desconocida: ARS' } });
  });
});

describe('posibles duplicados', () => {
  const gasto = (parcial: Partial<Gasto>): Gasto => ({ id: 'x', fecha: '2026-12-12', centavos: 100000, moneda: 'UYU', origen: 'banco', categoriaId: null, nota: '', actualizado: 0, ...parcial });
  const SW = gasto({ id: 'sw:100', origen: 'splitwise', centavos: 40000, pagado: 100000 });
  const ids = (gastos: Gasto[]) => posiblesDuplicados(gastos).map((p) => [p.banco.id, p.splitwise.id]);

  it('el banco cobró lo que puse en Splitwise, con pocos días de diferencia', () => {
    expect(ids([SW, gasto({ id: 'b1', fecha: '2026-12-10' })])).toEqual([['b1', 'sw:100']]);
  });
  it('elige el más cercano en fecha y usa cada gasto del banco una sola vez', () => {
    const otro = { ...SW, id: 'sw:200' };
    expect(ids([SW, otro, gasto({ id: 'lejos', fecha: '2026-12-15' }), gasto({ id: 'cerca', fecha: '2026-12-12' })])).toEqual([['cerca', 'sw:100'], ['lejos', 'sw:200']]);
  });
  it.each([
    ['otro monto', gasto({ id: 'b', centavos: 40000 })],
    ['otra moneda', gasto({ id: 'b', moneda: 'USD' })],
    ['muy lejos en fecha', gasto({ id: 'b', fecha: '2026-12-20' })],
    ['ya dije que no', gasto({ id: 'b', sinDuplicado: true })],
    ['no es del banco', gasto({ id: 'b', origen: 'efectivo' })],
  ])('no propone: %s', (_, banco) => expect(ids([SW, banco])).toEqual([]));
  it('no vuelve a proponer lo ya unido', () => {
    expect(ids([SW, gasto({ id: 'b1', duplicadoDe: 'sw:100' }), gasto({ id: 'b2' })])).toEqual([]);
  });
  it('si no puse plata, no hay nada que buscar en el banco', () => {
    expect(ids([{ ...SW, pagado: 0 }, gasto({ id: 'b1', centavos: 40000 })])).toEqual([]);
  });
});
