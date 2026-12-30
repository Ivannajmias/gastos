import type { Categoria, Gasto, Moneda } from '../db';
import type { Medio } from '../parsers/tipos';
import { fuenteDe, type Fuente } from './origen';
import { FILTRO_SIN_CATEGORIA, normalizar } from './categorias';

export interface Fila {
  /** Id de categoría (vacío = sin categoría) u origen. */
  clave: string;
  centavos: number;
  hijos?: Fila[];
}

export interface ResumenMoneda {
  total: number;
  porCategoria: Fila[];
  porOrigen: Fila[];
}

export interface Filtros {
  texto: string;
  moneda: Moneda | '';
  origen: Fuente | '';
  medio: Medio | '';
  categoriaId: string;
}

export const FILTROS_VACIOS: Filtros = { texto: '', moneda: '', origen: '', medio: '', categoriaId: '' };

function sumar(filas: Fila[], clave: string, centavos: number): Fila {
  let fila = filas.find((f) => f.clave === clave);
  if (!fila) filas.push((fila = { clave, centavos: 0 }));
  fila.centavos += centavos;
  return fila;
}

const deMayorAMenor = (filas: Fila[]) => filas.sort((a, b) => b.centavos - a.centavos);

/** Totales por moneda, sin mezclarlas: por categoría (con sus subcategorías) y por origen. */
export function resumir(gastos: Gasto[], categorias: Categoria[]): Partial<Record<Moneda, ResumenMoneda>> {
  const porId = new Map(categorias.map((c) => [c.id, c]));
  const resumen: Partial<Record<Moneda, ResumenMoneda>> = {};
  for (const gasto of gastos) {
    const r = (resumen[gasto.moneda] ??= { total: 0, porCategoria: [], porOrigen: [] });
    const categoria = porId.get(gasto.categoriaId ?? '');
    const fila = sumar(r.porCategoria, categoria ? (categoria.padreId ?? categoria.id) : '', gasto.centavos);
    if (categoria?.padreId) sumar((fila.hijos ??= []), categoria.id, gasto.centavos);
    sumar(r.porOrigen, gasto.origen, gasto.centavos);
    r.total += gasto.centavos;
  }
  for (const r of Object.values(resumen)) {
    deMayorAMenor(r.porCategoria).forEach((f) => f.hijos && deMayorAMenor(f.hijos));
    deMayorAMenor(r.porOrigen);
  }
  return resumen;
}

/** Aplica los filtros de la lista. Filtrar por una categoría incluye sus subcategorías. */
export function filtrar(gastos: Gasto[], filtros: Filtros, categorias: Categoria[]): Gasto[] {
  const texto = normalizar(filtros.texto);
  const enCategoria = new Set(categorias.filter((c) => c.id === filtros.categoriaId || c.padreId === filtros.categoriaId).map((c) => c.id));
  const existentes = new Set(categorias.map((c) => c.id));
  const coincideCategoria = (g: Gasto) =>
    filtros.categoriaId === FILTRO_SIN_CATEGORIA ? !existentes.has(g.categoriaId ?? '') : enCategoria.has(g.categoriaId ?? '');
  return gastos
    .filter(
      (g) =>
        (!filtros.moneda || g.moneda === filtros.moneda) &&
        (!filtros.origen || fuenteDe(g) === filtros.origen) &&
        (!filtros.medio || g.medio === filtros.medio) &&
        (!filtros.categoriaId || coincideCategoria(g)) &&
        (!texto || normalizar(g.nota).includes(texto)),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.actualizado - a.actualizado);
}
