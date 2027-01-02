import { PREFIJO_CODIGO, type DatosCodigo, type GastoRemoto } from '../contrato';
import type { Gasto, Regla } from '../db';
import { aplicarReglas, categoriaPorRegla, nombreYMonto } from './reglas';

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
 * Nombre y monto con que se guarda un gasto del banco que llega. Uno nuevo pasa por las reglas (nombre limpio y parte propia).
 * Uno que ya estaba conserva los suyos mientras el banco mande el mismo texto y el mismo total; el nombre que la persona
 * cambió a mano se conserva siempre.
 */
function nombreYParte(remoto: Pick<GastoRemoto, 'nota' | 'centavos'>, local: Gasto | undefined, reglas: Regla[]) {
  const automatico = aplicarReglas(remoto.nota, remoto.centavos, reglas);
  if (!local) return nombreYMonto(remoto.nota, remoto.centavos, automatico.nota, automatico.centavos);
  const mismoTexto = remoto.nota === (local.notaOriginal ?? local.nota);
  const mismoTotal = remoto.centavos === (local.centavosTotal ?? local.centavos);
  return nombreYMonto(remoto.nota, remoto.centavos, mismoTexto || local.editado ? local.nota : automatico.nota, mismoTotal ? local.centavos : automatico.centavos);
}

/**
 * Qué hacer en la base local con lo que llegó de la planilla. Un gasto nuevo se categoriza con las reglas y,
 * si es del banco, también toma de ellas el nombre limpio y la parte propia (Splitwise ya trae la parte y un nombre
 * escrito por alguien). Uno que ya estaba conserva lo que le haya puesto la persona.
 */
export function fusionar(remotos: GastoRemoto[], locales: Map<string, Gasto>, reglas: Regla[]): { poner: Gasto[]; borrar: string[] } {
  const poner: Gasto[] = [];
  const borrar: string[] = [];
  for (const { borrado, ...remoto } of remotos) {
    const local = locales.get(remoto.id);
    if (borrado) {
      if (local) borrar.push(remoto.id);
    } else if (!(local && remoto.origen === 'efectivo')) {
      // Uno cargado desde Atajos no cambia más en la planilla: si ya está, vale lo que la persona le haya editado
      poner.push({
        // lo local primero: conserva lo que decidió la persona (categoría, si estaba repetido)
        ...local,
        ...remoto,
        ...(remoto.origen === 'banco' && nombreYParte(remoto, local, reglas)),
        categoriaId: local ? local.categoriaId : categoriaPorRegla(remoto.nota, reglas),
      });
    }
  }
  return { poner, borrar };
}
