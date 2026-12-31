import type { Categoria, Gasto } from '../db';

/** Clave del grupo de gastos cargados directo en la categoría, sin subcategoría. */
export const GRUPO_SIN_SUBCATEGORIA = '';

export interface Grupo {
  /** Id de la subcategoría; GRUPO_SIN_SUBCATEGORIA para los gastos que están directo en la categoría. */
  clave: string;
  centavos: number;
  /** Sus gastos, de mayor a menor. */
  gastos: Gasto[];
}

/**
 * Parte los gastos de una categoría (raiz vacía = sin categoría) en un grupo por subcategoría,
 * más uno para los que están directo en ella. Grupos y gastos salen de mayor a menor.
 */
export function desglosar(gastos: Gasto[], categorias: Categoria[], raiz: string): Grupo[] {
  const porId = new Map(categorias.map((c) => [c.id, c]));
  const grupos = new Map<string, Grupo>();
  for (const gasto of gastos) {
    const categoria = porId.get(gasto.categoriaId ?? '');
    if ((categoria ? (categoria.padreId ?? categoria.id) : '') !== raiz) continue;
    const clave = categoria?.padreId ? categoria.id : GRUPO_SIN_SUBCATEGORIA;
    const grupo = grupos.get(clave) ?? { clave, centavos: 0, gastos: [] };
    grupo.centavos += gasto.centavos;
    grupo.gastos.push(gasto);
    grupos.set(clave, grupo);
  }
  const deMayorAMenor = (a: { centavos: number }, b: { centavos: number }) => b.centavos - a.centavos;
  return [...grupos.values()].sort(deMayorAMenor).map((g) => ({ ...g, gastos: g.gastos.sort(deMayorAMenor) }));
}
