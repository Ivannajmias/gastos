// Suscribe este celular a las notificaciones que manda la planilla cuando llega un gasto sin categoría.

const SIN_SOPORTE =
  'Este celular no permite notificaciones acá. En iPhone hay que abrir la app desde el ícono de la pantalla de inicio, no desde Safari.';
const SIN_PERMISO = 'Las notificaciones están bloqueadas. Permitilas para esta app en los ajustes del celular y probá de nuevo.';

/** El trabajador de servicio que recibe las notificaciones; solo existe en la app publicada. */
async function registro(): Promise<ServiceWorkerRegistration> {
  const actual = 'PushManager' in window ? await navigator.serviceWorker?.getRegistration() : undefined;
  if (!actual) throw new Error(SIN_SOPORTE);
  return actual;
}

const deBase64Url = (texto: string) => Uint8Array.from(atob(texto.replace(/-/g, '+').replace(/_/g, '/')), (letra) => letra.charCodeAt(0));

/** Pide permiso y devuelve la dirección adonde la planilla tiene que mandar las notificaciones de este celular. */
export async function suscribir(clavePublica: string): Promise<string> {
  const destino = await registro();
  if ((await Notification.requestPermission()) !== 'granted') throw new Error(SIN_PERMISO);
  // Una suscripción hecha con otra clave (otra planilla) no sirve: se descarta
  await (await destino.pushManager.getSubscription())?.unsubscribe();
  return (await destino.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64Url(clavePublica) })).endpoint;
}

export async function desuscribir() {
  const actual = await navigator.serviceWorker?.getRegistration();
  await (await actual?.pushManager?.getSubscription())?.unsubscribe();
}

/** Número sobre el ícono de la app con los gastos que esperan categoría, donde el sistema lo permite. */
export function mostrarPendientes(cantidad: number) {
  const conGlobo = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  (cantidad ? conGlobo.setAppBadge?.(cantidad) : conGlobo.clearAppBadge?.())?.catch(() => {});
}
