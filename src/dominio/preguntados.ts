import type { Pareja } from './duplicados';

/** Con qué nombre se recuerda que ya se preguntó por una pareja de gastos que parecen repetidos. */
export const clavePareja = ({ banco, splitwise }: Pareja) => `${banco.id}|${splitwise.id}`;

/** Lo pendiente por lo que todavía no se preguntó nunca. Cada cosa se pregunta una sola vez. */
export function porPreguntar<T>(pendientes: T[], preguntados: string[], clave: (cosa: T) => string): T[] {
  const ya = new Set(preguntados);
  return pendientes.filter((cosa) => !ya.has(clave(cosa)));
}

/** Suma claves a las ya preguntadas y olvida las que dejaron de estar pendientes, para que la lista no crezca sin fin. */
export function recordar(preguntados: string[], nuevas: string[], pendientes: string[]): string[] {
  const vigentes = new Set(pendientes);
  return [...new Set([...preguntados, ...nuevas])].filter((clave) => vigentes.has(clave));
}
