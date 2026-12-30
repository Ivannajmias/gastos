// Aparte de categorias.ts y sin importar la base: también lo usa el Apps Script.

export interface ReglaDeTexto {
  texto: string;
  categoriaId: string;
}

/** Sin tildes ni mayúsculas, para comparar textos escritos a mano. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

/** Texto como palabras sueltas entre espacios: así "ute" no coincide con "computer" ni "ose" con "José". */
const palabras = (texto: string) => ` ${normalizar(texto).replace(/[^a-z0-9]+/g, ' ').trim()} `;

/** Categoría de la regla cuyo texto aparece, como palabras enteras, en la nota. Si hay varias, gana la más larga. */
export function categoriaPorRegla(nota: string, reglas: ReglaDeTexto[]): string | null {
  const buscada = palabras(nota);
  const coincidencias = reglas.filter((r) => palabras(r.texto).trim() && buscada.includes(palabras(r.texto)));
  coincidencias.sort((a, b) => b.texto.length - a.texto.length);
  return coincidencias[0]?.categoriaId ?? null;
}
