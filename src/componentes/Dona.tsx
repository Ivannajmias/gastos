import type { ReactNode } from 'react';

const RADIO = 80;
const GROSOR = 26;
const LADO = 2 * (RADIO + GROSOR);
const PERIMETRO = 2 * Math.PI * RADIO;
/** Separación entre porciones, en unidades del dibujo. */
const HUECO = 3;

export interface Porcion {
  clave: string;
  nombre: string;
  centavos: number;
  color: string;
}

interface Props {
  porciones: Porcion[];
  elegida: string | null;
  alElegir: (clave: string) => void;
  /** Lo que se muestra en el centro. */
  children: ReactNode;
}

/** Dona de partes de un total. Tocar una porción la elige y atenúa las demás. */
export function Dona({ porciones, elegida, alElegir, children }: Props) {
  const total = porciones.reduce((suma, p) => suma + p.centavos, 0) || 1;
  let inicio = 0;

  return (
    <div className="dona">
      <svg viewBox={`0 0 ${LADO} ${LADO}`} role="img" aria-label="Cómo se dividen tus gastos por categoría">
        <g transform={`rotate(-90 ${LADO / 2} ${LADO / 2})`}>
          {porciones.map((porcion) => {
            const largo = (porcion.centavos / total) * PERIMETRO;
            const visible = Math.max(largo - (porciones.length > 1 ? HUECO : 0), 1);
            const desde = inicio;
            inicio += largo;
            return (
              <circle
                key={porcion.clave}
                cx={LADO / 2}
                cy={LADO / 2}
                r={RADIO}
                fill="none"
                stroke={porcion.color}
                strokeWidth={GROSOR}
                strokeDasharray={`${visible} ${PERIMETRO - visible}`}
                strokeDashoffset={-desde}
                opacity={elegida && elegida !== porcion.clave ? 0.25 : 1}
                onClick={() => alElegir(porcion.clave)}
              >
                <title>{porcion.nombre}</title>
              </circle>
            );
          })}
        </g>
      </svg>
      <div className="dona-centro">{children}</div>
    </div>
  );
}
