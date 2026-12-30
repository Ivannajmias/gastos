// Apps Script asociado a la planilla de cada persona. Lee sus avisos de banco en Gmail,
// los guarda en la planilla y se los entrega a la app. Se compila a un solo archivo (npm run build:script).
import { PREFIJO_CODIGO, PREFIJO_MAIL, type DatosCodigo, type GastoRemoto, type MailParaRevisar, type Pedido, type Respuesta } from '../../src/contrato';
import { DOMINIOS, parsearMail } from '../../src/parsers/index';
import { cabecera, cuerpoDe, type Decodificar, type Parte } from '../../src/parsers/mime';
import { convertir, type GastoSplitwise } from '../../src/splitwise';
import { categoriaPorRegla, type ReglaDeTexto } from '../../src/dominio/reglas';
import { clavePublica, pedidoPush } from '../../src/push';

const HOJA_GASTOS = 'Gastos';
const HOJA_REVISAR = 'Revisar';
const HOJA_COPIA = 'Copia';
const COLUMNAS_GASTOS = ['id', 'fecha', 'centavos', 'moneda', 'origen', 'nota', 'actualizado', 'borrado', 'banco', 'medio', 'ultimos4', 'pagado'];
const COLUMNAS_REVISAR = ['id', 'fecha', 'banco', 'asunto', 'motivo'];
const COLUMNAS_COPIA = ['copia de seguridad de la app (no tocar)'];

/** La primera lectura trae los últimos dos meses; las siguientes, solo lo reciente. */
const DIAS_PRIMERA_LECTURA = 60;
const DIAS_LECTURA_HABITUAL = 3;
const MINUTOS_ENTRE_LECTURAS = 30;
const MENSAJES_POR_PAGINA = 100;
/** Una celda admite 50.000 caracteres; la copia se guarda en trozos más chicos. */
const TAMANO_TROZO = 40000;
/** Antepuesta a cada trozo: Sheets se come un apóstrofo o un signo igual al principio de una celda. */
const MARCA_TROZO = '|';
const ESPERA_CANDADO_MS = 1000;
const FUNCION_PROGRAMADA = 'leerMailsProgramado';
const FORMATO_TEXTO = '@';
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
  if (existente) return existente;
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

const decodificar: Decodificar = (datos, charset) => {
  const bytes = typeof datos === 'string' ? Utilities.base64DecodeWebSafe(datos) : (datos as number[]);
  return Utilities.newBlob(bytes).getDataAsString(charset);
};

/**
 * Busca avisos de los bancos conocidos que todavía no estén en la planilla y los guarda:
 * los que se entienden en "Gastos" y los que no en "Revisar". Devuelve la nota de cada gasto que sumó.
 */
function leerMails(): string[] {
  {
    const vistos = new Set([...filas(HOJA_GASTOS, COLUMNAS_GASTOS), ...filas(HOJA_REVISAR, COLUMNAS_REVISAR)].map((fila) => fila[0]));
    // La ventana cubre desde la última lectura que terminó bien, con margen: si la lectura automática estuvo frenada, no se pierde nada
    const ultima = Number(propiedades().getProperty(clave_('mailsLeidos')));
    const inicio = Date.now();
    const dias = ultima ? Math.min(DIAS_PRIMERA_LECTURA, Math.ceil((inicio - ultima) / MS_POR_DIA) + DIAS_LECTURA_HABITUAL) : DIAS_PRIMERA_LECTURA;
    const notas: string[] = [];
    const consulta = `from:(${DOMINIOS.join(' OR ')}) newer_than:${dias}d`;
    let pagina: string | undefined;

    do {
      const gastos: (string | number)[][] = [];
      const paraRevisar: string[][] = [];
      const lista = Gmail!.Users!.Messages!.list('me', { q: consulta, maxResults: MENSAJES_POR_PAGINA, pageToken: pagina });
      for (const { id } of lista.messages ?? []) {
        if (!id || vistos.has(PREFIJO_MAIL + id)) continue;
        vistos.add(PREFIJO_MAIL + id);
        const mensaje = Gmail!.Users!.Messages!.get('me', id, { format: 'full' });
        const contenido = mensaje.payload as Parte | undefined;
        let resultado: ReturnType<typeof parsearMail>;
        try {
          resultado = parsearMail({
            id: PREFIJO_MAIL + id,
            remitente: cabecera(contenido, 'From'),
            asunto: cabecera(contenido, 'Subject'),
            cuerpo: cuerpoDe(contenido, decodificar),
            fecha: new Date(Number(mensaje.internalDate)).toISOString(),
          });
        } catch (error) {
          // Un mail que rompe la lectura no frena a los demás ni se pierde: queda anotado
          paraRevisar.push([PREFIJO_MAIL + id, '', '', cabecera(contenido, 'Subject'), `No se pudo leer: ${error}`]);
          continue;
        }
        if (resultado.estado === 'ok') {
          const g = resultado.gasto;
          gastos.push([g.idMensaje, g.fecha.slice(0, 10), g.centavos, g.moneda, 'banco', g.descripcion, Date.now(), '', g.banco, g.medio, g.ultimos4, '']);
        } else if (resultado.estado === 'revisar') {
          const fecha = new Date(Number(mensaje.internalDate)).toISOString().slice(0, 10);
          paraRevisar.push([resultado.idMensaje, fecha, resultado.banco, resultado.asunto, resultado.motivo]);
        }
      }
      // Se guarda página por página: si la ejecución se corta por tiempo, la próxima sigue desde ahí
      agregar(HOJA_GASTOS, COLUMNAS_GASTOS, gastos);
      agregar(HOJA_REVISAR, COLUMNAS_REVISAR, paraRevisar);
      notas.push(...gastos.map((gasto) => String(gasto[COLUMNAS_GASTOS.indexOf('nota')])));
      pagina = lista.nextPageToken ?? undefined;
    } while (pagina);

    propiedades().setProperty(clave_('mailsLeidos'), String(inicio));
    return notas;
  }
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
 * agrega lo nuevo, pisa lo editado y marca como borrado lo que ya no corresponde. Devuelve las notas de lo nuevo.
 */
function leerSplitwise(): string[] {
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
        paraRevisar.push([r.id, r.fecha, r.banco, r.asunto, r.motivo]);
      }
    }
    if (pagina.length < GASTOS_POR_PAGINA) break;
  }

  agregar(HOJA_GASTOS, COLUMNAS_GASTOS, nuevos);
  agregar(HOJA_REVISAR, COLUMNAS_REVISAR, paraRevisar);
  propiedades().setProperty(clave_('splitwiseDesde'), inicio.toISOString());
  return nuevos.map((gasto) => String(gasto[COLUMNAS_GASTOS.indexOf('nota')]));
}

/**
 * Lee todas las fuentes, de a una ejecución por vez. Devuelve cuántos gastos de banco sumó,
 * las notas de todo lo nuevo y, si alguna fuente falló, un aviso; una fuente caída no frena a la otra.
 */
function leerTodo(): { nuevos: number; notas: string[]; aviso?: string } {
  const candado = LockService.getScriptLock();
  if (!candado.tryLock(ESPERA_CANDADO_MS)) return { nuevos: 0, notas: [] };
  const avisos: string[] = [];
  const notas: string[] = [];
  let nuevos = 0;
  try {
    try {
      notas.push(...leerMails());
      nuevos = notas.length;
    } catch (error) {
      avisos.push(`No pude leer los mails: ${error}`);
    }
    try {
      notas.push(...leerSplitwise());
    } catch (error) {
      avisos.push(`No pude leer Splitwise: ${error}`);
    }
  } finally {
    candado.releaseLock();
  }
  return { nuevos, notas, aviso: avisos.join(' ') || undefined };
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

/**
 * Manda una notificación al celular si entre lo nuevo hay algún gasto que las reglas de la persona
 * (las de su última copia) no saben categorizar. La notificación no lleva datos del gasto.
 */
function avisarSinCategoria(notas: string[]) {
  const suscripcion = propiedades().getProperty(clave_('pushSuscripcion'));
  if (!suscripcion || !notas.length) return;
  let reglas: ReglaDeTexto[] = [];
  try {
    reglas = JSON.parse(leerCopia()).reglas ?? [];
  } catch {
    // sin copia todavía: todo lo nuevo cuenta como sin categoría
  }
  if (notas.every((nota) => categoriaPorRegla(nota, reglas))) return;

  const { url, cabeceras } = pedidoPush(suscripcion, clavePush(), propiedades().getProperty(clave_('pushApp')) ?? '', Date.now());
  const respuesta = UrlFetchApp.fetch(url, { method: 'post', headers: cabeceras, muteHttpExceptions: true });
  if (HTTP_SUSCRIPCION_VENCIDA.includes(respuesta.getResponseCode())) propiedades().deleteProperty(clave_('pushSuscripcion'));
}

/** Lo que corre solo cada media hora: lee lo nuevo y avisa si hace falta. */
export function leerProgramado() {
  avisarSinCategoria(leerTodo().notas);
}

function token(): string {
  const guardado = propiedades().getProperty(clave_('token'));
  if (guardado) return guardado;
  const nuevo = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  propiedades().setProperty(clave_('token'), nuevo);
  return nuevo;
}

/** Compara sin cortar en la primera diferencia, para no filtrar el token por tiempos de respuesta. */
function tokenValido(recibido: unknown): boolean {
  const esperado = token();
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

function responder(respuesta: Respuesta) {
  return ContentService.createTextOutput(JSON.stringify(respuesta)).setMimeType(ContentService.MimeType.JSON);
}

/** Lo que la app necesita saber para dibujar la sección Conexiones. */
const estadoConexiones = () => ({ splitwise: splitwiseConectado(), avisos: avisosActivos(), clavePush: clavePublica(clavePush()) });

/** Punto de entrada de la app: valida el token, lee mails nuevos y devuelve lo que la app todavía no tiene. */
export function doPost(evento: GoogleAppsScript.Events.DoPost) {
  let pedido: Pedido;
  try {
    pedido = JSON.parse(evento.postData.contents);
  } catch {
    return responder({ ok: false, error: 'pedido' });
  }
  if (!tokenValido(pedido?.token)) return responder({ ok: false, error: 'token' });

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
  if (pedido.copia) guardarCopia(pedido.copia);

  const { aviso } = leerTodo();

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
  const { nuevos } = leerTodo();
  mostrarCodigo(`Listo: encontré ${nuevos} gastos en tus mails.`);
}

export function leerAhora() {
  const { nuevos, aviso } = leerTodo();
  SpreadsheetApp.getUi().alert(`Encontré ${nuevos} gastos nuevos en tus mails. ${aviso ?? ''}`);
}

export function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Gastos')
    .addItem('Configurar', 'configurar')
    .addItem('Leer mails ahora', 'leerAhora')
    .addItem('Ver código de vinculación', 'mostrarCodigo')
    .addToUi();
}
