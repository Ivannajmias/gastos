import { describe, expect, it, vi } from 'vitest';
import { crearPila } from './navegacion';

/** Historial de mentira: los retrocesos quedan pendientes hasta `llegar()`, como en el navegador. */
function armar() {
  let actual = 0;
  let pendiente = 0;
  const pila = crearPila({
    profundidad: () => actual,
    empujar: (p) => (actual = p),
    retroceder: (pasos) => (pendiente += pasos),
  });
  return {
    pila,
    profundidad: () => actual,
    /** El navegador termina el retroceso que pidió la pila. */
    llegar() {
      actual -= pendiente;
      pendiente = 0;
      pila.alMoverse(actual);
    },
    /** La persona toca Atrás. */
    atras() {
      actual -= 1;
      pila.alMoverse(actual);
    },
  };
}

describe('botón Atrás', () => {
  it('Atrás cierra solo la capa de más arriba', () => {
    const h = armar();
    const pestana = vi.fn();
    const hoja = vi.fn();
    h.pila.agregar(pestana);
    h.pila.agregar(hoja);
    h.pila.ajustar();
    expect(h.profundidad()).toBe(2);
    h.atras();
    expect(hoja).toHaveBeenCalledOnce();
    expect(pestana).not.toHaveBeenCalled();
  });

  it('una capa cerrada por otro medio retira su entrada sin cerrar nada más', () => {
    const h = armar();
    const pestana = vi.fn();
    h.pila.agregar(pestana);
    const quitar = h.pila.agregar(vi.fn());
    h.pila.ajustar();
    quitar();
    h.pila.ajustar();
    h.llegar();
    expect(h.profundidad()).toBe(1);
    expect(pestana).not.toHaveBeenCalled();
  });

  it('si la capa no se cierra, recupera su entrada y el próximo Atrás vuelve a preguntar', () => {
    const h = armar();
    const hoja = vi.fn();
    h.pila.agregar(hoja);
    h.pila.ajustar();
    h.atras();
    h.pila.ajustar();
    expect(h.profundidad()).toBe(1);
    h.atras();
    expect(hoja).toHaveBeenCalledTimes(2);
  });

  it('montar, desmontar y volver a montar deja una sola entrada', () => {
    const h = armar();
    h.pila.agregar(vi.fn())();
    h.pila.agregar(vi.fn());
    h.pila.ajustar();
    expect(h.profundidad()).toBe(1);
  });

  it('una hoja que reemplaza a otra no toca el historial', () => {
    const h = armar();
    const quitar = h.pila.agregar(vi.fn());
    h.pila.ajustar();
    quitar();
    const segunda = vi.fn();
    h.pila.agregar(segunda);
    h.pila.ajustar();
    expect(h.profundidad()).toBe(1);
    h.atras();
    expect(segunda).toHaveBeenCalledOnce();
  });

  it('sin capas, Atrás no encuentra nada que cerrar y la app sale', () => {
    const h = armar();
    h.pila.ajustar();
    expect(h.profundidad()).toBe(0);
  });

  it('lo que cambia mientras se retira una entrada se ajusta al llegar', () => {
    const h = armar();
    const quitar = h.pila.agregar(vi.fn());
    h.pila.ajustar();
    quitar();
    h.pila.ajustar();
    const nueva = vi.fn();
    h.pila.agregar(nueva);
    h.pila.ajustar();
    h.llegar();
    expect(h.profundidad()).toBe(1);
    expect(nueva).not.toHaveBeenCalled();
  });
});
