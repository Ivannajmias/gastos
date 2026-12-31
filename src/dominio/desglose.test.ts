import { describe, expect, it } from 'vitest';
import type { Categoria, Gasto } from '../db';
import { GRUPO_SIN_SUBCATEGORIA, desglosar } from './desglose';

const categorias: Categoria[] = [
  { id: 'comida', nombre: 'Comida', padreId: null },
  { id: 'delivery', nombre: 'Delivery', padreId: 'comida' },
  { id: 'restaurantes', nombre: 'Restaurantes', padreId: 'comida' },
  { id: 'super', nombre: 'Supermercado', padreId: null },
];

let serie = 0;
const gasto = (categoriaId: string | null, centavos: number): Gasto => ({
  id: `g${++serie}`,
  fecha: '2026-12-03',
  centavos,
  moneda: 'UYU',
  origen: 'efectivo',
  categoriaId,
  nota: '',
  actualizado: 0,
});

describe('desglosar', () => {
  it('agrupa por subcategoría y ordena grupos y gastos de mayor a menor', () => {
    const gastos = [gasto('delivery', 100), gasto('restaurantes', 500), gasto('delivery', 300), gasto('super', 900)];
    const grupos = desglosar(gastos, categorias, 'comida');
    expect(grupos.map((g) => [g.clave, g.centavos])).toEqual([
      ['restaurantes', 500],
      ['delivery', 400],
    ]);
    expect(grupos[1].gastos.map((g) => g.centavos)).toEqual([300, 100]);
  });

  it('junta en un grupo aparte los gastos cargados directo en la categoría', () => {
    const grupos = desglosar([gasto('comida', 700), gasto('delivery', 200), gasto('comida', 50)], categorias, 'comida');
    expect(grupos.map((g) => [g.clave, g.centavos, g.gastos.length])).toEqual([
      [GRUPO_SIN_SUBCATEGORIA, 750, 2],
      ['delivery', 200, 1],
    ]);
  });

  it('da un solo grupo si la categoría no tiene subcategorías con gastos', () => {
    expect(desglosar([gasto('super', 10), gasto('super', 20)], categorias, 'super')).toHaveLength(1);
    expect(desglosar([gasto('delivery', 10)], categorias, 'comida').map((g) => g.clave)).toEqual(['delivery']);
  });

  it('sin categoría: un solo grupo con los gastos sin categoría o con una que ya no existe', () => {
    const grupos = desglosar([gasto(null, 10), gasto('borrada', 30), gasto('super', 5)], categorias, '');
    expect(grupos).toHaveLength(1);
    expect(grupos[0].gastos.map((g) => g.centavos)).toEqual([30, 10]);
  });

  it('no devuelve grupos si la categoría no tiene gastos', () => {
    expect(desglosar([gasto('super', 10)], categorias, 'comida')).toEqual([]);
  });
});
