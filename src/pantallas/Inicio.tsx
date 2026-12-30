import { useState } from 'react';
import { Reparto } from '../componentes/Reparto';
import { Ritmo } from '../componentes/Ritmo';
import { MONEDAS, type Categoria, type Gasto, type Moneda } from '../db';
import { aspecto } from '../dominio/categorias';
import { formatearRedondo, hoy, moverMes, nombreDia, nombreMesCorto } from '../dominio/formato';
import { mayoresCambios, panorama, promedioDiario, proyeccion, variacion, type FilaPanorama } from '../dominio/panorama';

interface Props {
  gastos: Gasto[];
  previos: Gasto[];
  categorias: Categoria[];
  mes: string;
  /** Abre la lista de movimientos filtrada por esa categoría. */
  alVerCategoria: (filtro: string) => void;
}

/** Inicio: cuánto gastaste, en qué se fue, cómo venís contra el mes anterior y día a día. */
export function Inicio({ gastos, previos, categorias, mes, alVerCategoria }: Props) {
  const [monedaElegida, setMonedaElegida] = useState<Moneda | null>(null);

  const conGastos = MONEDAS.filter((m) => gastos.some((g) => g.moneda === m));
  const moneda = conGastos.find((m) => m === monedaElegida) ?? conGastos[0];
  if (!moneda) {
    return (
      <div className="vacio">
        <p className="vacio-emoji">🌱</p>
        <p>Todavía no hay gastos en {nombreMesCorto(mes)}.</p>
        <p>Tocá + para cargar el primero.</p>
      </div>
    );
  }

  const p = panorama(gastos, previos, categorias, moneda, mes, hoy());
  const monto = (centavos: number) => formatearRedondo(centavos, moneda);
  const mesPrevio = nombreMesCorto(moverMes(mes, -1));
  const referencia = p.corte ? `a esta altura de ${mesPrevio}` : `en ${mesPrevio}`;
  const cambio = variacion(p.total, p.anterior);
  const aspectoDe = (fila: FilaPanorama) => aspecto(fila.clave || null, categorias);

  const mayorDia = Math.max(...p.dias);
  const diaMasCaro = p.dias.indexOf(mayorDia);
  const fechaDe = (indice: number) => `${mes}-${String(indice + 1).padStart(2, '0')}`;
  const { suba, baja } = mayoresCambios(p.categorias);
  const cierre = proyeccion(p);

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
        <small>Gastaste en {nombreMesCorto(mes)}</small>
        <p className="total">{monto(p.total)}</p>
        <p className="comparacion">
          {cambio === null && `Sin gastos ${referencia} para comparar`}
          {cambio === 0 && `Igual que ${referencia}`}
          {cambio !== null && cambio > 0 && `▲ ${cambio} % más que ${referencia}`}
          {cambio !== null && cambio < 0 && `▼ ${-cambio} % menos que ${referencia}`}
        </p>
      </section>

      <Reparto
        filas={p.categorias}
        total={p.total}
        cantidad={p.cantidad}
        categorias={categorias}
        monto={monto}
        anterior={p.anterior > 0 ? mesPrevio : null}
        alVerCategoria={alVerCategoria}
      />

      <section className="tarjeta bloque">
        <h2>¿Cómo venís?</h2>
        <Ritmo actual={p.dias} anterior={p.diasAnteriores} corte={p.corte} nombreActual={nombreMesCorto(mes)} nombreAnterior={mesPrevio} monto={monto} />
      </section>

      <section className="tarjeta bloque">
        <h2>Para tener en cuenta</h2>
        <ul className="hallazgos">
          {suba && p.anterior > 0 && (
            <li>
              <span aria-hidden="true">📈</span>
              <span>
                <strong>{aspectoDe(suba).nombre}</strong> es lo que más subió: {monto(suba.centavos - suba.anterior)} más que {referencia}.
              </span>
            </li>
          )}
          {baja && (
            <li>
              <span aria-hidden="true">📉</span>
              <span>
                En <strong>{aspectoDe(baja).nombre}</strong> gastaste {monto(baja.anterior - baja.centavos)} menos que {referencia}.
              </span>
            </li>
          )}
          <li>
            <span aria-hidden="true">💸</span>
            <span>
              Tu día más caro fue el {nombreDia(fechaDe(diaMasCaro))}: <strong>{monto(mayorDia)}</strong>.
            </span>
          </li>
          <li>
            <span aria-hidden="true">🗓️</span>
            <span>
              {p.corte ? 'Venís gastando' : 'Gastaste'} <strong>{monto(promedioDiario(p))}</strong> por día en promedio.
            </span>
          </li>
          {cierre !== null && (
            <li>
              <span aria-hidden="true">🔮</span>
              <span>
                A este ritmo cerrás el mes en unos <strong>{monto(cierre)}</strong>.
              </span>
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
