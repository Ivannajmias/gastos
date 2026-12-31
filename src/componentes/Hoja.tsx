import { useEffect, useRef, type ReactNode } from 'react';
import { useAtras } from '../navegacion';

/** Cuánto hay que mover el dedo, en píxeles, para decidir si el gesto es hacia abajo o hacia un costado. */
const UMBRAL_EJE = 10;
/** Cuánto hay que bajar la hoja para que al soltarla se cierre. */
const RECORRIDO_CERRAR = 110;
/** Cuánto hay que arrastrar hacia un costado para pasar al anterior o al siguiente. */
const RECORRIDO_COSTADO = 60;
/** Lo que tarda la hoja en irse o en volver a su lugar, en milisegundos. */
const DURACION = 180;
/** Donde el dedo ya hace otra cosa: escribir o elegir de una lista. */
const SIN_GESTO = 'textarea, select, input[type="range"]';

interface Props {
  alCerrar: () => void;
  /** Si la hoja tiene anterior y siguiente: deslizar a la izquierda pide el siguiente (1), a la derecha el anterior (-1). */
  alDeslizar?: (sentido: -1 | 1) => void;
  children: ReactNode;
}

/** Mira desde donde se tocó hasta la hoja si algo ya está desplazado (hacia abajo) o se desplaza de costado. */
function desplazamiento(desde: Element, hoja: Element) {
  let bajado = false;
  let deCostado = false;
  for (let e: Element | null = desde; e; e = e === hoja ? null : e.parentElement) {
    if (e.scrollTop > 0) bajado = true;
    if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) deCostado = true;
  }
  return { bajado, deCostado };
}

/** Panel que sube desde abajo. Se cierra tocando afuera, arrastrándolo hacia abajo o con el botón Atrás del celular. */
export function Hoja({ alCerrar, alDeslizar, children }: Props) {
  const hoja = useRef<HTMLDivElement>(null);
  // Los gestos se escuchan una sola vez; así siempre llaman a las funciones del último dibujado
  const acciones = useRef({ alCerrar, alDeslizar });
  acciones.current = { alCerrar, alDeslizar };
  // El botón Atrás del celular cierra la hoja igual que tocar afuera
  useAtras(true, alCerrar);

  useEffect(() => {
    const el = hoja.current!;
    let inicio: { x: number; y: number; bajado: boolean; deCostado: boolean } | null = null;
    let eje: 'x' | 'y' | null = null;
    let espera = 0;

    const mover = (px: number, animado: boolean) => {
      el.style.transition = animado ? `transform ${DURACION}ms ease-out` : 'none';
      el.style.transform = px ? `translateY(${px}px)` : '';
    };

    function alTocar(e: TouchEvent) {
      const tocado = e.target as Element;
      inicio = e.touches.length === 1 && !tocado.closest(SIN_GESTO) ? { x: e.touches[0].clientX, y: e.touches[0].clientY, ...desplazamiento(tocado, el) } : null;
      eje = null;
    }

    function alMover(e: TouchEvent) {
      if (!inicio) return;
      const dx = e.touches[0].clientX - inicio.x;
      const dy = e.touches[0].clientY - inicio.y;
      if (!eje) {
        if (Math.abs(dx) < UMBRAL_EJE && Math.abs(dy) < UMBRAL_EJE) return;
        eje = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        // Hacia arriba, o con el contenido ya desplazado, el dedo está recorriendo la hoja
        if (eje === 'y' && (dy < 0 || inicio.bajado)) inicio = null;
        if (eje === 'x' && inicio?.deCostado) inicio = null;
        if (!inicio) return;
      }
      if (eje === 'y') {
        // Sin esto el navegador toma el gesto para recargar la página
        e.preventDefault();
        mover(Math.max(0, dy), false);
      }
    }

    function alSoltar(e: TouchEvent) {
      if (!inicio || !eje) return;
      const dx = e.changedTouches[0].clientX - inicio.x;
      const dy = e.changedTouches[0].clientY - inicio.y;
      const fue = eje;
      inicio = null;
      if (fue === 'x') {
        if (Math.abs(dx) >= RECORRIDO_COSTADO) acciones.current.alDeslizar?.(dx < 0 ? 1 : -1);
        return;
      }
      if (dy < RECORRIDO_CERRAR) return mover(0, true);
      mover(el.offsetHeight, true);
      espera = window.setTimeout(() => {
        acciones.current.alCerrar();
        // Si la hoja sigue (por ejemplo, se eligió no salir sin guardar), vuelve a su lugar
        mover(0, false);
      }, DURACION);
    }

    function alCancelar() {
      if (inicio && eje === 'y') mover(0, true);
      inicio = null;
    }

    el.addEventListener('touchstart', alTocar, { passive: true });
    el.addEventListener('touchmove', alMover, { passive: false });
    el.addEventListener('touchend', alSoltar);
    el.addEventListener('touchcancel', alCancelar);
    return () => {
      clearTimeout(espera);
      el.removeEventListener('touchstart', alTocar);
      el.removeEventListener('touchmove', alMover);
      el.removeEventListener('touchend', alSoltar);
      el.removeEventListener('touchcancel', alCancelar);
    };
  }, []);

  return (
    <div className="fondo" onClick={alCerrar}>
      <div className="hoja" role="dialog" aria-modal="true" ref={hoja} onClick={(e) => e.stopPropagation()}>
        <span className="agarradera" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
