import { useEffect, useState } from 'react';
import { porPreguntar, recordar } from './dominio/preguntados';

/** Dónde se guardan, en este celular, los gastos sin categoría por los que ya se preguntó. */
export const CLAVE_GASTOS_PREGUNTADOS = 'gastos-preguntados';
/** Dónde se guardan las parejas de gastos que parecen repetidos por las que ya se preguntó. */
export const CLAVE_PAREJAS_PREGUNTADAS = 'parejas-preguntadas';

/** Lee la lista guardada; si no hay o está rota, arranca vacía. */
function leer(donde: string): string[] {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(donde) ?? '[]');
    return Array.isArray(guardado) ? guardado.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * Recuerda en el celular por qué pendientes ya se preguntó, para preguntar una sola vez por cada uno.
 * Devuelve los que nunca se preguntaron y cómo marcar otros como preguntados.
 * `pendientes` llega sin definir mientras se cargan: hasta entonces no se olvida nada.
 */
export function usePreguntados<T>(donde: string, pendientes: T[] | undefined, clave: (cosa: T) => string) {
  const [preguntados, setPreguntados] = useState(() => leer(donde));
  const marcar = (cosas: T[]) => pendientes && setPreguntados((antes) => recordar(antes, cosas.map(clave), pendientes.map(clave)));

  // Lo que ya tiene respuesta o ya no existe se saca de la lista
  useEffect(() => {
    marcar([]);
  }, [pendientes]);
  useEffect(() => localStorage.setItem(donde, JSON.stringify(preguntados)), [donde, preguntados]);

  return { nuevos: porPreguntar(pendientes ?? [], preguntados, clave), marcar };
}
