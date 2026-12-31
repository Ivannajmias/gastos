import { useState } from 'react';
import type { Categoria, Gasto } from '../db';
import { FILTRO_SIN_CATEGORIA, aspecto } from '../dominio/categorias';
import { GRUPO_SIN_SUBCATEGORIA, desglosar, type Grupo } from '../dominio/desglose';
import { PARTE_MINIMA, mosaico } from '../dominio/mosaico';
import type { FilaPanorama } from '../dominio/panorama';
import { Icono, conColor } from './Icono';

const CLAVE_OTRAS = 'otras';
/** Ancho sobre alto del mosaico en pantalla; lo usa el reparto para que las teselas no queden finitas. */
const PROPORCION = 1.3;
/** Por debajo de este tamaño (en % del mosaico) la tesela muestra menos texto. */
const ANCHO_COMODO = 30;
const ALTO_COMODO = 42;
/** Más chica que esto, solo entra el emoji; el monto se lee en la lista y en el lector de pantalla. */
const ANCHO_MINIMO = 20;
const ALTO_MINIMO = 16;
/** Cuántos gastos lista una categoría abierta; el resto se ve en Movimientos. */
const GASTOS_EN_DETALLE = 6;
const SIN_SUBCATEGORIA = 'Sin subcategoría';

/** "2026-12-03" a "3/12". */
const diaYMes = (fecha: string) => `${Number(fecha.slice(8))}/${Number(fecha.slice(5, 7))}`;

interface Props {
  filas: FilaPanorama[];
  /** Los gastos del período en la moneda que se muestra: de acá sale el detalle de cada categoría. */
  gastos: Gasto[];
  total: number;
  categorias: Categoria[];
  monto: (centavos: number) => string;
  /** Contra qué se compara cada categoría ("noviembre", "2025"); null si no hay datos anteriores. */
  anterior: string | null;
  /** Abre la lista de movimientos filtrada por esa categoría. */
  alVerCategoria: (filtro: string) => void;
}

const porcentaje = (parte: number, total: number) => Math.round((parte / (total || 1)) * 100);

/**
 * "¿En qué se fue?": un mosaico con una tesela por categoría, de área proporcional a lo gastado.
 * Las categorías chicas se juntan en "Otras" y siempre se puede pasar a la lista, que las muestra todas.
 */
export function Reparto({ filas, gastos, total, categorias, monto, anterior, alVerCategoria }: Props) {
  const [enLista, setEnLista] = useState(false);
  const [elegida, setElegida] = useState<string | null>(null);
  /** Clave del grupo desplegado dentro de la categoría elegida; null = ninguno. */
  const [grupoAbierto, setGrupoAbierto] = useState<string | null>(null);
  const aspectoDe = (fila: FilaPanorama) => aspecto(fila.clave || null, categorias);

  const grandes = filas.filter((f) => f.centavos / (total || 1) >= PARTE_MINIMA);
  const chicas = filas.filter((f) => !grandes.includes(f));
  const deOtras = chicas.reduce((suma, f) => suma + f.centavos, 0);
  // Una sola categoría chica no se esconde detrás de "Otras 1": entra como una más
  const enMosaico = chicas.length === 1 ? filas : grandes;
  // Ninguna tesela baja del tamaño mínimo: con una categoría enorme, el resto quedaba en una franja ilegible
  const piso = total * PARTE_MINIMA;
  const items = enMosaico.map((f) => ({ clave: f.clave, valor: Math.max(f.centavos, piso) }));
  if (chicas.length > 1) items.push({ clave: CLAVE_OTRAS, valor: Math.max(deOtras, piso) });
  const teselas = mosaico(items, PROPORCION);
  const abierta = filas.find((f) => f.clave === elegida);

  /** Abre o cierra una categoría; sus subcategorías arrancan siempre cerradas. */
  const elegir = (clave: string | null) => {
    setElegida(clave);
    setGrupoAbierto(null);
  };

  /** Los gastos más grandes de la lista, cada uno con su barra y su parte de `base` (el total de `de`). */
  const listaGastos = (suyos: Gasto[], base: number, de: string, conSubcategoria: boolean) => (
    <ol className="gastos-categoria">
      {suyos.slice(0, GASTOS_EN_DETALLE).map((g) => (
        <li key={g.id}>
          <span className="renglon">
            <span className="gasto-nota">{g.nota || 'Sin nota'}</span>
            <span className="numero">{monto(g.centavos)}</span>
          </span>
          <span className="medidor">
            <span style={{ width: `${(g.centavos / (base || 1)) * 100}%` }} />
          </span>
          <small>
            {[diaYMes(g.fecha), conSubcategoria && categorias.find((c) => c.id === g.categoriaId && c.padreId)?.nombre, `${porcentaje(g.centavos, base)} % de ${de}`]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </li>
      ))}
    </ol>
  );

  /** Una subcategoría (o los gastos sin subcategoría) de la categoría abierta: al tocarla despliega sus gastos. */
  const filaGrupo = (grupo: Grupo, fila: FilaPanorama, nombre: string) => {
    const sinSubcategoria = grupo.clave === GRUPO_SIN_SUBCATEGORIA;
    const titulo = sinSubcategoria ? SIN_SUBCATEGORIA : (categorias.find((c) => c.id === grupo.clave)?.nombre ?? SIN_SUBCATEGORIA);
    const cantidad = grupo.gastos.length;
    const estaAbierto = grupo.clave === grupoAbierto;
    const ocultos = cantidad - GASTOS_EN_DETALLE;
    return (
      <li key={grupo.clave}>
        <button className="grupo" aria-expanded={estaAbierto} onClick={() => setGrupoAbierto(estaAbierto ? null : grupo.clave)}>
          <span className="renglon">
            <span className="grupo-nombre">{titulo}</span>
            <span className="numero">{monto(grupo.centavos)}</span>
          </span>
          <span className="medidor">
            <span style={{ width: `${(grupo.centavos / (fila.centavos || 1)) * 100}%` }} />
          </span>
          <small>
            {cantidad} {cantidad === 1 ? 'gasto' : 'gastos'} · {porcentaje(grupo.centavos, fila.centavos)} % de {nombre}
          </small>
        </button>
        {estaAbierto && (
          <div className="gastos-grupo">
            {listaGastos(grupo.gastos, grupo.centavos, sinSubcategoria ? 'los sin subcategoría' : titulo, false)}
            {/* Movimientos filtra una categoría junto con sus subcategorías: no hay filtro que deje solo estos */}
            {sinSubcategoria ? (
              ocultos > 0 && (
                <p className="ayuda">
                  Y {ocultos} más. Movimientos no los separa del resto: están en el botón de {nombre}, abajo.
                </p>
              )
            ) : (
              <button onClick={() => alVerCategoria(grupo.clave)}>{ocultos > 0 ? `Ver los ${cantidad} de ${titulo} en Movimientos` : `Abrir ${titulo} en Movimientos`}</button>
            )}
          </div>
        )}
      </li>
    );
  };

  const detalle = (fila: FilaPanorama) => {
    const diferencia = fila.centavos - fila.anterior;
    const grupos = desglosar(gastos, categorias, fila.clave);
    const suyos = grupos.flatMap((g) => g.gastos).sort((a, b) => b.centavos - a.centavos);
    const nombre = aspectoDe(fila).nombre;
    const porGrupos = grupos.length > 1;
    return (
      <div className="detalle-categoria">
        {anterior && diferencia !== 0 && (
          <p className="ayuda">
            {diferencia > 0 ? '▲' : '▼'} {monto(Math.abs(diferencia))} {diferencia > 0 ? 'más' : 'menos'} que en {anterior}
          </p>
        )}
        {porGrupos ? <ol className="grupos">{grupos.map((g) => filaGrupo(g, fila, nombre))}</ol> : listaGastos(suyos, fila.centavos, nombre, true)}
        <button onClick={() => alVerCategoria(fila.clave || FILTRO_SIN_CATEGORIA)}>
          {porGrupos ? `Ver los ${suyos.length} de ${nombre} en Movimientos` : suyos.length > GASTOS_EN_DETALLE ? `Ver los ${suyos.length} en Movimientos` : 'Abrir en Movimientos'}
        </button>
      </div>
    );
  };

  return (
    <section className="seccion">
      <h2>¿En qué se fue?</h2>

      {!enLista && (
        <>
          <div className="mosaico">
            {teselas.map((t) => {
              const estilo = { left: `${t.x}%`, top: `${t.y}%`, width: `${t.ancho}%`, height: `${t.alto}%` };
              const mini = t.ancho < ANCHO_MINIMO || t.alto < ALTO_MINIMO;
              const chica = mini ? 'mini' : t.ancho < ANCHO_COMODO || t.alto < ALTO_COMODO ? 'chica' : '';
              if (t.clave === CLAVE_OTRAS) {
                return (
                  <div className="tesela-caja" key={t.clave} style={estilo}>
                    <button className={`tesela otras ${chica}`} aria-label={`Otras ${chicas.length} categorías: ${monto(deOtras)}. Ver como lista`} onClick={() => setEnLista(true)}>
                      <strong>{mini ? `+${chicas.length}` : `Otras ${chicas.length}`}</strong>
                      {!mini && <span className="numero">{monto(deOtras)}</span>}
                    </button>
                  </div>
                );
              }
              const fila = filas.find((f) => f.clave === t.clave)!;
              const a = aspectoDe(fila);
              return (
                <div className="tesela-caja" key={t.clave} style={estilo}>
                  <button
                    className={`tesela ${chica} ${fila.clave ? '' : 'neutra'}`}
                    style={conColor(a.color)}
                    aria-pressed={fila.clave === elegida}
                    aria-label={`${a.nombre}: ${monto(fila.centavos)}, ${porcentaje(fila.centavos, total)} % del total`}
                    onClick={() => elegir(fila.clave === elegida ? null : fila.clave)}
                  >
                    <span className="tesela-centro">
                      <span className="tesela-emoji" aria-hidden="true">
                        {a.emoji}
                      </span>
                      <span className="tesela-nombre">{a.nombre}</span>
                    </span>
                    <strong className="numero">{monto(fila.centavos)}</strong>
                    <small>{porcentaje(fila.centavos, total)} %</small>
                  </button>
                </div>
              );
            })}
          </div>
          {abierta && (
            <div className="tarjeta abierta" style={conColor(aspectoDe(abierta).color)}>
              <div className="renglon">
                <strong>
                  {aspectoDe(abierta).emoji} {aspectoDe(abierta).nombre}
                </strong>
                <span className="numero">{monto(abierta.centavos)}</span>
              </div>
              {detalle(abierta)}
            </div>
          )}
        </>
      )}

      {enLista && (
        <ul className="categorias tarjeta">
          {filas.map((fila) => {
            const a = aspectoDe(fila);
            const estaAbierta = fila.clave === elegida;
            return (
              <li key={fila.clave} style={conColor(a.color)}>
                <button className="categoria" aria-expanded={estaAbierta} onClick={() => elegir(estaAbierta ? null : fila.clave)}>
                  <Icono aspecto={a} />
                  <span className="categoria-centro">
                    <span className="renglon">
                      <strong>{a.nombre}</strong>
                      <span className="numero">{monto(fila.centavos)}</span>
                    </span>
                    <span className="medidor">
                      <span style={{ width: `${(fila.centavos / (total || 1)) * 100}%` }} />
                    </span>
                    <small>{porcentaje(fila.centavos, total)} % del total</small>
                  </span>
                </button>
                {estaAbierta && detalle(fila)}
              </li>
            );
          })}
        </ul>
      )}

      <button className="enlace" onClick={() => setEnLista(!enLista)}>
        {enLista ? 'Ver como mosaico' : 'Ver como lista'}
      </button>
    </section>
  );
}
