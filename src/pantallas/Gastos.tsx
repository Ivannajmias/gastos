import { Icono } from '../componentes/Icono';
import { SelectorCategoria } from '../componentes/SelectorCategoria';
import { MONEDAS, type Categoria, type Gasto, type Moneda } from '../db';
import { aspecto, etiqueta } from '../dominio/categorias';
import { NOMBRE_MONEDA, conMayuscula, formatearMonto, nombreDia } from '../dominio/formato';
import { FUENTES, MEDIOS, fuenteDe, opcionesPresentes, type Fuente } from '../dominio/origen';
import { filtrar, resumir, type Filtros } from '../dominio/resumen';
import type { Medio } from '../parsers/tipos';

interface Props {
  gastos: Gasto[];
  categorias: Categoria[];
  filtros: Filtros;
  alFiltrar: (filtros: Filtros) => void;
  alEditar: (gasto: Gasto) => void;
}

/** Lista del mes con filtros y un total por moneda. */
export function Gastos({ gastos, categorias, filtros, alFiltrar: setFiltros, alEditar }: Props) {
  const visibles = filtrar(gastos, filtros, categorias);
  const resumen = resumir(visibles, categorias);
  // Cada filtro ofrece solo lo que hay en el período; con una sola opción no tiene sentido mostrarlo
  const monedas = MONEDAS.filter((m) => m === filtros.moneda || gastos.some((g) => g.moneda === m));
  const fuentes = opcionesPresentes(FUENTES, gastos.map(fuenteDe), filtros.origen);
  const medios = opcionesPresentes(MEDIOS, gastos.map((g) => g.medio), filtros.medio);
  const usadas = new Set<string | null>([...gastos.map((g) => g.categoriaId), filtros.categoriaId]);
  const padres = new Set(categorias.filter((c) => usadas.has(c.id)).map((c) => c.padreId));
  const conCategoria = categorias.filter((c) => usadas.has(c.id) || padres.has(c.id));
  const haySinCategoria = gastos.some((g) => !categorias.some((c) => c.id === g.categoriaId));
  const hayFiltros = monedas.length > 1 || fuentes.length > 0 || medios.length > 1 || conCategoria.length > 1 || !!filtros.categoriaId;
  const dias = new Map<string, Gasto[]>();
  for (const g of visibles) dias.set(g.fecha, [...(dias.get(g.fecha) ?? []), g]);

  return (
    <>
      <div className="filtros">
        <input
          type="search"
          aria-label="Buscar en las notas"
          placeholder="Buscar"
          value={filtros.texto}
          onChange={(e) => setFiltros({ ...filtros, texto: e.target.value })}
        />
        {hayFiltros && (
          <div>
            {monedas.length > 1 && (
              <select aria-label="Moneda" value={filtros.moneda} onChange={(e) => setFiltros({ ...filtros, moneda: e.target.value as Moneda | '' })}>
                <option value="">Moneda</option>
                {monedas.map((m) => (
                  <option key={m} value={m}>
                    {conMayuscula(NOMBRE_MONEDA[m])}
                  </option>
                ))}
              </select>
            )}
            {/* El origen se muestra siempre, aunque haya uno solo: dice de dónde salieron los datos */}
            {fuentes.length > 0 && (
              <select aria-label="Origen" value={filtros.origen} onChange={(e) => setFiltros({ ...filtros, origen: e.target.value as Fuente | '' })}>
                <option value="">Origen</option>
                {fuentes.map(({ valor, nombre }) => (
                  <option key={valor} value={valor}>
                    {nombre}
                  </option>
                ))}
              </select>
            )}
            {medios.length > 1 && (
              <select aria-label="Método de pago" value={filtros.medio} onChange={(e) => setFiltros({ ...filtros, medio: e.target.value as Medio | '' })}>
                <option value="">Método</option>
                {medios.map(({ valor, nombre }) => (
                  <option key={valor} value={valor}>
                    {nombre}
                  </option>
                ))}
              </select>
            )}
            {(conCategoria.length > 1 || filtros.categoriaId) && (
              <SelectorCategoria
                etiqueta="Categoría"
                vacio="Categoría"
                conSinCategoria={haySinCategoria}
                valor={filtros.categoriaId}
                categorias={conCategoria}
                alCambiar={(id) => setFiltros({ ...filtros, categoriaId: id ?? '' })}
              />
            )}
          </div>
        )}
      </div>

      {visibles.length === 0 ? (
        <p className="vacio">{gastos.length ? 'Ningún gasto coincide con los filtros.' : 'Todavía no hay gastos este mes. Tocá + para cargar uno.'}</p>
      ) : (
        <div className="totales">
          {MONEDAS.filter((m) => resumen[m]).map((m) => (
            <div key={m}>
              <small>Total en {NOMBRE_MONEDA[m]}</small>
              <strong>{formatearMonto(resumen[m]!.total, m)}</strong>
            </div>
          ))}
        </div>
      )}

      {[...dias].map(([fecha, delDia]) => (
        <section key={fecha}>
          <h2 className="dia">{nombreDia(fecha)}</h2>
          <ul className="tarjeta">
            {delDia.map((g) => (
              <li key={g.id}>
                <button className="gasto" onClick={() => alEditar(g)}>
                  <Icono aspecto={aspecto(g.categoriaId, categorias)} />
                  <span className="gasto-centro">
                    <strong>{g.nota || etiqueta(g.categoriaId, categorias)}</strong>
                    <small>{[etiqueta(g.categoriaId, categorias), g.origen !== 'efectivo' && FUENTES[fuenteDe(g)], g.medio && MEDIOS[g.medio]].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span className="numero">{formatearMonto(g.centavos, g.moneda)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
