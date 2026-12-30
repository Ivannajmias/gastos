// Se suma al service worker generado (ver vite.config.ts). La notificación llega sin datos:
// solo avisa que hay algo para categorizar, y al tocarla abre la app.
const TITULO = 'Tenés un gasto sin categoría';
const TEXTO = 'Tocá para decirme de qué es.';

self.addEventListener('push', (evento) => {
  evento.waitUntil(self.registration.showNotification(TITULO, { body: TEXTO, icon: 'icono-192.png', badge: 'icono-192.png', tag: 'sin-categoria' }));
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  evento.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((ventanas) => (ventanas[0] ? ventanas[0].focus() : self.clients.openWindow(self.registration.scope))),
  );
});
