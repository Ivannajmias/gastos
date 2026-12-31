import type { Categoria, Regla } from '../db';

export const SIN_CATEGORIA = 'Sin categoría';
/** Valor del filtro de categoría que trae los gastos sin categoría. */
export const FILTRO_SIN_CATEGORIA = 'sin-categoria';
/** Nombre de cada color de categoría, en el orden de --serie-N (0 a 7 en estilos.css; el resto en estilos/categorias.css). */
export const NOMBRES_COLOR = ['Azul', 'Naranja', 'Turquesa', 'Ámbar', 'Rosa', 'Verde', 'Violeta', 'Rojo', 'Celeste', 'Lima', 'Fucsia', 'Marrón', 'Pizarra', 'Oliva'];
/** Cantidad de colores de categoría. */
export const COLORES = NOMBRES_COLOR.length;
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

/** Cuántas categorías (no subcategorías) usan cada color. */
function usosPorColor(categorias: Categoria[]): number[] {
  const usos: number[] = Array(COLORES).fill(0);
  for (const c of categorias) if (!c.padreId) usos[c.color ?? 0]++;
  return usos;
}

/** Primer color que ninguna categoría usa; si ya están todos, el menos usado. */
export function colorLibre(categorias: Categoria[]): number {
  const usos = usosPorColor(categorias);
  return usos.indexOf(Math.min(...usos));
}

/** Cambios para que no haya dos categorías del mismo color: la primera lo conserva y las demás pasan a uno libre, mientras queden. */
export function sinColoresRepetidos(categorias: Categoria[]): { id: string; color: number }[] {
  const usos = usosPorColor(categorias);
  const vistos = new Set<number>();
  const cambios: { id: string; color: number }[] = [];
  for (const c of categorias) {
    if (c.padreId) continue;
    const color = c.color ?? 0;
    const libre = vistos.has(color) ? usos.indexOf(0) : -1;
    if (libre < 0) {
      vistos.add(color);
      continue;
    }
    usos[libre]++;
    cambios.push({ id: c.id, color: libre });
  }
  return cambios;
}

/** Un emoji suelto dentro de un grafema: pictograma, bandera o tecla (1️⃣). */
const ES_EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3/u;
/** Un emoji entero, con tono de piel y uniones (👨‍👩‍👧); para navegadores sin Intl.Segmenter. */
const SECUENCIA_EMOJI = /\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*/u;

/** El primer emoji de lo que se escribió o pegó; null si no hay ninguno (letras, números, espacios). */
export function primerEmoji(texto: string): string | null {
  if (typeof Intl.Segmenter !== 'function') return texto.match(SECUENCIA_EMOJI)?.[0] ?? null;
  for (const { segment } of new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(texto)) if (ES_EMOJI.test(segment)) return segment;
  return null;
}

export { aplicarReglas, calcularParte, categoriaPorRegla, limpiarNombre, normalizar } from './reglas';

/** Una transferencia dice a quién, no en qué: recordarla como regla categorizaría mal las próximas. */
export const convieneRecordar = (nota: string) => !!nota.trim() && !/^transferencia/i.test(nota.trim());
