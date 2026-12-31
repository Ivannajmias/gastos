import { MONEDAS, ORIGENES, type Categoria, type Gasto, type Regla } from '../db';
import { MINIMO_PERSONAS, type Parte } from './reglas';
import { etiqueta } from './categorias';

export const VERSION_RESPALDO = 1;

export interface Respaldo {
  version: number;
  exportado: string;
  gastos: Gasto[];
  categorias: Categoria[];
  reglas: Regla[];
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const SEPARADOR = ';';
const ENCABEZADO = ['Fecha', 'Monto', 'Moneda', 'Categoría', 'Origen', 'Nota', 'Total', 'Texto original'];

const esTexto = (v: unknown): v is string => typeof v === 'string';
const falta = (v: unknown) => v === undefined || v === null;
const esMonto = (v: unknown) => Number.isInteger(v) && (v as number) > 0;

/** Una parte bien formada: un monto en centavos, o dividir entre dos o más. */
function esParte(p: Parte): boolean {
  return (p?.tipo === 'monto' && esMonto(p.centavos)) || (p?.tipo === 'entre' && Number.isInteger(p.personas) && p.personas >= MINIMO_PERSONAS);
}

function esRegla(r: Regla): boolean {
  return esTexto(r?.id) && esTexto(r.texto) && (r.categoriaId === null || esTexto(r.categoriaId)) && (falta(r.alias) || esTexto(r.alias)) && (falta(r.parte) || esParte(r.parte!));
}

function esGasto(g: Gasto): boolean {
  return (
    esTexto(g?.id) &&
    FECHA.test(g.fecha) &&
    Number.isInteger(g.centavos) &&
    MONEDAS.includes(g.moneda) &&
    g.origen in ORIGENES &&
    (g.categoriaId === null || esTexto(g.categoriaId)) &&
    esTexto(g.nota) &&
    (falta(g.notaOriginal) || esTexto(g.notaOriginal)) &&
    // el total de un gasto compartido nunca es menor que la parte propia
    (falta(g.centavosTotal) || (esMonto(g.centavosTotal) && g.centavosTotal! >= g.centavos))
  );
}

export function armarRespaldo(gastos: Gasto[], categorias: Categoria[], reglas: Regla[]): Respaldo {
  return { version: VERSION_RESPALDO, exportado: new Date().toISOString(), gastos, categorias, reglas };
}

/** Valida una copia de seguridad antes de tocar la base. Lanza Error con un mensaje para mostrar. */
export function leerRespaldo(texto: string): Respaldo {
  let datos: Respaldo;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new Error('El archivo no es una copia de seguridad válida.');
  }
  if (datos?.version !== VERSION_RESPALDO) throw new Error('La copia es de una versión que esta app no conoce.');
  const completo =
    Array.isArray(datos.gastos) &&
    datos.gastos.every(esGasto) &&
    Array.isArray(datos.categorias) &&
    datos.categorias.every((c) => esTexto(c?.id) && esTexto(c.nombre)) &&
    Array.isArray(datos.reglas) &&
    datos.reglas.every(esRegla);
  if (!completo) throw new Error('La copia de seguridad está incompleta o dañada.');
  return datos;
}

/** Entre comillas si hace falta, y con apóstrofo si Excel lo tomaría como fórmula. */
function celda(valor: string): string {
  const seguro = /^[=+\-@]/.test(valor) ? `'${valor}` : valor;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

const conComa = (centavos: number) => (centavos / 100).toFixed(2).replace('.', ',');

/**
 * CSV para Excel en español: separado por punto y coma, decimales con coma. "Monto" es la parte de la persona;
 * "Total" y "Texto original" solo se llenan en los gastos compartidos o renombrados.
 */
export function aCsv(gastos: Gasto[], categorias: Categoria[]): string {
  const filas = gastos.map((g) => [
    g.fecha,
    conComa(g.centavos),
    g.moneda,
    celda(etiqueta(g.categoriaId, categorias)),
    ORIGENES[g.origen],
    celda(g.nota),
    g.centavosTotal ? conComa(g.centavosTotal) : '',
    celda(g.notaOriginal ?? ''),
  ]);
  return [ENCABEZADO, ...filas].map((fila) => fila.join(SEPARADOR)).join('\r\n');
}
