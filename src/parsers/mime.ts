// Saca el texto de un mensaje tal como lo entrega la API de Gmail. Sin dependencias: corre en Apps Script.

export interface Parte {
  mimeType?: string;
  headers?: { name?: string; value?: string }[];
  body?: { data?: unknown };
  parts?: Parte[];
}

/** Convierte el contenido crudo de una parte a texto; cada entorno lo hace a su manera. */
export type Decodificar = (datos: unknown, charset: string) => string;

const CHARSET_POR_DEFECTO = 'utf-8';

const ENTIDADES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ',
  iquest: '¿', iexcl: '¡', ordm: 'º', ordf: 'ª', deg: '°', times: '×',
  zwnj: '', zwj: '', shy: '',
};

export function cabecera(parte: Parte | undefined, nombre: string): string {
  return parte?.headers?.find((h) => h.name?.toLowerCase() === nombre.toLowerCase())?.value ?? '';
}

/** HTML de mail a texto: cada bloque o fila de tabla en su renglón, sin etiquetas ni entidades. */
export function htmlATexto(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->|<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, codigo) => String.fromCodePoint(Number(codigo)))
    .replace(/&#x([\da-f]+);/gi, (_, codigo) => String.fromCodePoint(parseInt(codigo, 16)))
    .replace(/&(\w+);/g, (entidad, nombre) => ENTIDADES[nombre] ?? entidad)
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

function buscar(parte: Parte | undefined, tipo: string): Parte | undefined {
  if (!parte) return undefined;
  if (parte.mimeType === tipo && parte.body?.data) return parte;
  for (const hija of parte.parts ?? []) {
    const hallada = buscar(hija, tipo);
    if (hallada) return hallada;
  }
  return undefined;
}

/**
 * Textos del mensaje, sin los vacíos: primero la parte de texto plano y después la HTML convertida.
 * Se devuelven las dos porque la de texto plano de un mail HTML a veces no trae el contenido.
 */
export function cuerposDe(mensaje: Parte | undefined, decodificar: Decodificar): string[] {
  const leer = (parte: Parte) => {
    const charset = /charset="?([\w-]+)/i.exec(cabecera(parte, 'Content-Type'))?.[1] ?? CHARSET_POR_DEFECTO;
    return decodificar(parte.body!.data, charset);
  };
  const plano = buscar(mensaje, 'text/plain');
  const html = buscar(mensaje, 'text/html');
  return [plano ? leer(plano) : '', html ? htmlATexto(leer(html)) : ''].filter((texto) => texto.trim());
}
