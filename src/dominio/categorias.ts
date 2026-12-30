import type { Categoria, Regla } from '../db';

export const SIN_CATEGORIA = 'Sin categoría';
/** Valor del filtro de categoría que trae los gastos sin categoría. */
export const FILTRO_SIN_CATEGORIA = 'sin-categoria';
/** Cantidad de colores de categoría definidos en estilos.css (--serie-0 a --serie-7). */
export const COLORES = 8;
export const EMOJI_GENERICO = '🏷️';
// El signo blanco (❔) no se veía sobre el fondo claro
const EMOJI_SIN_CATEGORIA = '❓';

export interface Aspecto {
  nombre: string;
  emoji: string;
  /** Índice de --serie-N; null = gris, para lo que no tiene categoría. */
  color: number | null;
}

export interface Rama {
  categoria: Categoria;
  hijos: Categoria[];
}

const porNombre = (a: Categoria, b: Categoria) => a.nombre.localeCompare(b.nombre, 'es');

/** Categorías con sus subcategorías, todo en orden alfabético. */
export function arbol(categorias: Categoria[]): Rama[] {
  return categorias
    .filter((c) => !c.padreId)
    .sort(porNombre)
    .map((categoria) => ({ categoria, hijos: categorias.filter((c) => c.padreId === categoria.id).sort(porNombre) }));
}

/** "Transporte › Nafta", "Supermercado" o "Sin categoría". */
export function etiqueta(id: string | null, categorias: Categoria[]): string {
  const categoria = categorias.find((c) => c.id === id);
  if (!categoria) return SIN_CATEGORIA;
  const padre = categorias.find((c) => c.id === categoria.padreId);
  return padre ? `${padre.nombre} › ${categoria.nombre}` : categoria.nombre;
}

/** Cómo se dibuja un gasto: emoji, color y nombre de su categoría. Una subcategoría usa los de su categoría. */
export function aspecto(id: string | null, categorias: Categoria[]): Aspecto {
  const categoria = categorias.find((c) => c.id === id);
  const raiz = categoria?.padreId ? categorias.find((c) => c.id === categoria.padreId) : categoria;
  if (!raiz) return { nombre: SIN_CATEGORIA, emoji: EMOJI_SIN_CATEGORIA, color: null };
  return { nombre: raiz.nombre, emoji: raiz.emoji || EMOJI_GENERICO, color: raiz.color ?? 0 };
}

export { categoriaPorRegla, normalizar } from './reglas';

/** Una transferencia dice a quién, no en qué: recordarla como regla categorizaría mal las próximas. */
export const convieneRecordar = (nota: string) => !!nota.trim() && !/^transferencia/i.test(nota.trim());
