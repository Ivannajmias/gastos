import Dexie, { type EntityTable } from 'dexie';
import { COLORES, EMOJI_GENERICO, sinColoresRepetidos } from './dominio/categorias';
import { aplicarReglas, calcularParte, categoriaPorRegla, contiene, limpiarNombre, nombreYMonto, normalizar, type Parte, type ReglaDeTexto } from './dominio/reglas';
import type { Banco, Medio, Moneda } from './parsers/tipos';

export type { Moneda };
export type Origen = 'efectivo' | 'banco' | 'splitwise';

export const MONEDAS: Moneda[] = ['UYU', 'USD'];
export const ORIGENES: Record<Origen, string> = { efectivo: 'Efectivo', banco: 'Banco', splitwise: 'Splitwise' };

export interface Gasto {
  id: string;
  /** Día del gasto, AAAA-MM-DD en hora local. */
  fecha: string;
  /** Lo que le tocó a la persona. Si el gasto fue compartido, lo que se pagó en total está en `centavosTotal`. */
  centavos: number;
  /** Solo gastos compartidos: el total que se pagó. */
  centavosTotal?: number;
  moneda: Moneda;
  origen: Origen;
  /** Categoría o subcategoría. null = sin categoría. */
  categoriaId: string | null;
  nota: string;
  /** El texto tal como llegó del banco, cuando `nota` ya es un nombre limpio o cambiado. Las reglas se comparan contra este. */
  notaOriginal?: string;
  /** La persona le cambió el nombre o el monto a mano: las automatizaciones ya no se los tocan. */
  editado?: boolean;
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

/** "Cuando el gasto diga `texto`: llamalo `alias`, ponelo en `categoriaId`, mi parte es `parte`". Todo opcional salvo el texto. */
export interface Regla extends ReglaDeTexto {
  id: string;
}

/** El texto con el que llegó el gasto: contra este se comparan las reglas. */
export const textoOriginal = (gasto: Gasto) => gasto.notaOriginal ?? gasto.nota;
/** Lo que se pagó en total, sea o no compartido. */
export const totalDe = (gasto: Gasto) => gasto.centavosTotal ?? gasto.centavos;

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
  Restaurantes: ['restaurante', 'resto', 'parrilla', 'pizzeria', 'bar', 'la pasiva', 'mcdonalds', 'mcdonald', 'arcos dorados', 'burger king', 'subway', 'mostaza', 'sushi'],
  Delivery: ['pedidosya', 'pedidos ya', 'rappi', 'uber eats'],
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

/** Nombre limpio de las marcas conocidas, por texto de la regla: "DLO*Arcos Dorados UY VIS3" se guarda como "McDonald's". */
const ALIAS_INICIALES: Record<string, string> = {
  'tienda inglesa': 'Tienda Inglesa', disco: 'Disco', devoto: 'Devoto', geant: 'Géant', 'ta-ta': 'Ta-Ta', tata: 'Ta-Ta',
  'fresh market': 'Fresh Market', 'el dorado': 'El Dorado', macromercado: 'Macromercado', frog: 'Frog', kinko: 'Kinko', multiahorro: 'Multiahorro',
  'la pasiva': 'La Pasiva', mcdonalds: "McDonald's", mcdonald: "McDonald's", 'arcos dorados': "McDonald's", 'burger king': 'Burger King', subway: 'Subway', mostaza: 'Mostaza',
  pedidosya: 'PedidosYa', 'pedidos ya': 'PedidosYa', rappi: 'Rappi', 'uber eats': 'Uber Eats', starbucks: 'Starbucks',
  ancap: 'ANCAP', petrobras: 'Petrobras', axion: 'Axion', uber: 'Uber', cabify: 'Cabify', didi: 'DiDi',
  ute: 'UTE', ose: 'OSE', antel: 'Antel', movistar: 'Movistar', claro: 'Claro', farmashop: 'Farmashop', 'san roque': 'San Roque', casmu: 'CASMU',
  netflix: 'Netflix', spotify: 'Spotify', disney: 'Disney+', hbo: 'HBO', youtube: 'YouTube', 'prime video': 'Prime Video',
  mercadolibre: 'Mercado Libre', 'mercado libre': 'Mercado Libre', zara: 'Zara', airbnb: 'Airbnb', booking: 'Booking', latam: 'LATAM', buquebus: 'Buquebus',
};

/** Textos que se agregaron a REGLAS_INICIALES en la versión 4. Los demás que falten los borró la persona: no se vuelven a crear. */
const REGLAS_NUEVAS_V4 = ['mcdonald', 'arcos dorados', 'uber eats'];

/** Reglas precargadas para las categorías que existan con esos nombres. */
function reglasIniciales(categorias: Categoria[]): Regla[] {
  return categorias.flatMap((c) =>
    (REGLAS_INICIALES[c.nombre] ?? []).map((texto) => ({ id: nuevoId(), texto, categoriaId: c.id, ...(ALIAS_INICIALES[texto] && { alias: ALIAS_INICIALES[texto] }) })),
  );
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

// v4: nombres limpios. Las marcas precargadas ganan su nombre y los gastos del banco que siguen con el texto crudo se renombran
db.version(4).upgrade(async (tx) => {
  const reglas = tx.table<Regla>('reglas');
  const actuales = await reglas.toArray();
  // solo a las que no tienen nombre: no se pisa lo que haya cambiado la persona
  await reglas.bulkPut(actuales.filter((r) => !r.alias && ALIAS_INICIALES[normalizar(r.texto)]).map((r) => ({ ...r, alias: ALIAS_INICIALES[normalizar(r.texto)] })));
  const textos = new Set(actuales.map((r) => normalizar(r.texto)));
  await reglas.bulkAdd(reglasIniciales(await tx.table<Categoria>('categorias').toArray()).filter((r) => REGLAS_NUEVAS_V4.includes(r.texto) && !textos.has(r.texto)));

  const vigentes = await reglas.toArray();
  await tx
    .table<Gasto>('gastos')
    .toCollection()
    .modify((gasto) => {
      // un nombre que la limpieza no cambia pudo haberlo escrito la persona: no se toca
      if (gasto.origen !== 'banco' || gasto.notaOriginal !== undefined || limpiarNombre(gasto.nota) === gasto.nota) return;
      const { nota, categoriaId } = aplicarReglas(gasto.nota, gasto.centavos, vigentes);
      gasto.notaOriginal = gasto.nota;
      gasto.nota = nota;
      gasto.categoriaId ??= categoriaId;
    });
});

// v5: hay más colores; las categorías que compartían color pasan a uno libre
db.version(5).upgrade(async (tx) => {
  const tabla = tx.table<Categoria>('categorias');
  await Promise.all(sinColoresRepetidos(await tabla.toArray()).map(({ id, color }) => tabla.update(id, { color })));
});

/** Gastos cuya categoría no existe o nunca se eligió: la bandeja "¿de qué es?". */
export async function sinClasificar(): Promise<Gasto[]> {
  const ids = new Set(await db.categorias.toCollection().primaryKeys());
  return db.gastos.orderBy('fecha').reverse().filter((g) => !g.duplicadoDe && !ids.has(g.categoriaId ?? '')).toArray();
}

/** Los campos de monto de un gasto del que la persona solo puso `parte`. */
const conParte = (gasto: Gasto, parte: Parte) => nombreYMonto(textoOriginal(gasto), totalDe(gasto), gasto.nota, calcularParte(totalDe(gasto), parte));

/**
 * Le pone categoría a un gasto y, si fue compartido, anota solo la `parte` propia. Con `recordar`, guarda
 * su nota como regla y la aplica de paso a los demás gastos sin clasificar que la contengan.
 */
export function clasificar(gasto: Gasto, categoriaId: string, recordar: boolean, parte?: Parte) {
  return db.transaction('rw', db.gastos, db.categorias, db.reglas, async () => {
    const actualizado = Date.now();
    await db.gastos.update(gasto.id, { categoriaId, actualizado, ...(parte && { ...conParte(gasto, parte), editado: true }) });
    if (!recordar) return;
    // el nombre limpio del texto original: si la nota ya es un nombre puesto por otra regla, no aparece en los próximos
    const regla = { id: nuevoId(), texto: limpiarNombre(textoOriginal(gasto)), categoriaId, ...(parte && { parte }) };
    await db.reglas.add(regla);
    const parecidos = (await sinClasificar()).filter((g) => g.id !== gasto.id && contiene(textoOriginal(g), regla.texto));
    await db.gastos.bulkUpdate(parecidos.map((g) => ({ key: g.id, changes: { categoriaId, actualizado, ...(parte && g.origen === 'banco' && !g.editado && conParte(g, parte)) } })));
  });
}

/** Lo que una automatización nueva hace además de buscar el texto. Lo que no se pasa queda como estaba. */
export type CambioDeRegla = Partial<Pick<Regla, 'alias' | 'parte'>> & { categoriaId?: string };

/**
 * Guarda una automatización: "cuando el gasto diga `texto`, hacé esto". Si ya había una con ese texto, le suma lo nuevo.
 * Con `aExistentes`, también la aplica a los gastos ya cargados que digan ese texto: el nombre y la parte, a los del banco
 * que la persona no tocó a mano; la categoría, a los que no tienen o tienen la que les habían puesto las reglas.
 */
export function recordarAutomatizacion(texto: string, cambio: CambioDeRegla, aExistentes: boolean) {
  return db.transaction('rw', db.gastos, db.reglas, async () => {
    const reglas = await db.reglas.toArray();
    const existente = reglas.find((r) => normalizar(r.texto) === normalizar(texto));
    await db.reglas.put({ id: nuevoId(), categoriaId: null, ...existente, ...cambio, texto });
    if (!aExistentes) return;

    const actualizado = Date.now();
    const cambios = (await db.gastos.toArray())
      .filter((g) => contiene(textoOriginal(g), texto))
      .map((g) => {
        const renombra = g.origen === 'banco' && !g.editado;
        const eraAutomatica = !g.categoriaId || g.categoriaId === categoriaPorRegla(textoOriginal(g), reglas);
        return {
          key: g.id,
          changes: {
            ...(renombra && nombreYMonto(textoOriginal(g), totalDe(g), cambio.alias ?? g.nota, cambio.parte ? calcularParte(totalDe(g), cambio.parte) : g.centavos)),
            ...(cambio.categoriaId && eraAutomatica && { categoriaId: cambio.categoriaId }),
            actualizado,
          },
        };
      });
    await db.gastos.bulkUpdate(cambios);
  });
}

/** Borra la categoría con sus subcategorías y sus reglas (las que además cambian el nombre o la parte siguen, sin categoría). Sus gastos quedan sin categoría. */
export function borrarCategoria(id: string) {
  return db.transaction('rw', db.gastos, db.categorias, db.reglas, async () => {
    const ids = [id, ...(await db.categorias.where('padreId').equals(id).primaryKeys())];
    await db.gastos.filter((g) => ids.includes(g.categoriaId ?? '')).modify({ categoriaId: null, actualizado: Date.now() });
    const deLaCategoria = (r: Regla) => ids.includes(r.categoriaId ?? '');
    await db.reglas.filter((r) => deLaCategoria(r) && !r.alias && !r.parte).delete();
    await db.reglas.filter(deLaCategoria).modify({ categoriaId: null });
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
