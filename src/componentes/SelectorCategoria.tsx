import type { Categoria } from '../db';
import { FILTRO_SIN_CATEGORIA, SIN_CATEGORIA, arbol } from '../dominio/categorias';

interface Props {
  valor: string | null;
  categorias: Categoria[];
  /** Texto de la opción sin categoría elegida. */
  vacio: string;
  etiqueta: string;
  /** Agrega la opción "Sin categoría", para filtrar. */
  conSinCategoria?: boolean;
  alCambiar: (id: string | null) => void;
}

/** Desplegable de categorías con sus subcategorías sangradas. */
export function SelectorCategoria({ valor, categorias, vacio, etiqueta, conSinCategoria, alCambiar }: Props) {
  return (
    <select aria-label={etiqueta} value={valor ?? ''} onChange={(e) => alCambiar(e.target.value || null)}>
      <option value="">{vacio}</option>
      {conSinCategoria && <option value={FILTRO_SIN_CATEGORIA}>{SIN_CATEGORIA}</option>}
      {arbol(categorias).flatMap(({ categoria, hijos }) => [
        <option key={categoria.id} value={categoria.id}>
          {categoria.nombre}
        </option>,
        ...hijos.map((hijo) => (
          <option key={hijo.id} value={hijo.id}>
            {`\u2003${hijo.nombre}`}
          </option>
        )),
      ])}
    </select>
  );
}
