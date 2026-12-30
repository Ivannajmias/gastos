import type { Categoria } from '../db';
import { EMOJI_GENERICO, arbol } from '../dominio/categorias';
import { conColor } from './Icono';

interface Props {
  valor: string | null;
  categorias: Categoria[];
  alCambiar: (id: string | null) => void;
}

/** Elegir categoría tocando: una fila de categorías y, si la elegida tiene, otra de subcategorías. */
export function ChipsCategoria({ valor, categorias, alCambiar }: Props) {
  const ramas = arbol(categorias);
  const raizId = categorias.find((c) => c.id === valor)?.padreId ?? valor;
  const rama = ramas.find((r) => r.categoria.id === raizId);

  return (
    <div className="grupo-chips">
      <div className="chips" role="group" aria-label="Categoría">
        {ramas.map(({ categoria }) => (
          <button
            type="button"
            key={categoria.id}
            className="chip"
            style={conColor(categoria.color ?? 0)}
            aria-pressed={categoria.id === raizId}
            onClick={() => alCambiar(categoria.id === raizId ? null : categoria.id)}
          >
            {categoria.emoji || EMOJI_GENERICO} {categoria.nombre}
          </button>
        ))}
      </div>
      {rama && rama.hijos.length > 0 && (
        <div className="chips" role="group" aria-label={`Subcategoría de ${rama.categoria.nombre}`}>
          {rama.hijos.map((hijo) => (
            <button
              type="button"
              key={hijo.id}
              className="chip chico"
              style={conColor(rama.categoria.color ?? 0)}
              aria-pressed={hijo.id === valor}
              onClick={() => alCambiar(hijo.id === valor ? rama.categoria.id : hijo.id)}
            >
              {hijo.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
