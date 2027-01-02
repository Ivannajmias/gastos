import { describe, expect, it } from 'vitest';
import type { GastoRemoto } from '../contrato';
import type { Gasto } from '../db';
import { leerRapido } from './rapido';
import { fusionar } from './sincronizacion';

describe('leerRapido', () => {
  it.each([
    [250, 'feria', 25000, 'UYU', 'Feria'],
    [250.5, 'feria', 25050, 'UYU', 'Feria'],
    ['1.250,50', ' pan  casero ', 125050, 'UYU', 'Pan casero'],
    ['$ 300', 'taxi', 30000, 'UYU', 'Taxi'],
    ['300 pesos', 'taxi', 30000, 'UYU', 'Taxi'],
    ['20 dólares', 'libro', 2000, 'USD', 'Libro'],
    ['US$ 20', 'libro', 2000, 'USD', 'Libro'],
    ['20', 'libro en dólares', 2000, 'USD', 'Libro'],
    ['4000', 'compré dólares', 400000, 'UYU', 'Compré dólares'],
    ['90', undefined, 9000, 'UYU', ''],
  ])('lee %s en %s', (monto, detalle, centavos, moneda, nota) => expect(leerRapido(monto, detalle)).toEqual({ centavos, moneda, nota }));

  it.each(['', undefined, null, 0, -50, 'mucho', '10,999', {}])('no adivina el monto %s', (monto) => expect(leerRapido(monto, 'feria')).toBeNull());

  it('recorta un detalle larguísimo', () => expect(leerRapido(1, 'a'.repeat(5000))?.nota).toHaveLength(100));
});

describe('gastos del atajo al llegar a la app', () => {
  const remoto: GastoRemoto = { id: 'rapido:1', fecha: '2026-12-31', centavos: 25000, moneda: 'UYU', origen: 'efectivo', nota: 'Feria', actualizado: 5, borrado: false };

  it('uno nuevo entra con la categoría de las reglas', () => {
    const { poner } = fusionar([remoto], new Map(), [{ id: 'r', texto: 'feria', categoriaId: 'super' }]);
    expect(poner).toMatchObject([{ id: 'rapido:1', origen: 'efectivo', categoriaId: 'super', centavos: 25000 }]);
  });
  it('uno que ya estaba conserva lo editado a mano', () => {
    const local: Gasto = { ...remoto, origen: 'efectivo', centavos: 20000, categoriaId: 'otra' };
    expect(fusionar([remoto], new Map([[local.id, local]]), [])).toEqual({ poner: [], borrar: [] });
  });
});
