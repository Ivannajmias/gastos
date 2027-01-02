// Gastos dictados o escritos en Atajos de iPhone. Lo usa el Apps Script: no importa nada que dependa del navegador.
import type { Moneda } from '../parsers/tipos';
import { leerMonto } from './monto';

/** Tope del detalle: más que esto no es el nombre de un gasto. */
const LARGO_MAXIMO_NOTA = 100;
/** "20 dólares", "US$ 20", "20 USD". */
const DOLARES = /us\$|u\$s|usd|d[oó]lar(?:es)?/gi;
const PESOS = /\$|uyu|pesos?/gi;
/** Al final del detalle y con "en": "compré dólares" es un gasto en pesos. */
const NOTA_EN_DOLARES = /\s+en d[oó]lares\.?$/i;

export interface GastoRapido {
  centavos: number;
  moneda: Moneda;
  nota: string;
}

/** Entiende un gasto cargado desde afuera de la app. Devuelve null si el monto no se entiende: mejor avisar que anotar mal. */
export function leerRapido(monto: unknown, detalle: unknown): GastoRapido | null {
  const texto = String(monto ?? '');
  const dicho = String(detalle ?? '').replace(/\s+/g, ' ').trim();
  const sinMoneda = texto.replace(DOLARES, '');
  const centavos = leerMonto(sinMoneda.replace(PESOS, ''));
  if (centavos === null) return null;
  const nota = dicho.replace(NOTA_EN_DOLARES, '').slice(0, LARGO_MAXIMO_NOTA);
  const enDolares = sinMoneda !== texto || NOTA_EN_DOLARES.test(dicho);
  return { centavos, moneda: enDolares ? 'USD' : 'UYU', nota: nota.charAt(0).toUpperCase() + nota.slice(1) };
}
