import Dexie, { type EntityTable } from 'dexie';
import { COLORES, EMOJI_GENERICO, categoriaPorRegla } from './dominio/categorias';
import type { Banco, Medio, Moneda } from './parsers/tipos';

export type { Moneda };
export type Origen = 'efectivo' | 'banco' | 'splitwise';

export const MONEDAS: Moneda[] = ['UYU', 'USD'];
export const ORIGENES: Record<Origen, string> = { efectivo: 'Efectivo', banco: 'Banco', splitwise: 'Splitwise' };

export interface Gasto {
  id: string;
  /** Día del gasto, AAAA-MM-DD en hora local. */
  fecha: string;
  centavos: number;
  moneda: Moneda;
  origen: Origen;
  /** Categoría o subcategoría. null = sin categoría. */
  categoriaId: string | null;
  nota: string;
  actualizado: number;
  /** Solo gastos del banco: cuál fue y con qué se pagó. */
  banco?: Banco;
  medio?: Medio;
  /** Solo Splitwise: lo que la persona puso de su bolsillo. */
  pagado?: number;
  /** Gasto del banco que es el mismo que este de Splitwise: no se cuenta ni se muestra. */
  duplicadoDe?: string;
  /** La persona dijo que este gasto del banco no está repetido: no se vuelve a preguntar. */
  sinDuplicado?: boolean;
}

export interface Categoria {
  id: string;
  nombre: string;
  /** null = categoría; con valor = subcategoría de esa categoría. */
  padreId: string | null;
  /** Solo en categorías; las subcategorías usan el de su categoría. */
  emoji?: string;
  /** Índice de color (--serie-N). Solo en categorías. */
  color?: number;
}

export interface Regla {
  id: string;
  texto: string;
  categoriaId: string;
}

const CATEGORIAS_INICIALES: [nombre: string, emoji: string, hijos: string[]][] = [
  ['Supermercado', '🛒', []],
  ['Comida', '🍔', ['Restaurantes', 'Delivery', 'Panadería y café']],
  ['Transporte', '🚌', ['Nafta', 'Taxi y apps', 'Ómnibus']],
  ['Casa', '🏠', ['Alquiler', 'Gastos comunes']],
  ['Servicios', '💡', ['UTE', 'OSE', 'Internet y celular']],
  ['Salud', '💊', ['Farmacia']],
  ['Entretenimiento', '🎉', ['Cine', 'Streaming', 'Salidas']],
  ['Compras', '🛍️', []],
  ['Viajes', '✈️', []],
  ['Otros', '📦', []],
];

/** Textos que ya vienen cargados, por nombre de categoría o subcategoría. Se ven y se borran desde cada categoría. */
const REGLAS_INICIALES: Record<string, string[]> = {
  Supermercado: ['tienda inglesa', 'disco', 'devoto', 'geant', 'ta-ta', 'tata', 'fresh market', 'el dorado', 'macromercado', 'frog', 'kinko', 'multiahorro', 'supermercado', 'super', 'autoservice', 'almacen', 'feria'],
  Restaurantes: ['restaurante', 'resto', 'parrilla', 'pizzeria', 'bar', 'la pasiva', 'mcdonalds', 'burger king', 'subway', 'mostaza', 'sushi'],
  Delivery: ['pedidosya', 'pedidos ya', 'rappi'],
  'Panadería y café': ['panaderia', 'confiteria', 'cafe', 'cafeteria', 'starbucks'],
  Nafta: ['ancap', 'petrobras', 'axion', 'ducsa', 'disa', 'nafta'],
  'Taxi y apps': ['uber', 'cabify', 'taxi', 'didi'],
  Ómnibus: ['stm', 'cutcsa', 'omnibus', 'copsa', 'cot', 'tres cruces'],
  Alquiler: ['alquiler'],
  'Gastos comunes': ['gastos comunes'],
  UTE: ['ute'],
  OSE: ['ose'],
  'Internet y celular': ['antel', 'movistar', 'claro'],
  Farmacia: ['farmacia', 'farmashop', 'san roque'],
  Salud: ['casmu', 'medica uruguaya', 'mutualista', 'emergencia'],
  Cine: ['cine', 'movie', 'life cinemas', 'grupocine'],
  Streaming: ['netflix', 'spotify', 'disney', 'hbo', 'youtube', 'prime video'],
  Salidas: ['recital', 'teatro', 'boliche', 'tickantel', 'redtickets'],
  Compras: ['mercadolibre', 'mercado libre', 'zara', 'ropa', 'zapatillas'],
  Viajes: ['aeropuerto', 'airbnb', 'booking', 'latam', 'buquebus', 'hotel', 'despegar'],
};

/** Reglas precargadas para las categorías que existan con esos nombres. */
function reglasIniciales(categorias: Categoria[]): Regla[] {
  return categorias.flatMap((c) => (REGLAS_INICIALES[c.nombre] ?? []).map((texto) => ({ id: nuevoId(), texto, categoriaId: c.id })));
}

export const nuevoId = () => crypto.randomUUID();

export const db = new Dexie('gastos') as Dexie & {
  gastos: EntityTable<Gasto, 'id'>;
  categorias: EntityTable<Categoria, 'id'>;
  reglas: EntityTable<Regla, 'id'>;
};

db.version(1).stores({ gastos: 'id, fecha', categorias: 'id, padreId', reglas: 'id' });

// v2: las categorías ganan emoji y color
db.version(2).upgrade((tx) => {
  let color = 0;
  return tx
    .table<Categoria>('categorias')
    .toCollection()
    .modify((categoria) => {
      if (categoria.padreId) return;
      categoria.emoji = CATEGORIAS_INICIALES.find(([nombre]) => nombre === categoria.nombre)?.[1] ?? EMOJI_GENERICO;
      categoria.color = color++ % COLORES;
    });
});

db.on('populate', (tx) => {
  const filas: Categoria[] = [];
  CATEGORIAS_INICIALES.forEach(([nombre, emoji, hijos], color) => {
    const padre = { id: nuevoId(), nombre, padreId: null, emoji, color: color % COLORES };
    filas.push(padre, ...hijos.map((hijo) => ({ id: nuevoId(), nombre: hijo, padreId: padre.id })));
  });
  tx.table('categorias').bulkAdd(filas);
  tx.table('reglas').bulkAdd(reglasIniciales(filas));
});

// v3: reglas precargadas, sin pisar las que ya haya con el mismo texto
db.version(3).upgrade(async (tx) => {
  const existentes = new Set((await tx.table<Regla>('reglas').toArray()).map((r) => r.texto.toLowerCase()));
  const nuevas = reglasIniciales(await tx.table<Categoria>('categorias').toArray()).filter((r) => !existentes.has(r.texto));
  await tx.table('reglas').bulkAdd(nuevas);
});

/** Gastos cuya categoría no existe o nunca se eligió: la bandeja "¿de qué es?". */
export async function sinClasificar(): Promise<Gasto[]> {
  const ids = new Set(await db.categorias.toCollection().primaryKeys());
  return db.gastos.orderBy('fecha').reverse().filter((g) => !g.duplicadoDe && !ids.has(g.categoriaId ?? '')).toArray();
}

/**
 * Le pone categoría a un gasto. Con `recordar`, guarda su nota como regla y la aplica
 * de paso a los demás gastos sin clasificar que la contengan.
 */
export function clasificar(gasto: Gasto, categoriaId: string, recordar: boolean) {
  return db.transaction('rw', db.gastos, db.categorias, db.reglas, async () => {
    const actualizado = Date.now();
    await db.gastos.update(gasto.id, { categoriaId, actualizado });
    if (!recordar) return;
    const regla = { id: nuevoId(), texto: gasto.nota, categoriaId };
    await db.reglas.add(regla);
    const parecidos = (await sinClasificar()).filter((g) => categoriaPorRegla(g.nota, [regla]));
    await db.gastos.bulkUpdate(parecidos.map((g) => ({ key: g.id, changes: { categoriaId, actualizado } })));
  });
}

/** Borra la categoría con sus subcategorías y reglas. Sus gastos quedan sin categoría. */
export function borrarCategoria(id: string) {
  return db.transaction('rw', db.gastos, db.categorias, db.reglas, async () => {
    const ids = [id, ...(await db.categorias.where('padreId').equals(id).primaryKeys())];
    await db.gastos.filter((g) => ids.includes(g.categoriaId ?? '')).modify({ categoriaId: null, actualizado: Date.now() });
    await db.reglas.filter((r) => ids.includes(r.categoriaId)).delete();
    await db.categorias.bulkDelete(ids);
  });
}

/** Une un gasto del banco con el mismo gasto en Splitwise: queda solo la parte propia, con la categoría que ya tuviera alguno. */
export function unirDuplicado(banco: Gasto, splitwise: Gasto) {
  const actualizado = Date.now();
  return db.transaction('rw', db.gastos, async () => {
    await db.gastos.update(banco.id, { duplicadoDe: splitwise.id, actualizado });
    await db.gastos.update(splitwise.id, { categoriaId: splitwise.categoriaId ?? banco.categoriaId, actualizado });
  });
}

/** Borra gastos. Si alguno era de Splitwise y tenía un gemelo del banco unido, el del banco vuelve a contar. */
export function borrarGastos(ids: string[]) {
  return db.transaction('rw', db.gastos, async () => {
    await db.gastos.bulkDelete(ids);
    await db.gastos.filter((g) => !!g.duplicadoDe && ids.includes(g.duplicadoDe)).modify({ duplicadoDe: undefined, actualizado: Date.now() });
  });
}

/** Carga una copia de seguridad. En una app sin gastos reemplaza las categorías de fábrica, para no duplicarlas. */
export function cargarRespaldo(copia: { gastos: Gasto[]; categorias: Categoria[]; reglas: Regla[] }) {
  return db.transaction('rw', db.gastos, db.categorias, db.reglas, async () => {
    if ((await db.gastos.count()) === 0) await Promise.all([db.categorias.clear(), db.reglas.clear()]);
    await Promise.all([db.gastos.bulkPut(copia.gastos), db.categorias.bulkPut(copia.categorias), db.reglas.bulkPut(copia.reglas)]);
  });
}
