import { useState } from 'react';
import type { Categoria } from '../db';
import { aspecto } from '../dominio/categorias';
import { nombreMesCorto } from '../dominio/formato';
import type { Cambio, EvolucionCategoria } from '../dominio/panorama';
import { colorDe } from './Icono';

const INICIALES = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

interface PropsBarras {
  anio: string;
  /** Centavos de cada mes; el índice 0 es enero. */
  meses: number[];
  promedio: number;
  monto: (centavos: number) => string;
  alVerMes: (mes: string) => void;
}

/**
 * El año de un vistazo: doce barras. Tocar una la elige y muestra su monto; para abrir el mes está
 * el botón de abajo, porque las barras son angostas para el dedo.
 */
export function BarrasAnio({ anio, meses, promedio, monto, alVerMes }: PropsBarras) {
  const mayor = Math.max(...meses, 1);
  // Sin elegir nada, el mes más caro; se calcula en cada pintada porque los datos llegan después
  const [tocado, setElegido] = useState<number | null>(null);
  const elegido = tocado ?? meses.indexOf(Math.max(...meses));
  const mesDe = (indice: number) => `${anio}-${String(indice + 1).padStart(2, '0')}`;
  const alto = (centavos: number) => `${(centavos / mayor) * 100}%`;

  return (
    <div className="barras-anio">
      <div className="barras" role="group" aria-label={`Gasto de cada mes de ${anio}`}>
        <span className="linea-promedio" style={{ bottom: alto(promedio) }} aria-hidden="true" />
        {meses.map((centavos, indice) => (
          <button
            key={indice}
            aria-pressed={indice === elegido}
            aria-label={`${nombreMesCorto(mesDe(indice))}: ${centavos ? monto(centavos) : 'sin gastos'}`}
            onClick={() => setElegido(indice)}
          >
            <span className="barra-mes" style={{ height: alto(centavos) }} />
            <span className="inicial" aria-hidden="true">
              {INICIALES[indice]}
            </span>
          </button>
        ))}
      </div>
      <p className="ayuda">
        <span className="marca-promedio" aria-hidden="true" /> Promedio por mes: <strong>{monto(promedio)}</strong>
      </p>
      <div className="tarjeta mes-elegido">
        <span>
          <strong className="capital">{nombreMesCorto(mesDe(elegido))}</strong>
          <span className="numero">{meses[elegido] ? monto(meses[elegido]) : 'Sin gastos'}</span>
        </span>
        <button disabled={!meses[elegido]} onClick={() => alVerMes(mesDe(elegido))}>
          Ver {nombreMesCorto(mesDe(elegido))}
        </button>
      </div>
    </div>
  );
}

interface PropsCambios {
  cambios: Cambio[];
  categorias: Categoria[];
  monto: (centavos: number) => string;
}

/** Qué cambió por categoría: barras que salen de un eje, a la derecha si se gastó más y a la izquierda si menos. */
export function Cambios({ cambios, categorias, monto }: PropsCambios) {
  const mayorSuba = Math.max(0, ...cambios.map((c) => c.diferencia));
  const mayorBaja = Math.max(0, ...cambios.map((c) => -c.diferencia));
  // El eje se corre según cuánto subió y bajó en total, para que las barras usen todo el ancho
  const eje = (mayorBaja / (mayorSuba + mayorBaja || 1)) * 100;

  return (
    <ul className="cambios tarjeta">
      {cambios.map(({ clave, diferencia }) => {
        const a = aspecto(clave || null, categorias);
        const sube = diferencia > 0;
        const largo = (Math.abs(diferencia) / (mayorSuba + mayorBaja || 1)) * 100;
        return (
          <li key={clave}>
            <span className="renglon">
              <span>
                <span aria-hidden="true">{a.emoji}</span> {a.nombre}
              </span>
              <span className={`numero ${sube ? 'texto-sube' : 'texto-baja'}`}>
                {sube ? '▲' : '▼'} {monto(Math.abs(diferencia))}
              </span>
            </span>
            <span className="riel-cambio" aria-hidden="true">
              <span className="eje-cambio" style={{ left: `${eje}%` }} />
              <span className={sube ? 'barra-sube' : 'barra-baja'} style={{ left: `${sube ? eje : eje - largo}%`, width: `${largo}%` }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface PropsEvolucion {
  anio: string;
  evolucion: EvolucionCategoria[];
  total: number;
  categorias: Categoria[];
  monto: (centavos: number) => string;
}

/** Cómo se movió cada categoría a lo largo del año: doce barritas por categoría, con su mes pico destacado y dicho en palabras. */
export function Evolucion({ anio, evolucion, total, categorias, monto }: PropsEvolucion) {
  return (
    <ul className="evolucion tarjeta">
      {evolucion.map((fila) => {
        const a = aspecto(fila.clave || null, categorias);
        const pico = Math.max(...fila.meses);
        const mesPico = `${anio}-${String(fila.meses.indexOf(pico) + 1).padStart(2, '0')}`;
        return (
          <li key={fila.clave}>
            <span className="renglon">
              <strong>
                <span aria-hidden="true">{a.emoji}</span> {a.nombre}
              </strong>
              <span className="numero">
                {monto(fila.centavos)} <small>· {Math.round((fila.centavos / (total || 1)) * 100)} %</small>
              </span>
            </span>
            <span className="barritas" aria-hidden="true">
              {fila.meses.map((centavos, indice) => (
                <span key={indice} style={{ height: `${(centavos / pico) * 100}%`, background: centavos === pico ? colorDe(a.color) : undefined }} />
              ))}
            </span>
            <small>
              Pico en {nombreMesCorto(mesPico)}: {monto(pico)}
            </small>
          </li>
        );
      })}
      <li className="iniciales" aria-hidden="true">
        {INICIALES.map((inicial, indice) => (
          <span key={indice}>{inicial}</span>
        ))}
      </li>
    </ul>
  );
}
