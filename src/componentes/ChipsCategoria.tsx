import { Fragment } from 'react';
import type { Categoria } from '../db';
import { EMOJI_GENERICO, arbol } from '../dominio/categorias';
import { conColor } from './Icono';

interface Props {
  valor: string | null;
  categorias: Categoria[];
  alCambiar: (id: string | null) => void;
}

/**
 * Elegir categoría tocando. Las subcategorías se abren pegadas a la categoría elegida, no al final de la lista.
 * Tocar la categoría que ya está elegida no la saca: muchas veces la eligió la app sola y el toque es para confirmarla.
 */
export function ChipsCategoria({ valor, categorias, alCambiar }: Props) {
  const raizId = categorias.find((c) => c.id === valor)?.padreId ?? valor;

  return (
    <div className="chips" role="group" aria-label="Categoría">
      {arbol(categorias).map(({ categoria, hijos }) => (
        <Fragment key={categoria.id}>
          <button
            type="button"
            className="chip"
            style={conColor(categoria.color ?? 0)}
            aria-pressed={categoria.id === raizId}
            onClick={() => categoria.id !== raizId && alCambiar(categoria.id)}
          >
            {categoria.emoji || EMOJI_GENERICO} {categoria.nombre}
          </button>
          {categoria.id === raizId && hijos.length > 0 && (
            <div className="chips subchips" role="group" aria-label={`Subcategoría de ${categoria.nombre}`} style={conColor(categoria.color ?? 0)}>
              {hijos.map((hijo) => (
                <button
                  type="button"
                  key={hijo.id}
                  className="chip chico"
                  aria-pressed={hijo.id === valor}
                  onClick={() => alCambiar(hijo.id === valor ? categoria.id : hijo.id)}
                >
                  {hijo.nombre}
                </button>
              ))}
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}
