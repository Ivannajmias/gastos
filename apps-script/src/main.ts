// Apps Script asociado a la planilla de cada persona. Lee sus avisos de banco en Gmail,
// los guarda en la planilla y se los entrega a la app. Se compila a un solo archivo (npm run build:script).
import { PREFIJO_CODIGO, PREFIJO_MAIL, PREFIJO_RAPIDO, type AvisoPendiente, type DatosCodigo, type GastoRemoto, type MailParaRevisar, type Pedido, type PedidoRapido, type Respuesta, type RespuestaAvisos } from '../../src/contrato';
import { DOMINIOS, VERSION_PARSERS, parsearMail, type Moneda } from '../../src/parsers/index';
import { cabecera, cuerposDe, type Decodificar, type Parte } from '../../src/parsers/mime';
import { isoUruguay } from '../../src/parsers/texto';
import { convertir, type GastoSplitwise } from '../../src/splitwise';
import { leerRapido } from '../../src/dominio/rapido';
import { aplicarReglas, type ReglaDeTexto } from '../../src/dominio/reglas';
import { clavePublica, pedidoPush } from '../../src/push';
import { rearmarVista } from './vista';

const HOJA_GASTOS = 'Gastos';
const HOJA_REVISAR = 'Revisar';
const HOJA_COPIA = 'Copia';
const COLUMNAS_GASTOS = ['id', 'fecha', 'centavos', 'moneda', 'origen', 'nota', 'actualizado', 'borrado', 'banco', 'medio', 'ultimos4', 'pagado'];
/** `texto` es un extracto del mail, para diagnosticar por qué no se entendió. Queda en la planilla: no viaja a la app. */
const COLUMNAS_REVISAR = ['id', 'fecha', 'banco', 'asunto', 'motivo', 'texto'];
const COLUMNAS_COPIA = ['copia de seguridad de la app (no tocar)'];

/** La primera lectura trae los últimos dos meses; las siguientes, solo lo reciente. */
const DIAS_PRIMERA_LECTURA = 60;
/**
 * Gmail no avisa a un Apps Script cuando llega un mail: se le pregunta seguido. Un minuto es lo mínimo que
 * permite everyMinutes; la pasada sin novedades es una sola consulta a Gmail, para entrar en la cuota diaria.
 */
const MINUTOS_ENTRE_LECTURAS = 1;
/** Splitwise no necesita la misma urgencia y cada lectura recorre la hoja entera. */
const MINUTOS_ENTRE_SPLITWISE = 15;
/** Cuánto antes de la última lectura con novedades arranca la búsqueda: cubre lo que Gmail tarde en indexar un mail. */
const MARGEN_BUSQUEDA_MS = 86_400_000;
/** Ids de Gmail ya resueltos que se recuerdan fuera de las hojas (una propiedad admite 9 KB). */
const IDS_RECORDADOS = 300;
/** Mails "para revisar" que se vuelven a leer por ejecución, para no pasarse de los 6 minutos. */
const MAILS_POR_REINTENTO = 150;
/** Hasta esta cantidad de gastos nuevos, una notificación por cada uno; con más, una sola que los resume. */
const AVISOS_SUELTOS = 3;
/** Tope de gastos que esperan a que el celular pida sus notificaciones. */
const AVISOS_GUARDADOS = 60;
const ESPERA_AVISOS_MS = 10_000;
const MENSAJES_POR_PAGINA = 100;
const MS_POR_SEGUNDO = 1000;
const MS_POR_MINUTO = 60_000;
/** Igual que en la app (dominio/formato.ts), que no se puede importar acá porque usa Intl al cargar. */
const SIMBOLO: Record<Moneda, string> = { UYU: '$', USD: 'US$' };
const SEPARADOR_MILES = '.';
const SEPARADOR_DECIMAL = ',';
const SIN_CENTAVOS = '00';
/** Una celda admite 50.000 caracteres; la copia se guarda en trozos más chicos. */
const TAMANO_TROZO = 40000;
/** Antepuesta a cada trozo: Sheets se come un apóstrofo o un signo igual al principio de una celda. */
const MARCA_TROZO = '|';
const ESPERA_CANDADO_MS = 1000;
const FUNCION_PROGRAMADA = 'leerMailsProgramado';
const FORMATO_TEXTO = '@';
const FORMATO_FECHA = 'yyyy-MM-dd';
const ZONA_HORARIA = 'America/Montevideo';
/** Propiedades donde se guardan las dos claves: la de la app, que puede todo, y la del atajo, que solo agrega. */
const CLAVE_APP = 'token';
const CLAVE_ATAJO = 'claveAtajo';
/** Lo que Siri lee en voz alta cuando no se pudo anotar. */
const ATAJO_SIN_PERMISO = 'No pude anotarlo: la clave del atajo no es la de esta planilla.';
const ATAJO_SIN_MONTO = 'No entendí el monto. No anoté nada, probá de nuevo.';
const ATAJO_OCUPADO = 'La planilla está ocupada. No anoté nada, probá de nuevo en un minuto.';
const SI = 'si';
const API_SPLITWISE = 'https://secure.splitwise.com/api/v3.0';
const GASTOS_POR_PAGINA = 100;
const MS_POR_DIA = 86_400_000;
const HTTP_OK = 200;
/** Respuestas del servicio de notificaciones cuando el celular ya no está suscripto. */
const HTTP_SUSCRIPCION_VENCIDA = [404, 410];

/** Las claves llevan el id del script: al copiar la planilla, la copia arranca sin token ni URL ajenos. */
const clave_ = (nombre: string) => `${nombre}:${ScriptApp.getScriptId()}`;
const propiedades = () => PropertiesService.getScriptProperties();

/** Devuelve la hoja, creándola con encabezado y formato de texto (para que Sheets no convierta fechas ni números). */
function hoja(nombre: string, columnas: string[]): GoogleAppsScript.Spreadsheet.Sheet {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  const existente = libro.getSheetByName(nombre);
  if (existente) {
    // Una hoja creada por una versión anterior del script puede tener menos columnas
    if (existente.getLastColumn() < columnas.length) existente.getRange(1, 1, 1, columnas.length).setValues([columnas]).setFontWeight('bold');
    return existente;
  }
  const nueva = libro.insertSheet(nombre);
  nueva.getRange(1, 1, nueva.getMaxRows(), columnas.length).setNumberFormat(FORMATO_TEXTO);
  nueva.getRange(1, 1, 1, columnas.length).setValues([columnas]).setFontWeight('bold');
  nueva.setFrozenRows(1);
  return nueva;
}

/** Filas de datos como texto, sin el encabezado. */
function filas(nombre: string, columnas: string[]): string[][] {
  return hoja(nombre, columnas).getDataRange().getDisplayValues().slice(1);
}

function agregar(nombre: string, columnas: string[], nuevas: (string | number)[][]) {
  if (!nuevas.length) return;
  const destino = hoja(nombre, columnas);
  // Formato de texto también acá: las filas que se agregan al final no heredan el de la hoja
  destino.getRange(destino.getLastRow() + 1, 1, nuevas.length, columnas.length).setNumberFormat(FORMATO_TEXTO).setValues(nuevas);
}

/** Deja "Gastos" del más nuevo al más viejo. Solo con el candado tomado: cambia las filas de lugar. */
function ordenarGastos() {
  const destino = hoja(HOJA_GASTOS, COLUMNAS_GASTOS);
  const cantidad = destino.getLastRow() - 1;
  if (cantidad < 2) return;
  const por = (columna: string) => ({ column: COLUMNAS_GASTOS.indexOf(columna) + 1, ascending: false });
  // Hasta la última columna usada: si la persona agregó notas al costado, acompañan a su gasto
  destino.getRange(2, 1, cantidad, destino.getLastColumn()).sort([por('fecha'), por('actualizado')]);
}

const decodificar: Decodificar = (datos, charset) => {
  const bytes = typeof datos === 'string' ? Utilities.base64DecodeWebSafe(datos) : (datos as number[]);
  return Utilities.newBlob(bytes).getDataAsString(charset);
};

/** Un gasto recién sumado a la planilla, con lo justo para avisarle a la persona. */
interface Nuevo {
  nota: string;
  centavos: number;
  moneda: Moneda;
}

const aNuevo = (fila: (string | number)[]): Nuevo => ({
  nota: String(fila[COLUMNAS_GASTOS.indexOf('nota')]),
  centavos: Number(fila[COLUMNAS_GASTOS.indexOf('centavos')]),
  moneda: fila[COLUMNAS_GASTOS.indexOf('moneda')] as Moneda,
});

/** Lee una propiedad de las que se cargaron juntas al empezar la ejecución. */
type Guardada = (nombre: string) => string | undefined;

/** La fila que le toca a un mail: en "Gastos", en "Revisar" o en ninguna si no es un movimiento. */
interface Leido {
  gasto?: (string | number)[];
  revisar?: string[];
}

/** Baja un mail de Gmail y lo pasa por el parser de su banco. */
function leerMensaje(idGmail: string): Leido {
  const id = PREFIJO_MAIL + idGmail;
  const mensaje = Gmail!.Users!.Messages!.get('me', idGmail, { format: 'full' });
  const contenido = mensaje.payload as Parte | undefined;
  const asunto = cabecera(contenido, 'Subject');
  const recibido = new Date(Number(mensaje.internalDate));
  const fecha = recibido.toISOString();
  // En hora de Uruguay: un mail de la noche no puede figurar con la fecha del día siguiente
  const dia = isoUruguay(recibido).slice(0, 10);
  try {
    const [cuerpo = '', cuerpoAlternativo] = cuerposDe(contenido, decodificar);
    const resultado = parsearMail({ id, remitente: cabecera(contenido, 'From'), asunto, cuerpo, cuerpoAlternativo, fecha });
    if (resultado.estado === 'ok') {
      const g = resultado.gasto;
      return { gasto: [g.idMensaje, g.fecha.slice(0, 10), g.centavos, g.moneda, 'banco', g.descripcion, Date.now(), '', g.banco, g.medio, g.ultimos4, ''] };
    }
    if (resultado.estado === 'revisar') return { revisar: [id, dia, resultado.banco, asunto, resultado.motivo, resultado.texto] };
    return {};
  } catch (error) {
    // Un mail que rompe la lectura no frena a los demás ni se pierde: queda anotado
    return { revisar: [id, dia, '', asunto, `No se pudo leer: ${error}`, ''] };
  }
}

/**
 * Vuelve a leer los mails que quedaron "para revisar": con los parsers corregidos pueden entenderse.
 * Los que ahora son gastos pasan a "Gastos", los que no son movimientos salen y el resto se queda con su motivo al día.
 * Va de a tandas, retomando donde quedó la anterior. Devuelve cuántos gastos recuperó.
 */
function reintentarRevisar(): number {
  const todas = filas(HOJA_REVISAR, COLUMNAS_REVISAR);
  const desde = Math.min(Number(propiedades().getProperty(clave_('reintentoDesde'))) || 0, todas.length);
  const enGastos = new Set(filas(HOJA_GASTOS, COLUMNAS_GASTOS).map((fila) => fila[0]));
  const quedan = todas.slice(0, desde);
  const gastos: (string | number)[][] = [];
  let hasta = desde;
  for (let leidos = 0; hasta < todas.length && leidos < MAILS_POR_REINTENTO; hasta++) {
    const fila = todas[hasta];
    // Lo que vino de Splitwise no se puede volver a leer desde Gmail
    if (!fila[0].startsWith(PREFIJO_MAIL)) {
      quedan.push(fila);
      continue;
    }
    leidos++;
    let leido: Leido;
    try {
      leido = leerMensaje(fila[0].slice(PREFIJO_MAIL.length));
    } catch {
      // El mail ya no está en Gmail, o Gmail no respondió: la fila se queda como estaba
      quedan.push(fila);
      continue;
    }
    if (leido.revisar) quedan.push(leido.revisar);
    else if (leido.gasto && !enGastos.has(fila[0])) gastos.push(leido.gasto);
  }
  const siguiente = quedan.length;
  quedan.push(...todas.slice(hasta));

  agregar(HOJA_GASTOS, COLUMNAS_GASTOS, gastos);
  if (todas.length) {
    const destino = hoja(HOJA_REVISAR, COLUMNAS_REVISAR);
    destino.getRange(2, 1, todas.length, COLUMNAS_REVISAR.length).clearContent();
    // Las filas de una hoja vieja traen una columna menos
    agregar(HOJA_REVISAR, COLUMNAS_REVISAR, quedan.map((fila) => COLUMNAS_REVISAR.map((_, columna) => fila[columna] ?? '')));
  }
  if (hasta < todas.length) {
    propiedades().setProperty(clave_('reintentoDesde'), String(siguiente));
  } else {
    propiedades().deleteProperty(clave_('reintentoDesde'));
    propiedades().setProperty(clave_('lector'), String(VERSION_PARSERS));
  }
  return gastos.length;
}

/**
 * Busca avisos de los bancos conocidos que todavía no estén en la planilla y los guarda: los que se entienden
 * en "Gastos" y los que no en "Revisar". Si Gmail no trae ningún mail desconocido, termina sin abrir las hojas.
 * Devuelve los gastos que sumó y cuántos recuperó de "Revisar" (siempre que se pida, o sola cuando cambiaron los parsers).
 */
function leerMails(guardada: Guardada, reintentar: boolean): { nuevos: Nuevo[]; recuperados: number } {
  const inicio = Date.now();
  const recuperados = reintentar || guardada('lector') !== String(VERSION_PARSERS) ? reintentarRevisar() : 0;

  // La búsqueda arranca en la última lectura con novedades, con margen: si la lectura automática estuvo frenada, no se pierde nada
  const ultima = Number(guardada('mailsLeidos'));
  const desde = Math.max(ultima ? ultima - MARGEN_BUSQUEDA_MS : 0, inicio - DIAS_PRIMERA_LECTURA * MS_POR_DIA);
  const consulta = `from:(${DOMINIOS.join(' OR ')}) after:${Math.floor(desde / MS_POR_SEGUNDO)}`;
  const listar = (pagina?: string) => Gmail!.Users!.Messages!.list('me', { q: consulta, maxResults: MENSAJES_POR_PAGINA, pageToken: pagina });

  // Gmail lista primero lo más nuevo: si la primera página es toda conocida, no llegó nada
  const recordados = new Set<string>(JSON.parse(guardada('mailsVistos') || '[]'));
  let lista = listar();
  if ((lista.messages ?? []).every(({ id }) => !id || recordados.has(id))) return { nuevos: [], recuperados };

  const vistos = new Set([...filas(HOJA_GASTOS, COLUMNAS_GASTOS), ...filas(HOJA_REVISAR, COLUMNAS_REVISAR)].map((fila) => fila[0]));
  const nuevos: Nuevo[] = [];
  const listados: string[] = [];
  for (;;) {
    const gastos: (string | number)[][] = [];
    const paraRevisar: string[][] = [];
    for (const { id } of lista.messages ?? []) {
      if (!id) continue;
      listados.push(id);
      if (recordados.has(id) || vistos.has(PREFIJO_MAIL + id)) continue;
      vistos.add(PREFIJO_MAIL + id);
      const leido = leerMensaje(id);
      if (leido.gasto) gastos.push(leido.gasto);
      else if (leido.revisar) paraRevisar.push(leido.revisar);
    }
    // Se guarda página por página: si la ejecución se corta por tiempo, la próxima sigue desde ahí
    agregar(HOJA_GASTOS, COLUMNAS_GASTOS, gastos);
    agregar(HOJA_REVISAR, COLUMNAS_REVISAR, paraRevisar);
    nuevos.push(...gastos.map(aNuevo));
    if (!lista.nextPageToken) break;
    lista = listar(lista.nextPageToken);
  }

  // Recién con todas las páginas resueltas se corre el inicio de la búsqueda y se recuerda lo listado
  propiedades().setProperties({ [clave_('mailsLeidos')]: String(inicio), [clave_('mailsVistos')]: JSON.stringify(listados.slice(0, IDS_RECORDADOS)) });
  return { nuevos, recuperados };
}

function pedirSplitwise(ruta: string, clave: string) {
  const respuesta = UrlFetchApp.fetch(API_SPLITWISE + ruta, { headers: { Authorization: `Bearer ${clave}` }, muteHttpExceptions: true });
  if (respuesta.getResponseCode() !== HTTP_OK) throw new Error(`Splitwise respondió ${respuesta.getResponseCode()}`);
  return JSON.parse(respuesta.getContentText());
}

/** Guarda la clave solo si Splitwise la acepta. Con clave vacía, desconecta. */
function conectarSplitwise(clave: string) {
  for (const nombre of ['splitwiseClave', 'splitwiseUsuario', 'splitwiseDesde']) propiedades().deleteProperty(clave_(nombre));
  if (!clave) return;
  const usuario = pedirSplitwise('/get_current_user', clave).user.id;
  propiedades().setProperty(clave_('splitwiseClave'), clave);
  propiedades().setProperty(clave_('splitwiseUsuario'), String(usuario));
}

const splitwiseConectado = () => !!propiedades().getProperty(clave_('splitwiseClave'));

/**
 * Trae de Splitwise lo creado, editado o borrado desde la última lectura y lo refleja en "Gastos":
 * agrega lo nuevo, pisa lo editado y marca como borrado lo que ya no corresponde. Devuelve lo nuevo.
 */
function leerSplitwise(): Nuevo[] {
  const clave = propiedades().getProperty(clave_('splitwiseClave'));
  if (!clave) return [];
  const inicio = new Date();
  const desde = propiedades().getProperty(clave_('splitwiseDesde'));
  const filtro = desde
    ? `updated_after=${encodeURIComponent(desde)}`
    : `dated_after=${encodeURIComponent(new Date(inicio.getTime() - DIAS_PRIMERA_LECTURA * MS_POR_DIA).toISOString())}`;
  const miId = Number(propiedades().getProperty(clave_('splitwiseUsuario')));

  const destino = hoja(HOJA_GASTOS, COLUMNAS_GASTOS);
  const filaDe = new Map(filas(HOJA_GASTOS, COLUMNAS_GASTOS).map((fila, indice) => [fila[0], indice + 2]));
  const revisados = new Set(filas(HOJA_REVISAR, COLUMNAS_REVISAR).map((fila) => fila[0]));
  const nuevos: (string | number)[][] = [];
  const paraRevisar: string[][] = [];

  for (let desplazamiento = 0; ; desplazamiento += GASTOS_POR_PAGINA) {
    const pagina: GastoSplitwise[] = pedirSplitwise(`/get_expenses?limit=${GASTOS_POR_PAGINA}&offset=${desplazamiento}&${filtro}`, clave).expenses ?? [];
    for (const conversion of pagina.map((gasto) => convertir(gasto, miId))) {
      if (conversion.tipo === 'gasto') {
        const g = conversion.gasto;
        const valores = [g.id, g.fecha, g.centavos, g.moneda, g.origen, g.nota, Date.now(), '', 'splitwise', '', '', g.pagado ?? 0];
        const fila = filaDe.get(g.id);
        if (fila) destino.getRange(fila, 1, 1, valores.length).setValues([valores]);
        else nuevos.push(valores);
      } else if (conversion.tipo === 'borrar') {
        const fila = filaDe.get(conversion.id);
        if (fila) destino.getRange(fila, COLUMNAS_GASTOS.indexOf('actualizado') + 1, 1, 2).setValues([[Date.now(), SI]]);
      } else if (conversion.tipo === 'revisar' && !revisados.has(conversion.revisar.id)) {
        const r = conversion.revisar;
        paraRevisar.push([r.id, r.fecha, r.banco, r.asunto, r.motivo, '']);
      }
    }
    if (pagina.length < GASTOS_POR_PAGINA) break;
  }

  agregar(HOJA_GASTOS, COLUMNAS_GASTOS, nuevos);
  agregar(HOJA_REVISAR, COLUMNAS_REVISAR, paraRevisar);
  propiedades().setProperty(clave_('splitwiseDesde'), inicio.toISOString());
  return nuevos.map(aNuevo);
}

/** Quién pide la lectura: el disparador de cada minuto, la app al sincronizar o la persona desde el menú. */
type Origen = 'programado' | 'app' | 'menu';

/**
 * Lee todas las fuentes, de a una ejecución por vez. Devuelve cuántos gastos de banco sumó, cuántos recuperó
 * de "Revisar", todo lo nuevo y, si alguna fuente falló, un aviso; una fuente caída no frena a la otra.
 * Desde el menú además reintenta lo que está en "Revisar"; la pasada programada deja Splitwise para cada tanto.
 */
function leerTodo(origen: Origen): { nuevos: number; recuperados: number; gastos: Nuevo[]; aviso?: string } {
  const candado = LockService.getScriptLock();
  if (!candado.tryLock(ESPERA_CANDADO_MS)) return { nuevos: 0, recuperados: 0, gastos: [] };
  const avisos: string[] = [];
  const gastos: Nuevo[] = [];
  let recuperados = 0;
  try {
    const todas = propiedades().getProperties();
    const guardada: Guardada = (nombre) => todas[clave_(nombre)];
    try {
      const mails = leerMails(guardada, origen === 'menu');
      gastos.push(...mails.nuevos);
      recuperados = mails.recuperados;
    } catch (error) {
      avisos.push(`No pude leer los mails: ${error}`);
    }
    const nuevos = gastos.length;
    // Sin fecha guardada la resta da NaN y la comparación es falsa: se lee
    const splitwiseReciente = Date.now() - Date.parse(guardada('splitwiseDesde') ?? '') < MINUTOS_ENTRE_SPLITWISE * MS_POR_MINUTO;
    if (guardada('splitwiseClave') && !(origen === 'programado' && splitwiseReciente)) {
      try {
        gastos.push(...leerSplitwise());
      } catch (error) {
        avisos.push(`No pude leer Splitwise: ${error}`);
      }
    }
    if (gastos.length || recuperados || origen === 'menu') ordenarGastos();
    return { nuevos, recuperados, gastos, aviso: avisos.join(' ') || undefined };
  } finally {
    candado.releaseLock();
  }
}

/** Clave con la que se firman las notificaciones. Es propia de cada planilla y nunca sale de acá. */
function clavePush(): string {
  const guardada = propiedades().getProperty(clave_('pushClave'));
  if (guardada) return guardada;
  const nueva = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  propiedades().setProperty(clave_('pushClave'), nueva);
  return nueva;
}

const avisosActivos = () => !!propiedades().getProperty(clave_('pushSuscripcion'));

/** Guarda adónde avisarle a la persona; con suscripción vacía, apaga los avisos. */
function configurarAvisos(suscripcion: string, app: string) {
  propiedades().deleteProperty(clave_('pushSuscripcion'));
  if (!/^https:\/\//.test(suscripcion) || !/^https:\/\//.test(app)) return;
  propiedades().setProperty(clave_('pushSuscripcion'), suscripcion);
  propiedades().setProperty(clave_('pushApp'), app);
}

/** Un gasto que espera a que el celular pida su notificación, ya con el nombre, el monto y la categoría de las reglas. */
interface GastoPorAvisar extends Nuevo {
  /** Nombre de la categoría que le pusieron las reglas; null si hay que preguntar. */
  categoria: string | null;
}

/** Corre `tarea` con el candado del script, esperándolo: para cambios cortos sobre lo que comparten dos ejecuciones. */
function conCandado<T>(tarea: () => T): T {
  const candado = LockService.getScriptLock();
  candado.waitLock(ESPERA_AVISOS_MS);
  try {
    return tarea();
  } finally {
    candado.releaseLock();
  }
}

/** "$ 585", "US$ 14,99", "$ 1.250": los centavos solo cuando los hay. */
function monto(centavos: number, moneda: Moneda): string {
  const [entero, decimales] = (Math.abs(centavos) / 100).toFixed(2).split('.');
  const miles = entero.replace(/\B(?=(\d{3})+$)/g, SEPARADOR_MILES);
  return `${centavos < 0 ? '-' : ''}${SIMBOLO[moneda]} ${miles}${decimales === SIN_CENTAVOS ? '' : SEPARADOR_DECIMAL + decimales}`;
}

/**
 * Deja anotado lo nuevo para que el celular lo pida y le manda el aviso de que hay algo.
 * La notificación viaja sin contenido (Apps Script no puede cifrarlo): el texto lo pide el celular al recibirla.
 */
function avisar(nuevos: Nuevo[]) {
  // Primero lo que no cuesta nada: la pasada sin novedades no llega a consultar las propiedades
  if (!nuevos.length) return;
  const suscripcion = propiedades().getProperty(clave_('pushSuscripcion'));
  if (!suscripcion) return;
  let reglas: ReglaDeTexto[] = [];
  let categorias: { id: string; nombre: string }[] = [];
  try {
    ({ reglas = [], categorias = [] } = JSON.parse(leerCopia()));
  } catch {
    // sin copia todavía: todo lo nuevo cuenta como sin categoría
  }
  const porAvisar: GastoPorAvisar[] = nuevos.map(({ nota, centavos, moneda }) => {
    const { categoriaId, ...propio } = aplicarReglas(nota, centavos, reglas);
    return { ...propio, moneda, categoria: categorias.find((c) => c.id === categoriaId)?.nombre ?? null };
  });
  conCandado(() => {
    const pendientes: GastoPorAvisar[] = JSON.parse(propiedades().getProperty(clave_('avisosPendientes')) || '[]');
    propiedades().setProperty(clave_('avisosPendientes'), JSON.stringify([...pendientes, ...porAvisar].slice(-AVISOS_GUARDADOS)));
  });

  const { url, cabeceras } = pedidoPush(suscripcion, clavePush(), propiedades().getProperty(clave_('pushApp')) ?? '', Date.now());
  const respuesta = UrlFetchApp.fetch(url, { method: 'post', headers: cabeceras, muteHttpExceptions: true });
  if (HTTP_SUSCRIPCION_VENCIDA.includes(respuesta.getResponseCode())) propiedades().deleteProperty(clave_('pushSuscripcion'));
}

/**
 * Las notificaciones que el celular todavía no mostró, y las da por entregadas. Pocas van de a una
 * ("Gastaste $ 585 en San Roque"); muchas juntas (el celular estuvo apagado) se resumen en una sola,
 * con pesos y dólares por separado porque no se suman.
 */
function avisosPendientes(): AvisoPendiente[] {
  const pendientes: GastoPorAvisar[] = conCandado(() => {
    const guardados = propiedades().getProperty(clave_('avisosPendientes'));
    propiedades().deleteProperty(clave_('avisosPendientes'));
    return JSON.parse(guardados || '[]');
  });
  if (pendientes.length <= AVISOS_SUELTOS) {
    return pendientes.map((g) => ({
      titulo: `Gastaste ${monto(g.centavos, g.moneda)} en ${g.nota}`,
      cuerpo: g.categoria ? `Lo anoté en ${g.categoria}.` : '¿De qué es? Tocá para decirme.',
    }));
  }
  const totales = (Object.keys(SIMBOLO) as Moneda[])
    .map((moneda) => ({ moneda, centavos: pendientes.reduce((suma, g) => suma + (g.moneda === moneda ? g.centavos : 0), 0) }))
    .filter(({ centavos }) => centavos)
    .map(({ moneda, centavos }) => monto(centavos, moneda));
  const sinCategoria = pendientes.filter((g) => !g.categoria).length;
  return [
    {
      titulo: `Tenés ${pendientes.length} gastos nuevos`,
      cuerpo: `${totales.join(' y ')} en total.${sinCategoria ? ` De ${sinCategoria} no sé la categoría: tocá para decirme.` : ''}`,
    },
  ];
}

/** Lo que corre solo cada minuto: lee lo nuevo y avisa de cada gasto que llegó. */
export function leerProgramado() {
  avisar(leerTodo('programado').gastos);
  rearmarVistaPendiente();
}

/**
 * Rearma las hojas legibles si llegó una copia nueva. Se hace acá y no al recibirla,
 * para que la app no espere y un error de las hojas nunca rompa la sincronización.
 */
function rearmarVistaPendiente() {
  if (!propiedades().getProperty(clave_('vistaPendiente'))) return;
  // Se borra antes de leer: si llega otra copia mientras tanto, vuelve a quedar pendiente
  propiedades().deleteProperty(clave_('vistaPendiente'));
  try {
    rearmarVista(SpreadsheetApp.getActiveSpreadsheet(), leerCopia());
  } catch {
    propiedades().setProperty(clave_('vistaPendiente'), SI);
  }
}

/** Menú Gastos > Rearmar hojas: arma ya mismo Movimientos y Resumen con la última copia. */
export function rearmarHojas() {
  rearmarVista(SpreadsheetApp.getActiveSpreadsheet(), leerCopia());
}

/** La clave secreta guardada con ese nombre; la crea la primera vez. */
function token(nombre = CLAVE_APP): string {
  const guardado = propiedades().getProperty(clave_(nombre));
  if (guardado) return guardado;
  const nuevo = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  propiedades().setProperty(clave_(nombre), nuevo);
  return nuevo;
}

/** Compara sin cortar en la primera diferencia, para no filtrar el token por tiempos de respuesta. */
function tokenValido(recibido: unknown, nombre = CLAVE_APP): boolean {
  const esperado = token(nombre);
  if (typeof recibido !== 'string' || recibido.length !== esperado.length) return false;
  let diferencias = 0;
  for (let i = 0; i < esperado.length; i++) diferencias |= esperado.charCodeAt(i) ^ recibido.charCodeAt(i);
  return diferencias === 0;
}

function guardarCopia(copia: string) {
  const destino = hoja(HOJA_COPIA, COLUMNAS_COPIA);
  const trozos: string[][] = [];
  for (let i = 0; i < copia.length; i += TAMANO_TROZO) trozos.push([MARCA_TROZO + copia.slice(i, i + TAMANO_TROZO)]);
  if (destino.getLastRow() > 1) destino.getRange(2, 1, destino.getLastRow() - 1, 1).clearContent();
  destino.getRange(2, 1, trozos.length, 1).setNumberFormat(FORMATO_TEXTO).setValues(trozos);
}

const leerCopia = () => hoja(HOJA_COPIA, COLUMNAS_COPIA).getDataRange().getValues().slice(1).map((fila) => String(fila[0]).slice(MARCA_TROZO.length)).join('');

function responder(respuesta: Respuesta | RespuestaAvisos) {
  return ContentService.createTextOutput(JSON.stringify(respuesta)).setMimeType(ContentService.MimeType.JSON);
}

/** Anota un gasto mandado por el atajo del iPhone y devuelve la frase que se muestra o lee Siri. */
function anotar(pedido: PedidoRapido): string {
  if (!tokenValido(pedido.clave, CLAVE_ATAJO)) return ATAJO_SIN_PERMISO;
  const gasto = leerRapido(pedido.monto, pedido.detalle);
  if (!gasto) return ATAJO_SIN_MONTO;
  const fecha = Utilities.formatDate(new Date(), ZONA_HORARIA, FORMATO_FECHA);
  try {
    conCandado(() => {
      agregar(HOJA_GASTOS, COLUMNAS_GASTOS, [[PREFIJO_RAPIDO + Utilities.getUuid(), fecha, gasto.centavos, gasto.moneda, 'efectivo', gasto.nota, Date.now(), '', '', '', '', '']]);
      ordenarGastos();
    });
  } catch {
    return ATAJO_OCUPADO;
  }
  return `Anotado: ${monto(gasto.centavos, gasto.moneda)}${gasto.nota ? ` en ${gasto.nota}` : ''}`;
}

/** Lo que la app necesita saber para dibujar la sección Conexiones. */
const estadoConexiones = () => ({ splitwise: splitwiseConectado(), avisos: avisosActivos(), clavePush: clavePublica(clavePush()) });

/** Punto de entrada de la app: valida el token, lee mails nuevos y devuelve lo que la app todavía no tiene. */
export function doPost(evento: GoogleAppsScript.Events.DoPost) {
  let pedido: Pedido | PedidoRapido;
  try {
    pedido = JSON.parse(evento.postData.contents);
  } catch {
    return responder({ ok: false, error: 'pedido' });
  }
  // Va antes que el token de la app: la clave del atajo no abre ninguna otra acción
  if (pedido?.accion === 'anotar') return ContentService.createTextOutput(anotar(pedido));
  if (!tokenValido(pedido?.token)) return responder({ ok: false, error: 'token' });

  // Lo pide el celular al recibir una notificación: tiene que ser rápido, sin leer mails ni hojas
  if (pedido.accion === 'avisos-pendientes') return responder({ ok: true, pendientes: avisosPendientes() });
  if (pedido.accion === 'restaurar') {
    return responder({ ...estadoConexiones(), ok: true, gastos: [], revisar: [], cursor: 0, copia: leerCopia() });
  }
  if (pedido.accion === 'splitwise') {
    try {
      conectarSplitwise(String(pedido.clave ?? '').trim());
    } catch {
      return responder({ ok: false, error: 'splitwise' });
    }
  }
  if (pedido.accion === 'avisos') configurarAvisos(String(pedido.suscripcion ?? ''), String(pedido.app ?? ''));
  if (pedido.copia) {
    guardarCopia(pedido.copia);
    propiedades().setProperty(clave_('vistaPendiente'), SI);
  }

  const { aviso } = leerTodo('app');

  const desde = Number(pedido.desde) || 0;
  const gastos: GastoRemoto[] = filas(HOJA_GASTOS, COLUMNAS_GASTOS)
    .map(([id, fecha, centavos, moneda, origen, nota, actualizado, borrado, banco, medio, , pagado]) => ({
      id,
      fecha,
      centavos: Number(centavos),
      moneda: moneda as GastoRemoto['moneda'],
      origen: origen as GastoRemoto['origen'],
      nota,
      actualizado: Number(actualizado),
      borrado: borrado === SI,
      // En las filas de Splitwise la columna banco dice "splitwise": ahí no hay banco que informar
      banco: origen === 'banco' && banco ? (banco as GastoRemoto['banco']) : undefined,
      medio: medio ? (medio as GastoRemoto['medio']) : undefined,
      pagado: Number(pagado) || undefined,
    }))
    .filter((g) => g.id && g.actualizado > desde);
  const revisar: MailParaRevisar[] = filas(HOJA_REVISAR, COLUMNAS_REVISAR).map(([id, fecha, banco, asunto, motivo]) => ({
    id,
    fecha,
    banco: banco as MailParaRevisar['banco'],
    asunto,
    motivo,
  }));
  const cursor = gastos.reduce((mayor, g) => Math.max(mayor, g.actualizado), desde);
  return responder({ ...estadoConexiones(), ok: true, gastos, revisar, cursor, aviso });
}

/**
 * URL de la web app: la guardada o la que pegue la persona.
 * No se usa ScriptApp.getService().getUrl(): devuelve una dirección de otra implementación, que no responde a pedidos anónimos.
 */
function urlWebApp(): string | null {
  const esValida = (url: string | null): url is string => !!url && /^https:\/\/script\.google\.com\/.+\/exec$/.test(url);
  const guardada = propiedades().getProperty(clave_('url'));
  if (esValida(guardada)) return guardada;

  const ui = SpreadsheetApp.getUi();
  const respuesta = ui.prompt(
    'Falta un paso',
    'Pegá acá la dirección de la aplicación web, la que termina en /exec. Está en Extensiones > Apps Script > Implementar > Administrar implementaciones.',
    ui.ButtonSet.OK_CANCEL,
  );
  const pegada = respuesta.getResponseText().trim();
  if (respuesta.getSelectedButton() !== ui.Button.OK || !esValida(pegada)) return null;
  propiedades().setProperty(clave_('url'), pegada);
  return pegada;
}

/** Muestra el código que se pega en la app para vincularla con esta planilla. */
export function mostrarCodigo(mensaje = '') {
  const url = urlWebApp();
  const ui = SpreadsheetApp.getUi();
  if (!url) return ui.alert('No se pudo armar el código: la URL tiene que empezar con https://script.google.com/ y terminar en /exec.');

  const datos: DatosCodigo = { u: url, t: token() };
  const codigo = PREFIJO_CODIGO + Utilities.base64Encode(JSON.stringify(datos));
  // El código solo tiene letras, números y + / = . : no hay nada que escapar
  const html = `<p style="font-family:sans-serif">${mensaje} Copiá este código y pegalo en la app, en Ajustes.</p>
<textarea id="c" readonly style="width:100%;height:120px">${codigo}</textarea>
<button onclick="document.getElementById('c').select();document.execCommand('copy');this.textContent='Copiado'">Copiar</button>`;
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(420).setHeight(260), 'Código de vinculación');
}

/** Menú Gastos > Ver datos para el atajo: la dirección y la clave que se pegan en Atajos, en el iPhone. */
export function mostrarAtajo() {
  const url = urlWebApp();
  const ui = SpreadsheetApp.getUi();
  if (!url) return ui.alert('Falta la dirección de la aplicación web: tiene que empezar con https://script.google.com/ y terminar en /exec.');
  const campo = (titulo: string, valor: string) => `<p>${titulo}</p><textarea readonly onclick="this.select()" style="width:100%;height:60px">${valor}</textarea>`;
  // La URL ya se validó y la clave solo tiene letras y números: no hay nada que escapar
  const html = `<div style="font-family:sans-serif">${campo('Dirección', url)}${campo('Clave del atajo', token(CLAVE_ATAJO))}<p>Esta clave solo sirve para agregar gastos, no para verlos. Igual, no la compartas.</p></div>`;
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(420).setHeight(330), 'Datos para el atajo');
}

/** Menú Gastos > Configurar: crea las hojas, el token y la lectura automática, y muestra el código. */
export function configurar() {
  hoja(HOJA_GASTOS, COLUMNAS_GASTOS);
  hoja(HOJA_REVISAR, COLUMNAS_REVISAR);
  hoja(HOJA_COPIA, COLUMNAS_COPIA);
  token();
  for (const programada of ScriptApp.getProjectTriggers()) {
    if (programada.getHandlerFunction() === FUNCION_PROGRAMADA) ScriptApp.deleteTrigger(programada);
  }
  ScriptApp.newTrigger(FUNCION_PROGRAMADA).timeBased().everyMinutes(MINUTOS_ENTRE_LECTURAS).create();
  const { nuevos, recuperados } = leerTodo('menu');
  mostrarCodigo(`Listo: encontré ${nuevos + recuperados} gastos en tus mails.`);
}

export function leerAhora() {
  const { nuevos, recuperados, aviso } = leerTodo('menu');
  SpreadsheetApp.getUi().alert(`Encontré ${nuevos} gastos nuevos en tus mails y recuperé ${recuperados} de los que estaban para revisar. ${aviso ?? ''}`);
}

export function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Gastos')
    .addItem('Configurar', 'configurar')
    .addItem('Leer mails ahora', 'leerAhora')
    .addItem('Rearmar hojas', 'rearmarHojas')
    .addItem('Ver código de vinculación', 'mostrarCodigo')
    .addItem('Ver datos para el atajo', 'mostrarAtajo')
    .addToUi();
}
