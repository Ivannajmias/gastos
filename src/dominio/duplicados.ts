import type { Gasto } from '../db';

/** Entre el pago con tarjeta y la carga en Splitwise suelen pasar pocos días. */
const DIAS_DE_MARGEN = 3;
const MS_POR_DIA = 86_400_000;

export interface Pareja {
  banco: Gasto;
  splitwise: Gasto;
}

const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / MS_POR_DIA;

/**
 * Gastos del banco que parecen ser el mismo que uno de Splitwise: misma moneda, el banco
 * cobró justo lo que la persona puso en Splitwise, y con pocos días de diferencia.
 * No une nada: solo propone, para preguntar.
 */
export function posiblesDuplicados(gastos: Gasto[]): Pareja[] {
  const yaUnidos = new Set(gastos.map((g) => g.duplicadoDe));
  const libres = gastos.filter((g) => g.origen === 'banco' && !g.duplicadoDe && !g.sinDuplicado);
  const parejas: Pareja[] = [];
  for (const splitwise of gastos) {
    if (splitwise.origen !== 'splitwise' || !splitwise.pagado || yaUnidos.has(splitwise.id)) continue;
    const candidatos = libres
      .filter((b) => b.moneda === splitwise.moneda && (b.centavosTotal ?? b.centavos) === splitwise.pagado && dias(b.fecha, splitwise.fecha) <= DIAS_DE_MARGEN)
      .sort((a, b) => dias(a.fecha, splitwise.fecha) - dias(b.fecha, splitwise.fecha));
    const banco = candidatos[0];
    if (!banco) continue;
    libres.splice(libres.indexOf(banco), 1);
    parejas.push({ banco, splitwise });
  }
  return parejas;
}
