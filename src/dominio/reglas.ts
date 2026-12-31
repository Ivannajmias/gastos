// Aparte de categorias.ts y sin importar la base: también lo usa el Apps Script.

/** Lo que le toca a la persona de un gasto compartido: un monto fijo (en la moneda del gasto) o el total dividido entre varios. */
export type Parte = { tipo: 'monto'; centavos: number } | { tipo: 'entre'; personas: number };

export interface ReglaDeTexto {
  texto: string;
  /** null = la regla no asigna categoría (solo cambia el nombre o la parte). */
  categoriaId: string | null;
  /** Nombre limpio con el que se guarda el gasto. */
  alias?: string;
  parte?: Parte;
}

/** Empresas que cobran por cuenta del comercio y anteponen su nombre: "DLO*PedidosYa", "GOOGLE *Spotify". */
const PASARELAS = ['DLO', 'DLOCAL', 'MERPAGO', 'MERCADOPAGO', 'MERCADO PAGO', 'MP', 'PAYU', 'GOOGLE', 'PAYPAL', 'PP', 'EBANX', 'HANDY', 'SUMUP'];
const PREFIJO_PASARELA = new RegExp(`^(?:${PASARELAS.join('|')})\\s*\\*\\s*(?=\\S)`, 'i');
/** Lo que el banco agrega al final y no es parte del nombre. Solo en mayúsculas, que es como llega: así no corta lo escrito a mano. */
const SUFIJOS = [
  // terminal de la tarjeta: "VIS3", "PVIS3"
  /\s+P?VIS\d$/,
  // código o teléfono: "855-8", "0800123456"
  /\s+(?:\d+-\d+|\d{5,})$/,
  // país o ciudad, a veces cortada: "UY", "MONTE"
  /\s+(?:UY|URUGUAY|MONTE|MONTEVIDEO)$/,
];
/** Una sola palabra así de corta y en mayúsculas es una sigla (UTE, OSE, STM): se deja como está. */
const LARGO_MAXIMO_SIGLA = 4;
const INICIAL = /(^|[\s\-./&*])(\p{L})/gu;

/** Lo mínimo entre lo que se puede dividir un gasto. */
export const MINIMO_PERSONAS = 2;

/** Sin tildes ni mayúsculas, para comparar textos escritos a mano. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

/** Texto como palabras sueltas entre espacios: así "ute" no coincide con "computer" ni "ose" con "José". */
const palabras = (texto: string) => ` ${normalizar(texto).replace(/[^a-z0-9]+/g, ' ').trim()} `;

/** Reglas cuyo texto aparece, como palabras enteras, en la nota. De la más larga (más específica) a la más corta. */
function coincidentes<R extends ReglaDeTexto>(nota: string, reglas: R[]): R[] {
  const buscada = palabras(nota);
  return reglas.filter((r) => palabras(r.texto).trim() && buscada.includes(palabras(r.texto))).sort((a, b) => b.texto.length - a.texto.length);
}

/** Categoría de la regla cuyo texto aparece, como palabras enteras, en la nota. Si hay varias, gana la más larga. */
export function categoriaPorRegla(nota: string, reglas: ReglaDeTexto[]): string | null {
  return coincidentes(nota, reglas).find((r) => r.categoriaId)?.categoriaId ?? null;
}

/**
 * Nombre legible de un comercio a partir del texto del banco: sin la pasarela de pago adelante,
 * sin terminal, código ni ciudad atrás, y sin gritar. Ante la duda no corta, y nunca devuelve vacío.
 */
export function limpiarNombre(texto: string): string {
  let nombre = texto.trim().replace(/\s+/g, ' ').replace(PREFIJO_PASARELA, '');
  for (let antes = ''; antes !== nombre; ) {
    antes = nombre;
    for (const sufijo of SUFIJOS) nombre = nombre.replace(sufijo, '');
  }
  const gritado = /\p{L}/u.test(nombre) && nombre === nombre.toUpperCase();
  const sigla = !nombre.includes(' ') && nombre.length <= LARGO_MAXIMO_SIGLA;
  return gritado && !sigla ? nombre.toLowerCase().replace(INICIAL, (_, antes: string, letra: string) => antes + letra.toUpperCase()) : nombre;
}

/** Lo que paga la persona de un total. Una parte que no tiene sentido (cero, negativa o mayor al total) se ignora. */
export function calcularParte(total: number, parte?: Parte): number {
  if (!parte) return total;
  const propia = parte.tipo === 'monto' ? parte.centavos : Math.round(total / parte.personas);
  return Number.isInteger(propia) && propia > 0 && propia < total ? propia : total;
}

/**
 * Cómo se guarda un gasto que llega del banco: nombre limpio, la parte de la persona y la categoría.
 * Cada dato sale de la regla más larga que lo tenga; sin regla, el nombre igual se limpia.
 * `nota` es el texto tal como llegó y `centavos` el total.
 */
export function aplicarReglas(nota: string, centavos: number, reglas: ReglaDeTexto[]): { nota: string; centavos: number; categoriaId: string | null } {
  const halladas = coincidentes(nota, reglas);
  return {
    nota: halladas.find((r) => r.alias?.trim())?.alias?.trim() ?? limpiarNombre(nota),
    centavos: calcularParte(centavos, halladas.find((r) => r.parte)?.parte),
    categoriaId: halladas.find((r) => r.categoriaId)?.categoriaId ?? null,
  };
}

/** Si el texto de una regla aparece, como palabras enteras, en la nota. */
export const contiene = (nota: string, texto: string) => coincidentes(nota, [{ texto, categoriaId: null }]).length > 0;

/**
 * Los campos de nombre y monto de un gasto, tal como se guardan: el texto original y el total
 * solo se anotan aparte cuando difieren de lo que se muestra.
 */
export function nombreYMonto(original: string, total: number, nota: string, centavos: number) {
  return { nota, notaOriginal: nota === original ? undefined : original, centavos, centavosTotal: centavos === total ? undefined : total };
}
