import { Icono } from '../componentes/Icono';
import { SelectorCategoria } from '../componentes/SelectorCategoria';
import { MONEDAS, ORIGENES, type Categoria, type Gasto, type Moneda, type Origen } from '../db';
import { aspecto, etiqueta } from '../dominio/categorias';
import { formatearMonto, nombreDia } from '../dominio/formato';
import { filtrar, resumir, type Filtros } from '../dominio/resumen';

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
        <div>
          <select aria-label="Moneda" value={filtros.moneda} onChange={(e) => setFiltros({ ...filtros, moneda: e.target.value as Moneda | '' })}>
            <option value="">Moneda</option>
            {MONEDAS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <select aria-label="Origen" value={filtros.origen} onChange={(e) => setFiltros({ ...filtros, origen: e.target.value as Origen | '' })}>
            <option value="">Origen</option>
            {Object.entries(ORIGENES).map(([valor, nombre]) => (
              <option key={valor} value={valor}>
                {nombre}
              </option>
            ))}
          </select>
          <SelectorCategoria
            etiqueta="Categoría"
            vacio="Categoría"
            conSinCategoria
            valor={filtros.categoriaId}
            categorias={categorias}
            alCambiar={(id) => setFiltros({ ...filtros, categoriaId: id ?? '' })}
          />
        </div>
      </div>

      {visibles.length === 0 ? (
        <p className="vacio">{gastos.length ? 'Ningún gasto coincide con los filtros.' : 'Todavía no hay gastos este mes. Tocá + para cargar uno.'}</p>
      ) : (
        <div className="totales">
          {MONEDAS.filter((m) => resumen[m]).map((m) => (
            <div key={m}>
              <small>Total {m}</small>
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
                    <small>{etiqueta(g.categoriaId, categorias)}</small>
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
