import { useState, type ReactNode } from 'react';
import { BarrasAnio, Cambios, Evolucion } from '../componentes/Anio';
import { Reparto } from '../componentes/Reparto';
import { Total } from '../componentes/Total';
import { MONEDAS, type Categoria, type Gasto, type Moneda } from '../db';
import { aspecto } from '../dominio/categorias';
import { formatearRedondo, hoy, nombreDia, nombreMesCorto } from '../dominio/formato';
import { panoramaAnual } from '../dominio/panorama';

interface Props {
  gastos: Gasto[];
  previos: Gasto[];
  categorias: Categoria[];
  anio: string;
  /** La fila que invita a resolver pendientes; va debajo del total. */
  invitacion: ReactNode;
  alVerCategoria: (filtro: string) => void;
  /** Abre ese mes ("AAAA-MM") en la vista mensual. */
  alVerMes: (mes: string) => void;
}

/** Resumen del año: el total y sus doce meses, qué cambió contra el año anterior, en qué se fue y cómo se movió cada categoría. */
export function Anual({ gastos, previos, categorias, anio, invitacion, alVerCategoria, alVerMes }: Props) {
  const [monedaElegida, setMonedaElegida] = useState<Moneda | null>(null);
  const conGastos = MONEDAS.filter((m) => gastos.some((g) => g.moneda === m));
  const moneda = conGastos.find((m) => m === monedaElegida) ?? conGastos[0];
  if (!moneda) {
    return (
      <>
        <div className="vacio">
          <p className="vacio-emoji">🌱</p>
          <p>Todavía no hay gastos en {anio}.</p>
          <p>Tocá + para cargar el primero.</p>
        </div>
        {invitacion}
      </>
    );
  }

  const p = panoramaAnual(gastos, previos, categorias, moneda, anio, hoy());
  const monto = (centavos: number) => formatearRedondo(centavos, moneda);
  const anioPrevio = String(Number(anio) - 1);
  const referencia = p.enCurso ? `a esta altura de ${anioPrevio}` : `en ${anioPrevio}`;
  const mayorMes = Math.max(...p.meses);
  const principal = p.categorias[0];
  const mesDe = (indice: number) => `${anio}-${String(indice + 1).padStart(2, '0')}`;

  return (
    <>
      <Total
        rotulo={`Gastaste en ${anio}`}
        total={p.total}
        anterior={p.anterior}
        referencia={referencia}
        moneda={moneda}
        gastos={gastos}
        alCambiarMoneda={setMonedaElegida}
      >
        <BarrasAnio key={moneda} anio={anio} meses={p.meses} promedio={p.promedioMensual} monto={monto} alVerMes={alVerMes} />
      </Total>

      {invitacion}

      {p.cambios.length > 0 && (
        <section className="seccion">
          <h2>¿Qué cambió contra {anioPrevio}?</h2>
          {p.enCurso && <p className="ayuda">Comparado con {anioPrevio} hasta la misma fecha.</p>}
          <Cambios cambios={p.cambios} categorias={categorias} monto={monto} />
        </section>
      )}

      <Reparto
        key={moneda}
        filas={p.categorias}
        gastos={gastos.filter((g) => g.moneda === moneda)}
        total={p.total}
        categorias={categorias}
        monto={monto}
        anterior={p.anterior > 0 ? anioPrevio : null}
        alVerCategoria={alVerCategoria}
      />

      <section className="seccion">
        <h2>¿Cómo se movió cada cosa?</h2>
        <Evolucion anio={anio} evolucion={p.evolucion} total={p.total} categorias={categorias} monto={monto} />
      </section>

      <section className="seccion secundaria">
        <h3>Momentos del año</h3>
        <ul className="datos">
          <li>
            <small>Tu mes más caro</small>
            <strong className="capital">{nombreMesCorto(mesDe(p.meses.indexOf(mayorMes)))}</strong>
            <small>{monto(mayorMes)}</small>
          </li>
          {principal && (
            <li>
              <small>Lo que más pesa</small>
              <strong>
                {aspecto(principal.clave || null, categorias).emoji} {aspecto(principal.clave || null, categorias).nombre}
              </strong>
              <small>Unos {monto(Math.round(principal.centavos / p.mesesContados))} por mes</small>
            </li>
          )}
          {p.mayor && (
            <li className="ancho">
              <small>Tu gasto más grande</small>
              <strong>
                {monto(p.mayor.centavos)}
                {p.mayor.nota && ` en ${p.mayor.nota}`}
              </strong>
              <small className="capital">{nombreDia(p.mayor.fecha)}</small>
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
