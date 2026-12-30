import { useState } from 'react';
import type { Categoria } from '../db';
import { FILTRO_SIN_CATEGORIA, aspecto } from '../dominio/categorias';
import type { FilaPanorama } from '../dominio/panorama';
import { Dona, type Porcion } from './Dona';
import { Icono, colorDe, conColor } from './Icono';

/** La dona muestra hasta 6 porciones; con más categorías, las menores se juntan en "Resto". */
const MAX_PORCIONES = 6;
const CLAVE_RESTO = 'resto';

interface Props {
  filas: FilaPanorama[];
  total: number;
  cantidad: number;
  categorias: Categoria[];
  monto: (centavos: number) => string;
  /** Contra qué se compara cada categoría ("noviembre", "2025"); null si no hay datos anteriores. */
  anterior: string | null;
  /** Abre la lista de movimientos filtrada por esa categoría. */
  alVerCategoria: (filtro: string) => void;
}

const porcentaje = (parte: number, total: number) => Math.round((parte / (total || 1)) * 100);

/** "¿En qué se fue?": dona por categoría y, debajo, cada categoría con su monto, su peso y su cambio. */
export function Reparto({ filas, total, cantidad, categorias, monto, anterior, alVerCategoria }: Props) {
  const [elegida, setElegida] = useState<string | null>(null);
  const aspectoDe = (fila: FilaPanorama) => aspecto(fila.clave || null, categorias);

  const principales = filas.length > MAX_PORCIONES ? filas.slice(0, MAX_PORCIONES - 1) : filas;
  const resto = filas.slice(principales.length);
  const porciones: Porcion[] = principales.map((fila) => ({
    clave: fila.clave,
    nombre: aspectoDe(fila).nombre,
    centavos: fila.centavos,
    color: colorDe(aspectoDe(fila).color),
  }));
  if (resto.length) {
    porciones.push({ clave: CLAVE_RESTO, nombre: 'Resto', centavos: resto.reduce((suma, f) => suma + f.centavos, 0), color: colorDe(null) });
  }
  const filaElegida = filas.find((f) => f.clave === elegida);
  const enDona = filaElegida && (principales.includes(filaElegida) ? filaElegida.clave : CLAVE_RESTO);

  return (
    <section className="tarjeta bloque">
      <h2>¿En qué se fue?</h2>
      <Dona porciones={porciones} elegida={enDona ?? null} alElegir={(clave) => setElegida(clave === CLAVE_RESTO || clave === elegida ? null : clave)}>
        {filaElegida ? (
          <>
            <span className="dona-emoji">{aspectoDe(filaElegida).emoji}</span>
            <strong>{porcentaje(filaElegida.centavos, total)} %</strong>
            <small>{aspectoDe(filaElegida).nombre}</small>
          </>
        ) : (
          <>
            <strong>{cantidad}</strong>
            <small>{cantidad === 1 ? 'gasto' : 'gastos'}</small>
          </>
        )}
      </Dona>

      <ul className="categorias">
        {filas.map((fila) => {
          const a = aspectoDe(fila);
          const abierta = fila.clave === elegida;
          const diferencia = fila.centavos - fila.anterior;
          return (
            <li key={fila.clave} style={conColor(a.color)}>
              <button className="categoria" aria-expanded={abierta} onClick={() => setElegida(abierta ? null : fila.clave)}>
                <Icono aspecto={a} />
                <span className="categoria-centro">
                  <span className="renglon">
                    <strong>{a.nombre}</strong>
                    <span className="numero">{monto(fila.centavos)}</span>
                  </span>
                  <span className="medidor">
                    <span style={{ width: `${(fila.centavos / filas[0].centavos) * 100}%` }} />
                  </span>
                  <small>
                    {porcentaje(fila.centavos, total)} % del total
                    {anterior && diferencia !== 0 && ` · ${diferencia > 0 ? '▲' : '▼'} ${monto(Math.abs(diferencia))} vs. ${anterior}`}
                  </small>
                </span>
              </button>
              {abierta && (
                <div className="detalle">
                  {fila.hijos?.map((hijo) => (
                    <div className="renglon" key={hijo.clave}>
                      <span>{categorias.find((c) => c.id === hijo.clave)?.nombre}</span>
                      <span className="numero">{monto(hijo.centavos)}</span>
                    </div>
                  ))}
                  <button onClick={() => alVerCategoria(fila.clave || FILTRO_SIN_CATEGORIA)}>Ver estos gastos</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
