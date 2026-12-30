import { useState, type ReactNode } from 'react';
import { Reparto } from '../componentes/Reparto';
import { Ritmo } from '../componentes/Ritmo';
import { Total } from '../componentes/Total';
import { MONEDAS, type Categoria, type Gasto, type Moneda } from '../db';
import { aspecto } from '../dominio/categorias';
import { formatearRedondo, hoy, moverMes, nombreDia, nombreMesCorto } from '../dominio/formato';
import { mayoresCambios, panorama, promedioDiario, proyeccion, type FilaPanorama } from '../dominio/panorama';

interface Props {
  gastos: Gasto[];
  previos: Gasto[];
  categorias: Categoria[];
  mes: string;
  /** La fila que invita a resolver pendientes; va debajo del total, nunca arriba. */
  invitacion: ReactNode;
  /** Abre la lista de movimientos filtrada por esa categoría. */
  alVerCategoria: (filtro: string) => void;
}

/** Inicio del mes: cuánto gastaste y cómo venís, en qué se fue, y al final los datos sueltos. */
export function Inicio({ gastos, previos, categorias, mes, invitacion, alVerCategoria }: Props) {
  const [monedaElegida, setMonedaElegida] = useState<Moneda | null>(null);
  const conGastos = MONEDAS.filter((m) => gastos.some((g) => g.moneda === m));
  const moneda = conGastos.find((m) => m === monedaElegida) ?? conGastos[0];
  if (!moneda) {
    return (
      <>
        <div className="vacio">
          <p className="vacio-emoji">🌱</p>
          <p>Todavía no hay gastos en {nombreMesCorto(mes)}.</p>
          <p>Tocá + para cargar el primero.</p>
        </div>
        {invitacion}
      </>
    );
  }

  const p = panorama(gastos, previos, categorias, moneda, mes, hoy());
  const monto = (centavos: number) => formatearRedondo(centavos, moneda);
  const mesPrevio = nombreMesCorto(moverMes(mes, -1));
  const referencia = p.corte ? `a esta altura de ${mesPrevio}` : `en ${mesPrevio}`;
  const aspectoDe = (fila: FilaPanorama) => aspecto(fila.clave || null, categorias);

  const mayorDia = Math.max(...p.dias);
  const diaMasCaro = p.dias.indexOf(mayorDia);
  const fechaDe = (indice: number) => `${mes}-${String(indice + 1).padStart(2, '0')}`;
  const { suba, baja } = mayoresCambios([...p.categorias, ...p.cayeron]);
  const cierre = proyeccion(p);

  return (
    <>
      <Total
        rotulo={`Gastaste en ${nombreMesCorto(mes)}`}
        total={p.total}
        anterior={p.anterior}
        referencia={referencia}
        moneda={moneda}
        gastos={gastos}
        alCambiarMoneda={setMonedaElegida}
      />

      {invitacion}

      <Reparto
        key={moneda}
        filas={p.categorias}
        gastos={gastos.filter((g) => g.moneda === moneda)}
        total={p.total}
        categorias={categorias}
        monto={monto}
        anterior={p.anterior > 0 ? mesPrevio : null}
        alVerCategoria={alVerCategoria}
      />

      {/* El ritmo va después del reparto: importa más en qué se fue que cómo se repartió en los días */}
      <section className="seccion">
        <h2>Día a día</h2>
        <Ritmo actual={p.dias} anterior={p.diasAnteriores} corte={p.corte} nombreActual={nombreMesCorto(mes)} nombreAnterior={mesPrevio} monto={monto} />
      </section>

      <section className="seccion secundaria">
        <h3>Para tener en cuenta</h3>
        <ul className="datos">
          {cierre !== null && (
            <li className="ancho">
              <small>A este ritmo</small>
              <strong>Cerrás el mes en unos {monto(cierre)}</strong>
            </li>
          )}
          <li>
            <small>Promedio por día</small>
            <strong>{monto(promedioDiario(p))}</strong>
          </li>
          <li>
            <small>Tu día más caro</small>
            <strong>{monto(mayorDia)}</strong>
            <small className="capital">{nombreDia(fechaDe(diaMasCaro))}</small>
          </li>
          {suba && p.anterior > 0 && (
            <li>
              <small>Lo que más subió</small>
              <strong>
                {aspectoDe(suba).emoji} {aspectoDe(suba).nombre}
              </strong>
              <small>
                {monto(suba.centavos - suba.anterior)} más que {referencia}
              </small>
            </li>
          )}
          {baja && (
            <li>
              <small>Lo que más bajó</small>
              <strong>
                {aspectoDe(baja).emoji} {aspectoDe(baja).nombre}
              </strong>
              <small>
                {monto(baja.anterior - baja.centavos)} menos que {referencia}
              </small>
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
