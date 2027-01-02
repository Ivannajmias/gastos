// Aparte de formato.ts, que usa Intl al cargar: también lo usa el Apps Script.

/** Tope de un gasto cargado a mano, en centavos: más que esto es un dedazo y descuadra toda la pantalla. */
export const MONTO_MAXIMO = 100_000_000_00;

const MILES_CON_PUNTO = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/;
const SIN_MILES = /^\d+([.,]\d{1,2})?$/;

/**
 * Monto tipeado a mano, a centavos. Acepta "1250", "1250,5", "1250.50" y "1.250,50".
 * Devuelve null si es ambiguo ("10,999" puede ser once pesos o diez mil), cero o mayor al tope: mejor preguntar que adivinar.
 */
export function leerMonto(texto: string): number | null {
  const limpio = texto.trim();
  if (!MILES_CON_PUNTO.test(limpio) && !SIN_MILES.test(limpio)) return null;
  const [entero, decimales = ''] = MILES_CON_PUNTO.test(limpio) ? limpio.replace(/\./g, '').split(',') : limpio.split(/[.,]/);
  const centavos = Number(entero) * 100 + Number(decimales.padEnd(2, '0'));
  return centavos > 0 && centavos <= MONTO_MAXIMO ? centavos : null;
}
