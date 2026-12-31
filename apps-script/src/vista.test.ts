import { describe, expect, it } from 'vitest';
import { AVISO, HOJA_MOVIMIENTOS, HOJA_RESUMEN, armarVista, texto } from './vista';

const categorias = [
  { id: 'c-comida', nombre: 'Comida', padreId: null },
  { id: 'c-delivery', nombre: 'Delivery', padreId: 'c-comida' },
  { id: 'c-super', nombre: 'Supermercado', padreId: null },
];

const gasto = (cambios: Record<string, unknown>) => ({
  id: 'g',
  fecha: '2026-03-10',
  centavos: 10000,
  moneda: 'UYU',
  origen: 'efectivo',
  categoriaId: null,
  nota: '',
  actualizado: 1,
  ...cambios,
});

const copia = (gastos: unknown[]) => ({ version: 1, exportado: '', gastos, categorias, reglas: [] });
const hojas = (gastos: unknown[]) => {
  const [movimientos, resumen] = armarVista(copia(gastos)).hojas;
  return { movimientos, resumen, datos: movimientos.valores.slice(2) };
};
/** Día de Sheets (número de serie) como AAAA-MM-DD. */
const dia = (serie: unknown) => new Date((Number(serie) - 25569) * 86_400_000).toISOString().slice(0, 10);

describe('Movimientos', () => {
  it('lleva el aviso, el encabezado y los gastos del más nuevo al más viejo', () => {
    const { movimientos, datos } = hojas([
      gasto({ id: 'a', fecha: '2026-01-05', nota: 'viejo' }),
      gasto({ id: 'b', fecha: '2026-03-10', nota: 'nuevo' }),
      gasto({ id: 'c', fecha: '2026-03-10', nota: 'más nuevo', actualizado: 9 }),
    ]);
    expect(movimientos.nombre).toBe(HOJA_MOVIMIENTOS);
    expect(movimientos.valores[0][0]).toBe(AVISO);
    expect(movimientos.valores[1]).toEqual(['Fecha', 'Monto', 'Moneda', 'Categoría', 'Subcategoría', 'Nota', 'Origen', 'Método']);
    expect(datos.map((fila) => fila[5])).toEqual(['más nuevo', 'nuevo', 'viejo']);
    expect(datos.map((fila) => dia(fila[0]))).toEqual(['2026-03-10', '2026-03-10', '2026-01-05']);
    expect(movimientos).toMatchObject({ congeladas: 2, filtroDesde: 2 });
  });

  it('escribe el monto con decimales y resuelve categoría, subcategoría, origen y método', () => {
    const { datos } = hojas([
      gasto({ centavos: 123456, moneda: 'USD', categoriaId: 'c-delivery', origen: 'banco', banco: 'itau', medio: 'debito' }),
      gasto({ fecha: '2026-03-09', categoriaId: 'c-super', origen: 'splitwise' }),
      gasto({ fecha: '2026-03-08', categoriaId: 'borrada' }),
    ]);
    expect(datos[0].slice(1)).toEqual([1234.56, 'USD', 'Comida', 'Delivery', '', 'Itaú', 'Débito']);
    expect(datos[1].slice(3)).toEqual(['Supermercado', '', '', 'Splitwise', '']);
    expect(datos[2].slice(3)).toEqual(['Sin categoría', '', '', 'Cargado a mano', '']);
  });

  it('no lista los gemelos de Splitwise', () => {
    const { datos, resumen } = hojas([gasto({ nota: 'cuenta' }), gasto({ nota: 'gemelo', duplicadoDe: 'otro', centavos: 999900 })]);
    expect(datos.map((fila) => fila[5])).toEqual(['cuenta']);
    expect(resumen.valores[resumen.valores.length - 1][13]).toBe(100);
  });

  it('una nota que parece fórmula entra como texto', () => {
    const { datos, movimientos } = hojas(['=HYPERLINK("x")', '+1', '-1', '@a', "'a", 'normal'].map((nota, i) => gasto({ nota, actualizado: -i })));
    expect(datos.map((fila) => fila[5])).toEqual(["'=HYPERLINK(\"x\")", "'+1", "'-1", "'@a", "''a", 'normal']);
    expect(movimientos.formatos[5]).toBe('@');
    expect(texto('x'.repeat(5000))).toHaveLength(1000);
  });

  it('una categoría con nombre de fórmula tampoco se ejecuta', () => {
    const vista = armarVista({ gastos: [gasto({ categoriaId: 'x' })], categorias: [{ id: 'x', nombre: '=1+1', padreId: null }] });
    expect(vista.hojas[0].valores[2][3]).toBe("'=1+1");
    expect(vista.hojas[1].valores[4][0]).toBe("'=1+1");
  });

  it('muestra "Mi parte", el total y el texto original solo si la copia los trae', () => {
    const { movimientos, datos } = hojas([
      gasto({ nota: 'Fútbol', centavos: 28600, centavosTotal: 400000, notaOriginal: '=DLO*CANCHA' }),
      gasto({ fecha: '2026-03-01', nota: 'Pan' }),
    ]);
    expect(movimientos.valores[1]).toEqual(['Fecha', 'Mi parte', 'Moneda', 'Categoría', 'Subcategoría', 'Nota', 'Origen', 'Método', 'Total del gasto', 'Texto original']);
    expect(datos[0].slice(8)).toEqual([4000, "'=DLO*CANCHA"]);
    expect(datos[1].slice(8)).toEqual(['', '']);
    expect(datos[0][1]).toBe(286);
  });

  it('una copia con campos faltantes no rompe y la matriz queda rectangular', () => {
    for (const rota of [null, undefined, {}, { gastos: 'x', categorias: 7 }]) {
      const vista = armarVista(rota);
      expect(vista.hojas.map((h) => h.valores.length)).toEqual([2, 1]);
    }
    const vista = armarVista({ gastos: [null, {}, { fecha: '2026-13-99x' }, { fecha: '2026-02-03' }, { fecha: '2026-02-04', centavos: 'x', banco: 'toString', origen: 'banco', medio: 'constructor' }], categorias: [null] });
    expect(vista.omitidos).toBe(2);
    expect(vista.hojas[0].valores[0][0]).toContain('2 gastos sin fecha válida');
    expect(vista.hojas[0].valores.slice(2)).toEqual([
      [expect.any(Number), 0, '?', 'Sin categoría', '', '', 'Banco', ''],
      [expect.any(Number), 0, '?', 'Sin categoría', '', '', '', ''],
    ]);
    for (const hoja of vista.hojas) {
      expect(hoja.valores.every((fila) => fila.length === hoja.formatos.length)).toBe(true);
      expect(hoja.anchos).toHaveLength(hoja.formatos.length);
    }
  });
});

describe('Resumen', () => {
  const { resumen } = hojas([
    gasto({ fecha: '2026-01-10', centavos: 10000, categoriaId: 'c-comida' }),
    gasto({ fecha: '2026-01-20', centavos: 5050, categoriaId: 'c-delivery' }),
    gasto({ fecha: '2026-03-02', centavos: 20000, categoriaId: 'c-delivery' }),
    gasto({ fecha: '2026-03-03', centavos: 30000, categoriaId: 'c-super' }),
    gasto({ fecha: '2026-12-31', centavos: 700 }),
    gasto({ fecha: '2026-03-04', centavos: 9900, moneda: 'USD', categoriaId: 'c-super' }),
    gasto({ fecha: '2025-06-01', centavos: 100, categoriaId: 'c-super' }),
  ]);
  const filaDe = (titulo: string) => resumen.valores.findIndex((fila) => fila[0] === titulo);
  const vacios = (cantidad: number) => Array(cantidad).fill('');

  it('arma un bloque por año y moneda, lo más reciente arriba y los pesos antes que los dólares', () => {
    expect(resumen.nombre).toBe(HOJA_RESUMEN);
    expect(resumen.valores[0][0]).toBe(AVISO);
    const titulos = resumen.valores.map((fila) => fila[0]).filter((celda) => /^\d{4} · /.test(String(celda)));
    expect(titulos).toEqual(['2026 · Pesos (UYU)', '2026 · Dólares (USD)', '2025 · Pesos (UYU)']);
  });

  it('suma por categoría y mes, con las subcategorías debajo y "Sin categoría" al final', () => {
    const inicio = filaDe('2026 · Pesos (UYU)');
    expect(resumen.valores.slice(inicio + 1, inicio + 7)).toEqual([
      ['Categoría', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic', 'Total'],
      ['Comida', 150.5, '', 200, ...vacios(9), 350.5],
      ['   › Delivery', 50.5, '', 200, ...vacios(9), 250.5],
      ['Supermercado', '', '', 300, ...vacios(9), 300],
      ['Sin categoría', ...vacios(11), 7, 7],
      ['Total', 150.5, '', 500, ...vacios(8), 7, 657.5],
    ]);
  });

  it('nunca mezcla monedas: los dólares tienen su propio total', () => {
    const inicio = filaDe('2026 · Dólares (USD)');
    expect(resumen.valores[inicio + 2]).toEqual(['Supermercado', '', '', 99, ...vacios(9), 99]);
    expect(resumen.valores[inicio + 3]).toEqual(['Total', '', '', 99, ...vacios(9), 99]);
  });

  it('marca en negrita el aviso, los títulos, los encabezados y los totales', () => {
    const enNegrita = resumen.negritas.map((fila) => resumen.valores[fila - 1][0]);
    expect(enNegrita).toEqual([AVISO, '2026 · Pesos (UYU)', 'Categoría', 'Total', '2026 · Dólares (USD)', 'Categoría', 'Total', '2025 · Pesos (UYU)', 'Categoría', 'Total']);
  });
});
