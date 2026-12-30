import type { Gasto } from '../db';
import type { Banco, Medio } from '../parsers/tipos';

/** De dónde salió un gasto, con el banco por su nombre. "banco" queda para gastos viejos que no lo guardaron. */
export type Fuente = 'efectivo' | 'splitwise' | 'banco' | Banco;

export const FUENTES: Record<Fuente, string> = {
  itau: 'Itaú',
  santander: 'Santander',
  splitwise: 'Splitwise',
  efectivo: 'Cargado a mano',
  banco: 'Banco',
};

export const MEDIOS: Record<Medio, string> = { credito: 'Crédito', debito: 'Débito', transferencia: 'Transferencia' };

/** La fuente de un gasto: el banco si se sabe cuál fue; si no, su origen. */
export const fuenteDe = (gasto: Gasto): Fuente => (gasto.origen === 'banco' ? (gasto.banco ?? 'banco') : gasto.origen);

export interface Opcion<T extends string> {
  valor: T;
  nombre: string;
}

/**
 * Las opciones de un filtro que tienen al menos un gasto, en el orden del catálogo.
 * La que está elegida se conserva aunque ya no tenga gastos, para poder sacarla.
 */
export function opcionesPresentes<T extends string>(catalogo: Record<T, string>, presentes: Iterable<T | undefined>, elegida: T | ''): Opcion<T>[] {
  const hay = new Set<T | undefined | ''>([...presentes, elegida]);
  return (Object.keys(catalogo) as T[]).filter((valor) => hay.has(valor)).map((valor) => ({ valor, nombre: catalogo[valor] }));
}
