import { useEffect, useRef } from 'react';

/** Lo que tarda React en cerrar lo que el botón Atrás pidió cerrar, en milisegundos. Pasado eso, lo que siga abierto recupera su entrada. */
const ESPERA_TRAS_ATRAS = 80;

/** Lo que la pila necesita del historial del navegador. */
export interface Historial {
  /** Cuántas entradas propias hay debajo de la actual. */
  profundidad(): number;
  /** Suma una entrada que recuerda a qué profundidad queda. */
  empujar(profundidad: number): void;
  /** Vuelve atrás esa cantidad de entradas; el navegador avisa cuando llegó. */
  retroceder(pasos: number): void;
}

/**
 * Pila de cosas que el botón Atrás cierra antes de salir de la app: una entrada del historial por cada una.
 * No decide cuándo ajustar el historial: eso lo programa quien la usa.
 */
export function crearPila(historial: Historial) {
  const capas: { alVolver: () => void }[] = [];
  // Un retroceso pedido por la pila llega más tarde, como cualquier otro: hay que reconocerlo
  let retirando = false;

  /** Deja en el historial tantas entradas como capas hay abiertas. */
  function ajustar() {
    if (retirando) return;
    const real = historial.profundidad();
    for (let p = real + 1; p <= capas.length; p++) historial.empujar(p);
    if (capas.length < real) {
      retirando = true;
      historial.retroceder(real - capas.length);
    }
  }

  return {
    ajustar,
    /** Suma una capa arriba de todo. Devuelve cómo quitarla cuando se cierra por otro medio. */
    agregar(alVolver: () => void) {
      const capa = { alVolver };
      capas.push(capa);
      return () => {
        const lugar = capas.indexOf(capa);
        if (lugar >= 0) capas.splice(lugar, 1);
      };
    },
    /** El historial se movió. Si fue la persona, pide cerrar las capas que quedaron sin entrada, de arriba hacia abajo. */
    alMoverse(profundidad: number) {
      if (retirando) {
        retirando = false;
        return ajustar();
      }
      // Una capa puede negarse a cerrar: por eso no se quita acá, se quita sola cuando se cierra
      for (const capa of capas.slice(profundidad).reverse()) capa.alVolver();
      // Con "adelante" se cae en una entrada de algo que ya se cerró
      if (profundidad > capas.length) ajustar();
    },
  };
}

const profundidad = () => (history.state as { capas?: number } | null)?.capas ?? 0;

const pila = crearPila({
  profundidad,
  empujar: (capas) => history.pushState({ capas }, ''),
  retroceder: (pasos) => history.go(-pasos),
});

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    pila.alMoverse(profundidad());
    setTimeout(pila.ajustar, ESPERA_TRAS_ATRAS);
  });
  // Tras recargar la página pueden quedar entradas de capas que ya no existen
  queueMicrotask(pila.ajustar);
}

/**
 * Mientras `activo` sea verdadero, el botón Atrás del celular llama a `alVolver` en lugar de salir de la app.
 * Si `alVolver` no cierra nada (por ejemplo, la persona eligió no salir sin guardar), el próximo Atrás vuelve a llamarlo.
 */
export function useAtras(activo: boolean, alVolver: () => void) {
  const ultimo = useRef(alVolver);
  ultimo.current = alVolver;
  useEffect(() => {
    if (!activo) return;
    const quitar = pila.agregar(() => ultimo.current());
    // En una microtarea: si una hoja se cierra y otra se abre en el mismo paso, el historial no se toca
    queueMicrotask(pila.ajustar);
    return () => {
      quitar();
      queueMicrotask(pila.ajustar);
    };
  }, [activo]);
}
