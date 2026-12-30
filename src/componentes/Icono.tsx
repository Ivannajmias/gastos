import type { CSSProperties } from 'react';
import type { Aspecto } from '../dominio/categorias';

/** Color de una categoría como variable CSS; gris si no tiene. */
export const colorDe = (color: number | null) => (color === null ? 'var(--gris)' : `var(--serie-${color})`);

/** Variable --color para que el CSS pinte con el color de la categoría. */
export const conColor = (color: number | null) => ({ '--color': colorDe(color) }) as CSSProperties;

/** Emoji de la categoría sobre un círculo de su color. */
export function Icono({ aspecto }: { aspecto: Pick<Aspecto, 'emoji' | 'color'> }) {
  return (
    <span className="icono" style={conColor(aspecto.color)} aria-hidden="true">
      {aspecto.emoji}
    </span>
  );
}
