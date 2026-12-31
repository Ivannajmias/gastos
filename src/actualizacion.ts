import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

/** Cada cuánto, como mucho, se le pregunta al servidor si hay una versión nueva al volver a la app, en milisegundos. */
const ENTRE_BUSQUEDAS = 60_000;
/** Con una hoja abierta, recargar haría perder lo que la persona está haciendo. */
const HOJA_ABIERTA = '.fondo';
/** Lo mismo si quedó el cursor en un campo: puede haber texto a medio escribir. */
const CAMPOS = 'input, textarea, select';

let registro: ServiceWorkerRegistration | undefined;
let ultimaBusqueda = Date.now();
let hayNueva = false;
const oyentes = new Set<() => void>();

/** Cambia a la versión nueva y recarga la página. Los gastos guardados en el celular no se tocan. */
export const actualizar = registerSW({
  immediate: true,
  onRegisteredSW: (_, encontrado) => {
    registro = encontrado;
  },
  // La versión nueva ya está descargada y espera: no reemplaza a la que está en uso hasta que se le pida
  onNeedRefresh: () => {
    hayNueva = true;
    oyentes.forEach((avisar) => avisar());
    actualizarSiNoMolesta();
  },
});

/** Recarga sola únicamente si la app está en segundo plano y no hay nada a medio hacer. */
function actualizarSiNoMolesta() {
  const ocupada = !!document.querySelector(HOJA_ABIERTA) || !!document.activeElement?.matches(CAMPOS);
  if (hayNueva && document.visibilityState === 'hidden' && !ocupada) actualizar();
}

/**
 * Pregunta al servidor si hay una versión nueva. Si la hay, se descarga y aparece el aviso.
 * Devuelve si encontró una, o `null` si no se pudo preguntar (sin conexión o sin service worker).
 */
export async function buscarActualizacion(): Promise<boolean | null> {
  ultimaBusqueda = Date.now();
  try {
    if (!registro) return null;
    await registro.update();
    return hayNueva || !!registro.installing || !!registro.waiting;
  } catch {
    return null;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    actualizarSiNoMolesta();
    if (document.visibilityState === 'visible' && Date.now() - ultimaBusqueda > ENTRE_BUSQUEDAS) buscarActualizacion();
  });
}

/** Avisa a quien escucha cada vez que aparece una versión nueva. */
function escuchar(avisar: () => void) {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
}

/** Verdadero cuando hay una versión nueva descargada, lista para usarse. */
export const useVersionNueva = () => useSyncExternalStore(escuchar, () => hayNueva);
