import { PREFIJO_CODIGO, type DatosCodigo, type GastoRemoto } from '../contrato';
import type { Gasto, Regla } from '../db';
import { categoriaPorRegla } from './categorias';

const ORIGEN_PERMITIDO = 'https://script.google.com/';
const LARGO_MINIMO_TOKEN = 32;
const CODIGO_INVALIDO = 'Ese código no es válido. Copialo de nuevo desde la planilla: Gastos > Ver código de vinculación.';

export interface Vinculo {
  url: string;
  token: string;
}

/** Decodifica el código que muestra la planilla. Solo acepta URLs de Apps Script, para no mandar el token a otro lado. */
export function leerCodigo(codigo: string): Vinculo {
  try {
    const limpio = codigo.replace(/\s+/g, '');
    if (!limpio.startsWith(PREFIJO_CODIGO)) throw new Error();
    const datos: DatosCodigo = JSON.parse(atob(limpio.slice(PREFIJO_CODIGO.length)));
    if (!datos.u.startsWith(ORIGEN_PERMITIDO) || datos.t.length < LARGO_MINIMO_TOKEN) throw new Error();
    return { url: datos.u, token: datos.t };
  } catch {
    throw new Error(CODIGO_INVALIDO);
  }
}

/**
 * Qué hacer en la base local con lo que llegó de la planilla. Un gasto nuevo se categoriza
 * con las reglas; uno que ya estaba conserva la categoría que le haya puesto la persona.
 */
export function fusionar(remotos: GastoRemoto[], locales: Map<string, Gasto>, reglas: Regla[]): { poner: Gasto[]; borrar: string[] } {
  const poner: Gasto[] = [];
  const borrar: string[] = [];
  for (const { borrado, ...remoto } of remotos) {
    const local = locales.get(remoto.id);
    if (borrado) {
      if (local) borrar.push(remoto.id);
    } else {
      // lo local primero: conserva lo que decidió la persona (categoría, si estaba repetido)
      poner.push({ ...local, ...remoto, categoriaId: local ? local.categoriaId : categoriaPorRegla(remoto.nota, reglas) });
    }
  }
  return { poner, borrar };
}
