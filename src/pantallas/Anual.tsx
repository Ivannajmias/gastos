import { useState } from 'react';
import { Reparto } from '../componentes/Reparto';
import { MONEDAS, type Categoria, type Gasto, type Moneda } from '../db';
import { aspecto } from '../dominio/categorias';
import { formatearRedondo, hoy, nombreDia, nombreMesCorto } from '../dominio/formato';
import { mayoresCambios, panoramaAnual, variacion } from '../dominio/panorama';

interface Props {
  gastos: Gasto[];
  previos: Gasto[];
  categorias: Categoria[];
  anio: string;
  alVerCategoria: (filtro: string) => void;
  /** Abre ese mes ("AAAA-MM") en la vista mensual. */
  alVerMes: (mes: string) => void;
}

/** Resumen del año: total, comparación con el año anterior, mes a mes, reparto por categoría y hallazgos. */
export function Anual({ gastos, previos, categorias, anio, alVerCategoria, alVerMes }: Props) {
  const [monedaElegida, setMonedaElegida] = useState<Moneda | null>(null);
  const conGastos = MONEDAS.filter((m) => gastos.some((g) => g.moneda === m));
  const moneda = conGastos.find((m) => m === monedaElegida) ?? conGastos[0];
  if (!moneda) {
    return (
      <div className="vacio">
        <p className="vacio-emoji">🌱</p>
        <p>Todavía no hay gastos en {anio}.</p>
        <p>Tocá + para cargar el primero.</p>
      </div>
    );
  }

  const p = panoramaAnual(gastos, previos, categorias, moneda, anio, hoy());
  const monto = (centavos: number) => formatearRedondo(centavos, moneda);
  const anioPrevio = String(Number(anio) - 1);
  const referencia = p.enCurso ? `a esta altura de ${anioPrevio}` : `en ${anioPrevio}`;
  const cambio = variacion(p.total, p.anterior);
  const mesDe = (indice: number) => `${anio}-${String(indice + 1).padStart(2, '0')}`;
  const mayorMes = Math.max(...p.meses);
  const { suba, baja } = mayoresCambios(p.categorias);
  const principal = p.categorias[0];

  return (
    <>
      {conGastos.length > 1 && (
        <div className="segmentos centrado" role="group" aria-label="Moneda">
          {conGastos.map((m) => (
            <button key={m} aria-pressed={m === moneda} onClick={() => setMonedaElegida(m)}>
              {m === 'UYU' ? 'Pesos' : 'Dólares'}
            </button>
          ))}
        </div>
      )}

      <section className="heroe">
        <small>Gastaste en {anio}</small>
        <p className="total">{monto(p.total)}</p>
        <p className="comparacion">
          {cambio === null && `Sin gastos ${referencia} para comparar`}
          {cambio === 0 && `Igual que ${referencia}`}
          {cambio !== null && cambio > 0 && `▲ ${cambio} % más que ${referencia}`}
          {cambio !== null && cambio < 0 && `▼ ${-cambio} % menos que ${referencia}`}
        </p>
      </section>

      <section className="tarjeta bloque">
        <h2>Mes a mes</h2>
        <ul className="meses">
          {p.meses.map((centavos, indice) => (
            <li key={indice}>
              <button className="renglon-mes" disabled={!centavos} onClick={() => alVerMes(mesDe(indice))}>
                <span className="capital">{nombreMesCorto(mesDe(indice))}</span>
                <span className="medidor">{centavos > 0 && <span style={{ width: `${(centavos / mayorMes) * 100}%` }} />}</span>
                <span className="numero">{centavos ? monto(centavos) : '—'}</span>
              </button>
            </li>
          ))}
        </ul>
        <small className="ayuda">Tocá un mes para verlo en detalle.</small>
      </section>

      <Reparto
        filas={p.categorias}
        total={p.total}
        cantidad={p.cantidad}
        categorias={categorias}
        monto={monto}
        anterior={p.anterior > 0 ? anioPrevio : null}
        alVerCategoria={alVerCategoria}
      />

      <section className="tarjeta bloque">
        <h2>Para tener en cuenta</h2>
        <ul className="hallazgos">
          <li>
            <span aria-hidden="true">🗓️</span>
            <span>
              {p.enCurso ? 'Venís gastando' : 'Gastaste'} <strong>{monto(p.promedioMensual)}</strong> por mes en promedio.
            </span>
          </li>
          <li>
            <span aria-hidden="true">🔥</span>
            <span>
              Tu mes más caro fue <strong>{nombreMesCorto(mesDe(p.meses.indexOf(mayorMes)))}</strong>: {monto(mayorMes)}.
            </span>
          </li>
          {principal && (
            <li>
              <span aria-hidden="true">{aspecto(principal.clave || null, categorias).emoji}</span>
              <span>
                Lo que más pesa es <strong>{aspecto(principal.clave || null, categorias).nombre}</strong>: {monto(principal.centavos)}, unos{' '}
                {monto(Math.round(principal.centavos / p.mesesContados))} por mes.
              </span>
            </li>
          )}
          {suba && p.anterior > 0 && (
            <li>
              <span aria-hidden="true">📈</span>
              <span>
                <strong>{aspecto(suba.clave || null, categorias).nombre}</strong> es lo que más subió: {monto(suba.centavos - suba.anterior)} más que {referencia}.
              </span>
            </li>
          )}
          {baja && (
            <li>
              <span aria-hidden="true">📉</span>
              <span>
                En <strong>{aspecto(baja.clave || null, categorias).nombre}</strong> gastaste {monto(baja.anterior - baja.centavos)} menos que {referencia}.
              </span>
            </li>
          )}
          {p.mayor && (
            <li>
              <span aria-hidden="true">💸</span>
              <span>
                Tu gasto más grande: <strong>{monto(p.mayor.centavos)}</strong>
                {p.mayor.nota && ` en ${p.mayor.nota}`}, el {nombreDia(p.mayor.fecha)}.
              </span>
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
