// Hojas legibles de la planilla ("Movimientos" y "Resumen"), armadas a partir de la copia de seguridad de la app.
// No importa nada de src/db.ts ni de lo que depende de él (categorias, origen, respaldo): usan APIs del navegador
// que el script no tiene y romperían su chequeo de tipos. Por eso los rótulos de abajo repiten los de la app.
import type { Banco, Medio } from '../../src/parsers/tipos';

/** Mismo texto que SIN_CATEGORIA en src/dominio/categorias.ts. */
const SIN_CATEGORIA = 'Sin categoría';
/** Mismos nombres que FUENTES y MEDIOS en src/dominio/origen.ts. */
const FUENTES: Record<'efectivo' | 'splitwise' | 'banco' | Banco, string> = {
  itau: 'Itaú',
  santander: 'Santander',
  splitwise: 'Splitwise',
  efectivo: 'Cargado a mano',
  banco: 'Banco',
};
const MEDIOS: Record<Medio, string> = { credito: 'Crédito', debito: 'Débito', transferencia: 'Transferencia' };
const ORIGEN_BANCO = 'banco';

export const HOJA_MOVIMIENTOS = 'Movimientos';
export const HOJA_RESUMEN = 'Resumen';
export const AVISO = 'Esta hoja se arma sola desde la app. Lo que cambies acá se pierde.';

const TITULO_MONTO = 'Monto';
const TITULO_MI_PARTE = 'Mi parte';
const TITULO_CATEGORIA = 'Categoría';
const TOTAL = 'Total';
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];
/** Nombre de cada moneda en el resumen; el orden de las claves es el orden de los bloques. */
const NOMBRE_MONEDA: Record<string, string> = { UYU: 'Pesos (UYU)', USD: 'Dólares (USD)' };
const MONEDA_DESCONOCIDA = '?';
const SANGRIA_SUBCATEGORIA = '   › ';

const FORMATO_TEXTO = '@';
const FORMATO_FECHA = 'dd/mm/yyyy';
const FORMATO_MONTO = '#,##0.00';
const ANCHO_CORTO = 90;
const ANCHO_MEDIO = 150;
const ANCHO_LARGO = 320;
const NEGRITA = 'bold';

const CENTAVOS_POR_UNIDAD = 100;
const MS_POR_DIA = 86_400_000;
/** Días entre el 30/12/1899, que es el día cero de Sheets, y el 1/1/1970. */
const DIAS_HASTA_1970 = 25569;
const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Una celda admite 50.000 caracteres; un texto más largo que esto se corta. */
const LARGO_MAXIMO_TEXTO = 1000;
/** Con estos comienzos Sheets toma el texto como fórmula, o se come el apóstrofo. */
const PARECE_FORMULA = /^[=+\-@']/;

export type Celda = string | number;

/** Una hoja lista para escribir: la matriz completa y el formato mínimo para que se lea bien. */
export interface HojaVista {
  nombre: string;
  /** Matriz rectangular, con el aviso en la primera fila. */
  valores: Celda[][];
  /** Formato de número de cada columna. */
  formatos: string[];
  /** Ancho en píxeles de cada columna. */
  anchos: number[];
  /** Filas en negrita, contando desde 1. */
  negritas: number[];
  congeladas: number;
  /** Fila del encabezado sobre la que va el filtro; null si la hoja no lleva filtro. */
  filtroDesde: number | null;
}

export interface Vista {
  hojas: HojaVista[];
  /** Gastos de la copia que no se pudieron mostrar porque no traen una fecha válida. */
  omitidos: number;
}

/** Lo que se lee de la copia. No es confiable: cualquier campo puede faltar o venir con otro tipo. */
type Dato = Record<string, unknown>;

/** Un gasto ya resuelto: lo que necesitan las dos hojas. */
interface Movimiento {
  dia: number;
  anio: number;
  mes: number;
  centavos: number;
  moneda: string;
  categoria: string;
  subcategoria: string;
  nota: string;
  origen: string;
  metodo: string;
  total: Celda;
  original: string;
  actualizado: number;
}

interface Columna {
  titulo: string;
  formato: string;
  ancho: number;
  valor: (m: Movimiento) => Celda;
}

const esNumero = (valor: unknown): valor is number => typeof valor === 'number' && Number.isFinite(valor);
const monto = (centavos: number) => centavos / CENTAVOS_POR_UNIDAD;

/** Texto seguro para una celda: recortado y con apóstrofo si Sheets lo tomaría como fórmula. */
export function texto(valor: unknown): string {
  const limpio = typeof valor === 'string' ? valor.slice(0, LARGO_MAXIMO_TEXTO) : '';
  return PARECE_FORMULA.test(limpio) ? `'${limpio}` : limpio;
}

/** El nombre de una clave en un catálogo; vacío si la clave no es una de las suyas. */
function rotulo(catalogo: Record<string, string>, clave: unknown): string {
  return typeof clave === 'string' && Object.prototype.hasOwnProperty.call(catalogo, clave) ? catalogo[clave] : '';
}

/** Número de serie de Sheets para un día AAAA-MM-DD: no depende de la zona horaria del script ni de la planilla. */
function serieDe(anio: number, mes: number, dia: number): number {
  return Date.UTC(anio, mes - 1, dia) / MS_POR_DIA + DIAS_HASTA_1970;
}

/** Completa la fila con celdas vacías hasta el ancho de la hoja. */
function rellenar(celdas: Celda[], ancho: number): Celda[] {
  return [...celdas, ...Array<Celda>(Math.max(0, ancho - celdas.length)).fill('')];
}

/**
 * Los gastos de la copia que cuentan (sin los gemelos de Splitwise), con su categoría resuelta,
 * del más nuevo al más viejo. Los que no traen una fecha válida se cuentan aparte.
 */
function movimientos(copia: unknown): { lista: Movimiento[]; omitidos: number } {
  const listaDe = (valor: unknown): (Dato | null)[] => (Array.isArray(valor) ? valor : []);
  const categorias = new Map<unknown, Dato>();
  for (const c of listaDe((copia as Dato | null)?.categorias)) if (c) categorias.set(c.id, c);

  const lista: Movimiento[] = [];
  let omitidos = 0;
  for (const g of listaDe((copia as Dato | null)?.gastos)) {
    if (!g || g.duplicadoDe) continue;
    const fecha = FECHA.exec(String(g.fecha));
    if (!fecha) {
      omitidos++;
      continue;
    }
    const [anio, mes, dia] = fecha.slice(1).map(Number);
    const categoria = categorias.get(g.categoriaId);
    const padre = categoria?.padreId ? categorias.get(categoria.padreId) : undefined;
    lista.push({
      dia: serieDe(anio, mes, dia),
      anio,
      mes,
      centavos: esNumero(g.centavos) ? g.centavos : 0,
      moneda: texto(g.moneda) || MONEDA_DESCONOCIDA,
      categoria: texto((padre ?? categoria)?.nombre) || SIN_CATEGORIA,
      subcategoria: padre ? texto(categoria?.nombre) : '',
      nota: texto(g.nota),
      // El banco por su nombre si se sabe cuál fue; si no, el origen
      origen: (g.origen === ORIGEN_BANCO && rotulo(FUENTES, g.banco)) || rotulo(FUENTES, g.origen),
      metodo: rotulo(MEDIOS, g.medio),
      total: esNumero(g.centavosTotal) ? monto(g.centavosTotal) : '',
      original: texto(g.notaOriginal),
      actualizado: esNumero(g.actualizado) ? g.actualizado : 0,
    });
  }
  lista.sort((a, b) => b.dia - a.dia || b.actualizado - a.actualizado);
  return { lista, omitidos };
}

/** La hoja "Movimientos": una fila por gasto. Las columnas de total y texto original solo aparecen si algún gasto las trae. */
function hojaMovimientos(lista: Movimiento[], omitidos: number): HojaVista {
  const conTotal = lista.some((m) => m.total !== '');
  const conOriginal = lista.some((m) => m.original);
  const columnas: Columna[] = [
    { titulo: 'Fecha', formato: FORMATO_FECHA, ancho: ANCHO_CORTO, valor: (m) => m.dia },
    { titulo: conTotal ? TITULO_MI_PARTE : TITULO_MONTO, formato: FORMATO_MONTO, ancho: ANCHO_CORTO, valor: (m) => monto(m.centavos) },
    { titulo: 'Moneda', formato: FORMATO_TEXTO, ancho: ANCHO_CORTO, valor: (m) => m.moneda },
    { titulo: TITULO_CATEGORIA, formato: FORMATO_TEXTO, ancho: ANCHO_MEDIO, valor: (m) => m.categoria },
    { titulo: 'Subcategoría', formato: FORMATO_TEXTO, ancho: ANCHO_MEDIO, valor: (m) => m.subcategoria },
    { titulo: 'Nota', formato: FORMATO_TEXTO, ancho: ANCHO_LARGO, valor: (m) => m.nota },
    { titulo: 'Origen', formato: FORMATO_TEXTO, ancho: ANCHO_MEDIO, valor: (m) => m.origen },
    { titulo: 'Método', formato: FORMATO_TEXTO, ancho: ANCHO_MEDIO, valor: (m) => m.metodo },
    ...(conTotal ? [{ titulo: 'Total del gasto', formato: FORMATO_MONTO, ancho: ANCHO_MEDIO, valor: (m: Movimiento) => m.total }] : []),
    ...(conOriginal ? [{ titulo: 'Texto original', formato: FORMATO_TEXTO, ancho: ANCHO_LARGO, valor: (m: Movimiento) => m.original }] : []),
  ];
  const aviso = omitidos ? `${AVISO} No se muestran ${omitidos} gastos sin fecha válida.` : AVISO;
  return {
    nombre: HOJA_MOVIMIENTOS,
    valores: [rellenar([aviso], columnas.length), columnas.map((c) => c.titulo), ...lista.map((m) => columnas.map((c) => c.valor(m)))],
    formatos: columnas.map((c) => c.formato),
    anchos: columnas.map((c) => c.ancho),
    negritas: [1, 2],
    congeladas: 2,
    filtroDesde: 2,
  };
}

/** Fila del resumen: nombre, un monto por mes (vacío si no hubo gasto) y el total del año. */
function filaResumen(nombre: string, centavosPorMes: number[]): Celda[] {
  const totalAnio = centavosPorMes.reduce((suma, c) => suma + c, 0);
  return [nombre, ...centavosPorMes.map((c) => (c ? monto(c) : '')), monto(totalAnio)];
}

/**
 * La hoja "Resumen": un bloque por año y moneda (nunca se suman monedas distintas), lo más reciente arriba.
 * Cada bloque es una tabla de categoría por mes, con sus subcategorías debajo y los totales al final.
 */
function hojaResumen(lista: Movimiento[]): HojaVista {
  const ancho = MESES.length + 2;
  const meses = () => Array<number>(MESES.length).fill(0);
  const ordenMoneda = (moneda: string) => (Object.keys(NOMBRE_MONEDA).indexOf(moneda) + 1 || Object.keys(NOMBRE_MONEDA).length + 1);
  const alfabetico = (a: string, b: string) => Number(a === SIN_CATEGORIA) - Number(b === SIN_CATEGORIA) || a.localeCompare(b, 'es');

  type Bloque = { anio: number; moneda: string; categorias: Map<string, { meses: number[]; subs: Map<string, number[]> }> };
  const bloques = new Map<string, Bloque>();
  for (const m of lista) {
    const clave = `${m.anio}|${m.moneda}`;
    const bloque = bloques.get(clave) ?? { anio: m.anio, moneda: m.moneda, categorias: new Map() };
    bloques.set(clave, bloque);
    const categoria = bloque.categorias.get(m.categoria) ?? { meses: meses(), subs: new Map<string, number[]>() };
    bloque.categorias.set(m.categoria, categoria);
    categoria.meses[m.mes - 1] += m.centavos;
    if (!m.subcategoria) continue;
    const sub = categoria.subs.get(m.subcategoria) ?? meses();
    categoria.subs.set(m.subcategoria, sub);
    sub[m.mes - 1] += m.centavos;
  }

  const valores: Celda[][] = [rellenar([AVISO], ancho)];
  const negritas = [1];
  const ordenados = [...bloques.values()].sort((a, b) => b.anio - a.anio || ordenMoneda(a.moneda) - ordenMoneda(b.moneda) || a.moneda.localeCompare(b.moneda));
  for (const bloque of ordenados) {
    valores.push(rellenar([], ancho), rellenar([`${bloque.anio} · ${rotulo(NOMBRE_MONEDA, bloque.moneda) || bloque.moneda}`], ancho), [TITULO_CATEGORIA, ...MESES, TOTAL]);
    negritas.push(valores.length - 1, valores.length);
    const totales = meses();
    for (const nombre of [...bloque.categorias.keys()].sort(alfabetico)) {
      const categoria = bloque.categorias.get(nombre)!;
      categoria.meses.forEach((c, mes) => (totales[mes] += c));
      valores.push(filaResumen(nombre, categoria.meses));
      for (const sub of [...categoria.subs.keys()].sort(alfabetico)) valores.push(filaResumen(SANGRIA_SUBCATEGORIA + sub, categoria.subs.get(sub)!));
    }
    valores.push(filaResumen(TOTAL, totales));
    negritas.push(valores.length);
  }
  return {
    nombre: HOJA_RESUMEN,
    valores,
    formatos: [FORMATO_TEXTO, ...Array<string>(ancho - 1).fill(FORMATO_MONTO)],
    anchos: [ANCHO_MEDIO + ANCHO_CORTO, ...Array<number>(ancho - 1).fill(ANCHO_CORTO)],
    negritas,
    congeladas: 1,
    filtroDesde: null,
  };
}

/** Arma las hojas legibles a partir de la copia de seguridad. Es pura: no toca la planilla y tolera una copia incompleta. */
export function armarVista(copia: unknown): Vista {
  const { lista, omitidos } = movimientos(copia);
  return { hojas: [hojaMovimientos(lista, omitidos), hojaResumen(lista)], omitidos };
}

/**
 * Escribe las hojas en la planilla, pisando lo que hubiera: una sola escritura de valores por hoja.
 * La primera vez las crea adelante de todo, con sus anchos y una protección que solo advierte.
 */
export function escribirVista(libro: GoogleAppsScript.Spreadsheet.Spreadsheet, vista: Vista) {
  vista.hojas.forEach((datos, indice) => {
    const filas = datos.valores.length;
    const columnas = datos.formatos.length;
    let hoja = libro.getSheetByName(datos.nombre);
    if (!hoja) {
      hoja = libro.insertSheet(datos.nombre, indice);
      datos.anchos.forEach((ancho, columna) => hoja!.setColumnWidth(columna + 1, ancho));
      // la protección es un extra: si el permiso acotado no la deja, la hoja se arma igual
      try {
        hoja.protect().setWarningOnly(true).setDescription(AVISO);
      } catch {}
    }
    hoja.getFilter()?.remove();
    hoja.clear();
    // El formato va antes que los valores: así el texto entra como texto y los días como fecha
    datos.formatos.forEach((formato, columna) => hoja!.getRange(1, columna + 1, filas, 1).setNumberFormat(formato));
    hoja.getRange(1, 1, filas, columnas).setValues(datos.valores);
    hoja.getRangeList(datos.negritas.map((fila) => `${fila}:${fila}`)).setFontWeight(NEGRITA);
    hoja.setFrozenRows(datos.congeladas);
    if (datos.filtroDesde) hoja.getRange(datos.filtroDesde, 1, filas - datos.filtroDesde + 1, columnas).createFilter();
  });
}

/** Rearma las hojas legibles desde el texto de la copia guardada. Sin copia no hace nada; si la copia está dañada, lanza. */
export function rearmarVista(libro: GoogleAppsScript.Spreadsheet.Spreadsheet, copia: string) {
  if (copia) escribirVista(libro, armarVista(JSON.parse(copia)));
}
