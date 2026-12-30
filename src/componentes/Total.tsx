import type { ReactNode } from 'react';
import { MONEDAS, type Gasto, type Moneda } from '../db';
import { formatearRedondo } from '../dominio/formato';
import { variacion } from '../dominio/panorama';

const NOMBRE_MONEDA: Record<Moneda, string> = { UYU: 'pesos', USD: 'dólares' };

interface Props {
  rotulo: string;
  total: number;
  anterior: number;
  /** Contra qué se compara, ya redactado: "a esta altura de noviembre", "en 2025". */
  referencia: string;
  moneda: Moneda;
  /** Todos los gastos del período, en cualquier moneda: de acá sale la línea de la otra moneda. */
  gastos: Gasto[];
  alCambiarMoneda: (moneda: Moneda) => void;
  /** El gráfico del período. */
  children: ReactNode;
}

/**
 * Lo primero que se lee: el total del período en una sola moneda, cómo viene contra el anterior y su gráfico.
 * La otra moneda nunca se suma: va aparte, como una línea que cambia toda la pantalla a esa moneda.
 */
export function Total({ rotulo, total, anterior, referencia, moneda, gastos, alCambiarMoneda, children }: Props) {
  const cambio = variacion(total, anterior);
  const sentido = cambio === null || cambio === 0 ? 'igual' : cambio > 0 ? 'sube' : 'baja';
  const otras = MONEDAS.filter((m) => m !== moneda).map((m) => ({ moneda: m, gastos: gastos.filter((g) => g.moneda === m) }));

  return (
    <section className="total-bloque">
      <p className="rotulo">{rotulo}</p>
      <p className="cifra-total numero">{formatearRedondo(total, moneda)}</p>
      <p className={`delta ${sentido}`}>
        {cambio === null && `Sin gastos ${referencia} para comparar`}
        {cambio === 0 && `Igual que ${referencia}`}
        {cambio !== null && cambio > 0 && `▲ ${cambio} % más que ${referencia}`}
        {cambio !== null && cambio < 0 && `▼ ${-cambio} % menos que ${referencia}`}
      </p>
      {children}
      {otras.map(
        (otra) =>
          otra.gastos.length > 0 && (
            <button key={otra.moneda} className="otra-moneda" onClick={() => alCambiarMoneda(otra.moneda)}>
              <span>
                Aparte, en {NOMBRE_MONEDA[otra.moneda]}:{' '}
                <strong className="numero">{formatearRedondo(otra.gastos.reduce((suma, g) => suma + g.centavos, 0), otra.moneda)}</strong> en{' '}
                {otra.gastos.length === 1 ? '1 gasto' : `${otra.gastos.length} gastos`}
              </span>
              <span aria-hidden="true">›</span>
            </button>
          ),
      )}
    </section>
  );
}
