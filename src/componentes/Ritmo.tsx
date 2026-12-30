import { useState, type PointerEvent } from 'react';

const ANCHO = 320;
const ALTO = 150;
const MARGEN = 8;

interface Props {
  /** Gasto de cada día del mes en curso; el índice 0 es el día 1. */
  actual: number[];
  anterior: number[];
  /** Último día con datos del mes en curso; null = mes completo. */
  corte: number | null;
  nombreActual: string;
  nombreAnterior: string;
  monto: (centavos: number) => string;
}

const acumular = (dias: number[]) => dias.reduce<number[]>((suma, d) => [...suma, (suma.at(-1) ?? 0) + d], []);

/** Gasto acumulado día a día, este mes contra el anterior. Tocar o pasar el dedo muestra un día. */
export function Ritmo({ actual, anterior, corte, nombreActual, nombreAnterior, monto }: Props) {
  const [elegido, setElegido] = useState<number | null>(null);
  const acumulado = acumular(actual).slice(0, corte ?? actual.length);
  const previo = acumular(anterior);
  const dias = Math.max(actual.length, anterior.length);
  const techo = Math.max(acumulado.at(-1) ?? 0, previo.at(-1) ?? 0) || 1;

  const x = (indice: number) => MARGEN + (indice / (dias - 1)) * (ANCHO - 2 * MARGEN);
  const y = (centavos: number) => ALTO - MARGEN - (centavos / techo) * (ALTO - 2 * MARGEN);
  const linea = (valores: number[]) => valores.map((v, i) => `${x(i)},${y(v)}`).join(' ');

  const dia = Math.min(elegido ?? acumulado.length - 1, acumulado.length - 1);
  const previoAlDia = previo[Math.min(dia, previo.length - 1)] ?? 0;

  function elegir(evento: PointerEvent<SVGSVGElement>) {
    const caja = evento.currentTarget.getBoundingClientRect();
    const proporcion = (evento.clientX - caja.left) / caja.width;
    setElegido(Math.max(0, Math.min(acumulado.length - 1, Math.round(proporcion * (dias - 1)))));
  }

  return (
    <>
      <p className="ayuda">
        Al día {dia + 1} llevabas <strong>{monto(acumulado[dia])}</strong>
        {previo.at(-1) ? ` · en ${nombreAnterior}, ${monto(previoAlDia)}` : ''}
      </p>
      <svg
        className="ritmo"
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        role="img"
        aria-label={`Gasto acumulado de ${nombreActual} comparado con ${nombreAnterior}`}
        onPointerDown={elegir}
        onPointerMove={elegir}
        onPointerLeave={() => setElegido(null)}
      >
        <line className="ritmo-base" x1={MARGEN} x2={ANCHO - MARGEN} y1={ALTO - MARGEN} y2={ALTO - MARGEN} />
        <line className="ritmo-guia" x1={x(dia)} x2={x(dia)} y1={MARGEN} y2={ALTO - MARGEN} />
        <polygon className="ritmo-area" points={`${x(0)},${y(0)} ${linea(acumulado)} ${x(acumulado.length - 1)},${y(0)}`} />
        {previo.at(-1) ? <polyline className="ritmo-anterior" points={linea(previo)} /> : null}
        <polyline className="ritmo-actual" points={linea(acumulado)} />
        {previo.at(-1) ? <circle className="ritmo-punto anterior" cx={x(Math.min(dia, previo.length - 1))} cy={y(previoAlDia)} r="4" /> : null}
        <circle className="ritmo-punto" cx={x(dia)} cy={y(acumulado[dia])} r="5" />
      </svg>
      <div className="eje" aria-hidden="true">
        <span>1</span>
        <span>{Math.round(dias / 2)}</span>
        <span>{dias}</span>
      </div>
      <div className="leyenda">
        <span className="actual">{nombreActual}</span>
        {previo.at(-1) ? <span className="anterior">{nombreAnterior}</span> : null}
      </div>
    </>
  );
}
