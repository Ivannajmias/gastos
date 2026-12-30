import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { MONEDAS, db, type Gasto } from '../db';
import { formatearRedondo, hoy, mesDe, nombreMesCorto } from '../dominio/formato';
import { Hoja } from './Hoja';

const MESES_DEL_ANIO = 12;

interface Props {
  /** Mes que se está viendo ("AAAA-MM"). */
  mes: string;
  /** Si se está viendo el año entero. */
  anual: boolean;
  /** Cuáles gastos cuentan (los unidos a su gemelo de Splitwise no). */
  visible: (gasto: Gasto) => boolean;
  alElegirMes: (mes: string) => void;
  alElegirAnio: (anio: string) => void;
  alCerrar: () => void;
}

/** Hoja para elegir qué mirar: un mes o el año entero. Cada mes muestra cuánto fue, para elegir sabiendo. */
export function SelectorPeriodo({ mes, anual, visible, alElegirMes, alElegirAnio, alCerrar }: Props) {
  const [anio, setAnio] = useState(Number(mes.slice(0, 4)));
  const gastos = useLiveQuery(() => db.gastos.where('fecha').startsWith(`${anio}-`).filter(visible).toArray(), [anio]) ?? [];
  const actual = mesDe(hoy());

  // Los totales van en una sola moneda: pesos, salvo que ese año solo haya dólares
  const moneda = MONEDAS.find((m) => gastos.some((g) => g.moneda === m)) ?? MONEDAS[0];
  const totales: number[] = new Array(MESES_DEL_ANIO).fill(0);
  for (const g of gastos) if (g.moneda === moneda) totales[Number(g.fecha.slice(5, 7)) - 1] += g.centavos;
  const mayor = Math.max(...totales);
  const delAnio = totales.reduce((suma, t) => suma + t, 0);

  const esElUltimo = String(anio) >= actual.slice(0, 4);

  return (
    <Hoja alCerrar={alCerrar} alDeslizar={(sentido) => (sentido < 0 || !esElUltimo) && setAnio(anio + sentido)}>
      <div className="selector-periodo">
        <div className="selector-anio">
          <button className="redondo" aria-label="Año anterior" onClick={() => setAnio(anio - 1)}>
            ‹
          </button>
          <h2>{anio}</h2>
          <button className="redondo" aria-label="Año siguiente" disabled={esElUltimo} onClick={() => setAnio(anio + 1)}>
            ›
          </button>
        </div>

        <button className="todo-el-anio" aria-pressed={anual && mes.startsWith(String(anio))} onClick={() => alElegirAnio(String(anio))}>
          <span>
            <strong>Todo {anio}</strong>
            <small>Resumen del año</small>
          </span>
          <span className="numero">{delAnio ? formatearRedondo(delAnio, moneda) : '—'}</span>
        </button>

        <ul className="grilla-meses">
          {totales.map((total, indice) => {
            const esteMes = `${anio}-${String(indice + 1).padStart(2, '0')}`;
            return (
              <li key={esteMes}>
                <button aria-pressed={!anual && esteMes === mes} disabled={esteMes > actual} onClick={() => alElegirMes(esteMes)}>
                  <span className="capital">{nombreMesCorto(esteMes)}</span>
                  <small className="numero">{total ? formatearRedondo(total, moneda) : '—'}</small>
                  <span className="medidor">{total > 0 && <span style={{ width: `${(total / mayor) * 100}%` }} />}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Hoja>
  );
}
