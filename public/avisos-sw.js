// Se suma al service worker generado (ver vite.config.ts). La notificación llega sin datos: al recibirla
// se le pide a la planilla de la persona qué mostrar ("Gastaste $ 585 en San Roque"). Al tocarla abre la app.

// Mismos nombres que en src/sincronizar.ts, que es quien deja ahí la URL y el token de la planilla.
const CACHE_VINCULO = 'gastos-vinculo';
const CLAVE_VINCULO = 'vinculo';
const ACCION_PENDIENTES = 'avisos-pendientes';
/** El navegador le da poco tiempo a un aviso: si la planilla tarda más, sale el texto genérico. */
const ESPERA_MS = 15000;
const ICONO = 'icono-192.png';
// Siempre hay que mostrar algo: un aviso sin notificación hace que el navegador muestre una suya y puede quitar el permiso.
const GENERICO = { titulo: 'Tenés gastos nuevos', cuerpo: 'Tocá para verlos.' };
const ETIQUETA_GENERICA = 'gastos';

/** Las notificaciones que la planilla tiene para mostrar. Vacío si no hay vínculo, red o respuesta a tiempo. */
async function pendientes() {
  try {
    const guardado = await (await caches.open(CACHE_VINCULO)).match(CLAVE_VINCULO);
    if (!guardado) return [];
    const { url, token } = await guardado.json();
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
    // POST sin cabeceras propias: es un pedido simple y Apps Script no necesita preflight
    const respuesta = await fetch(url, { method: 'POST', body: JSON.stringify({ token, accion: ACCION_PENDIENTES }), signal: corte.signal });
    const datos = await respuesta.json();
    clearTimeout(reloj);
    return Array.isArray(datos.pendientes) ? datos.pendientes : [];
  } catch {
    return [];
  }
}

/** Muestra una notificación por cada aviso pendiente, o la genérica si no se pudo saber cuáles son. */
async function mostrar() {
  const avisos = await pendientes();
  const opciones = { icon: ICONO, badge: ICONO };
  if (!avisos.length) return self.registration.showNotification(GENERICO.titulo, { ...opciones, body: GENERICO.cuerpo, tag: ETIQUETA_GENERICA });
  return Promise.all(avisos.map(({ titulo, cuerpo }) => self.registration.showNotification(String(titulo), { ...opciones, body: String(cuerpo) })));
}

self.addEventListener('push', (evento) => evento.waitUntil(mostrar()));

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  evento.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((ventanas) => (ventanas[0] ? ventanas[0].focus() : self.clients.openWindow(self.registration.scope))),
  );
});
