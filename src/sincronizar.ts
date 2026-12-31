import type { MailParaRevisar, Pedido, Respuesta } from './contrato';
import { borrarGastos, cargarRespaldo, db } from './db';
import { armarRespaldo, leerRespaldo, type Respaldo } from './dominio/respaldo';
import { fusionar, leerCodigo, type Vinculo } from './dominio/sincronizacion';

const CLAVE_VINCULO = 'vinculo';
/** El service worker no puede leer localStorage: el vínculo se le deja también en esta caché (ver public/avisos-sw.js). */
const CACHE_VINCULO = 'gastos-vinculo';
const CLAVE_CURSOR = 'cursor';
const CLAVE_ESTADO = 'estadoSincronizacion';
/** Se prende con cualquier cambio local: indica que hay que subir una copia nueva. */
const CLAVE_COPIA_PENDIENTE = 'copiaPendiente';

export interface EstadoSincronizacion {
  /** Milisegundos de la última sincronización que salió bien. */
  ultima: number | null;
  revisar: MailParaRevisar[];
  aviso: string;
  splitwise: boolean;
  /** Si la planilla tiene adónde mandar notificaciones. */
  avisos: boolean;
  /** Clave pública de la planilla, necesaria para suscribir el celular a las notificaciones. */
  clavePush: string;
}

const ESTADO_INICIAL: EstadoSincronizacion = { ultima: null, revisar: [], aviso: '', splitwise: false, avisos: false, clavePush: '' };

for (const tabla of [db.gastos, db.categorias, db.reglas]) {
  const marcar = () => localStorage.setItem(CLAVE_COPIA_PENDIENTE, '1');
  tabla.hook('creating', marcar);
  tabla.hook('updating', marcar);
  tabla.hook('deleting', marcar);
}

export function vinculo(): Vinculo | null {
  const guardado = localStorage.getItem(CLAVE_VINCULO);
  return guardado ? JSON.parse(guardado) : null;
}

/** Deja el vínculo (o lo saca, con null) donde el service worker lo encuentra para pedir el texto de las notificaciones. */
async function compartirVinculo(destino: Vinculo | null) {
  try {
    const cache = await caches.open(CACHE_VINCULO);
    await (destino ? cache.put(CLAVE_VINCULO, new Response(JSON.stringify(destino))) : cache.delete(CLAVE_VINCULO));
  } catch {
    // sin Cache API las notificaciones salen igual, con un texto genérico
  }
}

export function estadoGuardado(): EstadoSincronizacion {
  const guardado = localStorage.getItem(CLAVE_ESTADO);
  return guardado ? { ...ESTADO_INICIAL, ...JSON.parse(guardado) } : ESTADO_INICIAL;
}

/** POST de texto plano, sin cabeceras propias: es un "pedido simple" y Apps Script no necesita preflight. */
const ERRORES: Record<Extract<Respuesta, { ok: false }>['error'], string> = {
  token: 'Tu planilla no reconoció el código. Volvé a vincular la app desde Ajustes.',
  pedido: 'Tu planilla no entendió el pedido. Puede que tenga una versión vieja del script.',
  splitwise: 'Splitwise no aceptó esa clave. Copiala de nuevo, completa.',
};

async function pedir(destino: Vinculo, pedido: Omit<Pedido, 'token'>): Promise<Extract<Respuesta, { ok: true }>> {
  let respuesta: Respuesta;
  try {
    const cuerpo: Pedido = { ...pedido, token: destino.token };
    respuesta = await (await fetch(destino.url, { method: 'POST', body: JSON.stringify(cuerpo) })).json();
  } catch {
    throw new Error('No pude conectarme con tu planilla. Revisá la conexión y probá de nuevo.');
  }
  if (!respuesta.ok) throw new Error(ERRORES[respuesta.error]);
  return respuesta;
}

/** Trae los gastos nuevos de la planilla, los guarda y, si hubo cambios locales, sube una copia de seguridad. */
export async function sincronizar(destino = vinculo(), cambio: Partial<Pedido> = {}): Promise<EstadoSincronizacion> {
  if (!destino) return estadoGuardado();
  const subeCopia = localStorage.getItem(CLAVE_COPIA_PENDIENTE) !== null;
  // Se apaga antes de armar la copia: un cambio hecho mientras viaja el pedido la vuelve a prender
  localStorage.removeItem(CLAVE_COPIA_PENDIENTE);
  const copia = subeCopia ? JSON.stringify(armarRespaldo(await db.gastos.toArray(), await db.categorias.toArray(), await db.reglas.toArray())) : undefined;
  const desde = Number(localStorage.getItem(CLAVE_CURSOR)) || 0;
  const respuesta = await pedir(destino, { accion: 'sincronizar', ...cambio, desde, copia }).catch((error) => {
    if (subeCopia) localStorage.setItem(CLAVE_COPIA_PENDIENTE, '1');
    throw error;
  });

  await db.transaction('rw', db.gastos, db.reglas, async () => {
    const locales = new Map((await db.gastos.bulkGet(respuesta.gastos.map((g) => g.id))).flatMap((g) => (g ? [[g.id, g] as const] : [])));
    const { poner, borrar } = fusionar(respuesta.gastos, locales, await db.reglas.toArray());
    await db.gastos.bulkPut(poner);
    await borrarGastos(borrar);
  });

  localStorage.setItem(CLAVE_CURSOR, String(respuesta.cursor));
  void compartirVinculo(destino);
  const estado: EstadoSincronizacion = { ultima: Date.now(), revisar: respuesta.revisar, aviso: respuesta.aviso ?? '', splitwise: respuesta.splitwise, avisos: respuesta.avisos, clavePush: respuesta.clavePush };
  localStorage.setItem(CLAVE_ESTADO, JSON.stringify(estado));
  return estado;
}

/** Guarda el vínculo solo si la planilla responde bien al código. En un celular sin gastos, recupera la copia guardada. */
export async function vincular(codigo: string): Promise<EstadoSincronizacion> {
  const destino = leerCodigo(codigo);
  localStorage.removeItem(CLAVE_CURSOR);
  // Celular nuevo: primero se baja la copia de la planilla, para que la primera sincronización no la pise con una app vacía
  if ((await db.gastos.count()) === 0) {
    const { copia } = await pedir(destino, { accion: 'restaurar' });
    if (copia) await cargarRespaldo(leerRespaldo(copia));
  }
  const estado = await sincronizar(destino);
  localStorage.setItem(CLAVE_VINCULO, JSON.stringify(destino));
  return estado;
}

/**
 * Conecta Splitwise (o lo desconecta, con clave vacía). La clave viaja una vez a la planilla
 * de la persona y queda guardada allá: en el celular no se guarda.
 */
export const conectarSplitwise = (clave: string) => sincronizar(vinculo(), { accion: 'splitwise', clave });

/** Le dice a la planilla adónde mandar las notificaciones de este celular; con suscripción vacía, las apaga. */
export const configurarAvisos = (suscripcion: string) => sincronizar(vinculo(), { accion: 'avisos', suscripcion, app: location.origin + location.pathname });

export function desvincular() {
  for (const guardada of [CLAVE_VINCULO, CLAVE_CURSOR, CLAVE_ESTADO]) localStorage.removeItem(guardada);
  void compartirVinculo(null);
}

/** Carga una copia bajada de la planilla y vuelve a pedir todo, para que lo más nuevo de la planilla le gane a la copia. */
export async function restaurar(copia: Respaldo): Promise<EstadoSincronizacion> {
  await cargarRespaldo(copia);
  localStorage.removeItem(CLAVE_CURSOR);
  return sincronizar();
}

/** Baja la última copia de seguridad guardada en la planilla; null si todavía no hay ninguna. */
export async function copiaDeLaPlanilla(): Promise<Respaldo | null> {
  const destino = vinculo();
  if (!destino) return null;
  const { copia } = await pedir(destino, { accion: 'restaurar' });
  return copia ? leerRespaldo(copia) : null;
}
