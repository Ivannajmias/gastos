import type { Moneda } from '../db';

const LOCAL = 'es-UY';
// Espacio que no corta: el símbolo nunca queda solo al final de un renglón
const NBSP = '\u00a0';
/** Cómo se escribe cada moneda delante de un monto. */
export const SIMBOLO: Record<Moneda, string> = { UYU: '$', USD: 'US$' };
/** Cómo se nombra cada moneda: la gente dice "pesos" y "dólares", no UYU y USD. */
export const NOMBRE_MONEDA: Record<Moneda, string> = { UYU: 'pesos', USD: 'dólares' };

/** Primera letra en mayúscula, para textos que arrancan una etiqueta o una opción. */
export const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

const numero = new Intl.NumberFormat(LOCAL, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
const entero = new Intl.NumberFormat(LOCAL, { maximumFractionDigits: 0, useGrouping: 'always' });
const mesLargo = new Intl.DateTimeFormat(LOCAL, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const mesSolo = new Intl.DateTimeFormat(LOCAL, { month: 'long', timeZone: 'UTC' });
const diaLargo = new Intl.DateTimeFormat(LOCAL, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

const dos = (n: number) => String(n).padStart(2, '0');

export const formatearMonto = (centavos: number, moneda: Moneda) => `${SIMBOLO[moneda]}${NBSP}${numero.format(centavos / 100)}`;

/** Sin centavos, para leer de un vistazo en el inicio: "$ 49.890". */
export const formatearRedondo = (centavos: number, moneda: Moneda) => `${SIMBOLO[moneda]}${NBSP}${entero.format(centavos / 100)}`;

/** Monto para volver a editar en el formulario: "600,00". */
export const montoEditable = (centavos: number) => (centavos / 100).toFixed(2).replace('.', ',');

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

/** Fecha local de hoy, AAAA-MM-DD. */
export function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export const mesDe = (fecha: string) => fecha.slice(0, 7);

/** Suma o resta meses a un "AAAA-MM". */
export function moverMes(mes: string, delta: number): string {
  const [anio, numeroMes] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(anio, numeroMes - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}`;
}

export const nombreMes = (mes: string) => mesLargo.format(new Date(`${mes}-01T00:00:00Z`)).toLowerCase();
export const nombreDia = (fecha: string) => diaLargo.format(new Date(`${fecha}T00:00:00Z`)).toLowerCase();

/** "noviembre", sin el año. */
export const nombreMesCorto = (mes: string) => mesSolo.format(new Date(`${mes}-01T00:00:00Z`)).toLowerCase();
