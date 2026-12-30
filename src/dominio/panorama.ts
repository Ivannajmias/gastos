import type { Categoria, Gasto, Moneda } from '../db';
import { mesDe } from './formato';
import { resumir, type Fila } from './resumen';

/** Con menos días que esto, proyectar el cierre del mes es puro ruido. */
const DIAS_MINIMOS_PROYECCION = 5;

export interface FilaPanorama extends Fila {
  /** Lo gastado en la misma categoría en el período comparable del mes anterior. */
  anterior: number;
}

export interface Panorama {
  total: number;
  /** Total comparable del mes anterior. 0 = no hay datos. */
  anterior: number;
  /** Día hasta el que se compara cuando el mes está en curso; null = mes completo. */
  corte: number | null;
  categorias: FilaPanorama[];
  /** Centavos gastados cada día del mes; el índice 0 es el día 1. */
  dias: number[];
  /** Lo mismo para el mes anterior, completo. */
  diasAnteriores: number[];
  cantidad: number;
}

const dia = (gasto: Gasto) => Number(gasto.fecha.slice(8));

/**
 * Todo lo que muestra el inicio, para una moneda. Si el mes está en curso, compara
 * contra el mes anterior hasta el mismo día, para no comparar medio mes con uno entero.
 */
export function panorama(actuales: Gasto[], previos: Gasto[], categorias: Categoria[], moneda: Moneda, mes: string, hoy: string): Panorama {
  const corte = mes === mesDe(hoy) ? Number(hoy.slice(8)) : null;
  const delMes = actuales.filter((g) => g.moneda === moneda);
  const comparables = previos.filter((g) => g.moneda === moneda && (corte === null || dia(g) <= corte));
  const ahora = resumir(delMes, categorias)[moneda];
  const antes = resumir(comparables, categorias)[moneda];

  const [anio, numeroMes] = mes.split('-').map(Number);
  const porDia = (gastos: Gasto[], mesesAtras: number) => {
    const dias: number[] = new Array(new Date(Date.UTC(anio, numeroMes - mesesAtras, 0)).getUTCDate()).fill(0);
    for (const g of gastos) dias[dia(g) - 1] += g.centavos;
    return dias;
  };

  return {
    total: ahora?.total ?? 0,
    anterior: antes?.total ?? 0,
    corte,
    categorias: (ahora?.porCategoria ?? []).map((fila) => ({
      ...fila,
      anterior: antes?.porCategoria.find((a) => a.clave === fila.clave)?.centavos ?? 0,
    })),
    dias: porDia(delMes, 0),
    diasAnteriores: porDia(previos.filter((g) => g.moneda === moneda), 1),
    cantidad: delMes.length,
  };
}

/** Cambio porcentual redondeado; null si no hay contra qué comparar. */
export function variacion(ahora: number, antes: number): number | null {
  return antes ? Math.round(((ahora - antes) / antes) * 100) : null;
}

/** La categoría que más subió y la que más bajó contra el mes anterior, en plata. */
export function mayoresCambios(filas: FilaPanorama[]): { suba: FilaPanorama | null; baja: FilaPanorama | null } {
  const porCambio = [...filas].sort((a, b) => b.centavos - b.anterior - (a.centavos - a.anterior));
  const suba = porCambio[0];
  const baja = porCambio.at(-1);
  return {
    suba: suba && suba.centavos > suba.anterior ? suba : null,
    baja: baja && baja.centavos < baja.anterior ? baja : null,
  };
}

/** Promedio por día: sobre los días transcurridos si el mes está en curso. */
export function promedioDiario(p: Panorama): number {
  return Math.round(p.total / (p.corte ?? p.dias.length));
}

/** Estimación del cierre del mes al ritmo actual; null si el mes terminó o recién empieza. */
export function proyeccion(p: Panorama): number | null {
  if (!p.corte || p.corte < DIAS_MINIMOS_PROYECCION || p.corte === p.dias.length) return null;
  return promedioDiario(p) * p.dias.length;
}

const MESES_DEL_ANIO = 12;

export interface PanoramaAnual {
  total: number;
  /** Total comparable del año anterior. 0 = no hay datos. */
  anterior: number;
  /** Si el año está en curso, se compara contra el anterior hasta la misma fecha. */
  enCurso: boolean;
  categorias: FilaPanorama[];
  /** Centavos gastados cada mes; el índice 0 es enero. */
  meses: number[];
  /** Meses sobre los que se promedia: los transcurridos si el año está en curso. */
  mesesContados: number;
  promedioMensual: number;
  cantidad: number;
  /** El gasto individual más grande del año. */
  mayor: Gasto | null;
}

/** Todo lo que muestra el resumen del año, para una moneda. */
export function panoramaAnual(actuales: Gasto[], previos: Gasto[], categorias: Categoria[], moneda: Moneda, anio: string, hoy: string): PanoramaAnual {
  const enCurso = hoy.startsWith(anio);
  const delAnio = actuales.filter((g) => g.moneda === moneda);
  // "MM-DD" se compara bien como texto
  const comparables = previos.filter((g) => g.moneda === moneda && (!enCurso || g.fecha.slice(5) <= hoy.slice(5)));
  const ahora = resumir(delAnio, categorias)[moneda];
  const antes = resumir(comparables, categorias)[moneda];

  const meses: number[] = new Array(MESES_DEL_ANIO).fill(0);
  for (const g of delAnio) meses[Number(g.fecha.slice(5, 7)) - 1] += g.centavos;
  const total = ahora?.total ?? 0;
  const mesesContados = enCurso ? Number(hoy.slice(5, 7)) : MESES_DEL_ANIO;

  return {
    total,
    anterior: antes?.total ?? 0,
    enCurso,
    categorias: (ahora?.porCategoria ?? []).map((fila) => ({
      ...fila,
      anterior: antes?.porCategoria.find((a) => a.clave === fila.clave)?.centavos ?? 0,
    })),
    meses,
    mesesContados,
    promedioMensual: Math.round(total / mesesContados),
    cantidad: delAnio.length,
    mayor: delAnio.reduce<Gasto | null>((mayor, g) => (!mayor || g.centavos > mayor.centavos ? g : mayor), null),
  };
}
