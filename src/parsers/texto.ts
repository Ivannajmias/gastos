import type { Moneda } from './tipos';

/** Monto con separadores opcionales, sin puntuación final. Para armar otras regex. */
export const MONTO = String.raw`\d(?:[\d.,]*\d)?`;

export const MOTIVO_FORMATO = 'Formato de aviso no reconocido';

const HORAS_UY = -3;
const DESFASE_UY = '-03:00';

const MONEDAS: [RegExp, Moneda][] = [
  [/^(uyu|urgp|pesos|\$u?)$/i, 'UYU'],
  [/^(usd|us\.d|us\$|u\$s|d[oó]lares)$/i, 'USD'],
];

/** Espacios de ancho cero y guiones opcionales: no se ven, pero cortan un número o una palabra por la mitad. */
const INVISIBLES = /[\u200B-\u200D\u2060\u00AD\uFEFF]/g;

/** Colapsa espacios (también los que no cortan) y saltos de línea: el texto plano de un mail HTML es impredecible. */
export function aplanar(texto: string): string {
  return texto.replace(INVISIBLES, '').replace(/\s+/g, ' ').trim();
}

/** "1.234,56", "600.00" o "25.0" a centavos. El último separador seguido de 1 o 2 dígitos es el decimal. */
export function aCentavos(texto: string): number | null {
  const partes = /^(\d[\d.,]*?)(?:[.,](\d{1,2}))?$/.exec(texto);
  if (!partes) return null;
  const entero = Number(partes[1].replace(/[.,]/g, ''));
  return entero * 100 + Number((partes[2] ?? '').padEnd(2, '0'));
}

/** Devuelve null si la moneda no es una conocida: el mail va a "para revisar". */
export function aMoneda(texto: string): Moneda | null {
  return MONEDAS.find(([patron]) => patron.test(texto))?.[1] ?? null;
}

/** Fecha ISO en hora de Uruguay, para que el gasto caiga en el día y mes correctos. */
export function isoUruguay(fecha: Date): string {
  const local = new Date(fecha.getTime() + HORAS_UY * 3_600_000);
  return local.toISOString().slice(0, 19) + DESFASE_UY;
}

export const motivoMoneda = (texto: string) => `Moneda desconocida: ${texto}`;
export const motivoMonto = (texto: string) => `Monto ilegible: ${texto}`;
