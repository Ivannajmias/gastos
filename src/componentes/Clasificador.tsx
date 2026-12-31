import { useState } from 'react';
import { clasificar, type Categoria, type Gasto } from '../db';
import { convieneRecordar } from '../dominio/categorias';
import { formatearMonto, nombreDia } from '../dominio/formato';
import { ChipsCategoria } from './ChipsCategoria';
import { Hoja } from './Hoja';

interface Props {
  /** Gastos sin categoría por los que todavía no se preguntó, del más nuevo al más viejo. */
  pendientes: Gasto[];
  /** Cuántos quedaron sin categoría porque ya se preguntó por ellos y no hubo respuesta. */
  sinResponder: number;
  categorias: Categoria[];
  /** La persona no sabe de qué es: no se le vuelve a preguntar por ese gasto. */
  alSaltar: (gasto: Gasto) => void;
  alCerrar: () => void;
}

/** Bandeja "¿de qué es este gasto?": muestra de a uno, y una sola vez, los que la app no supo categorizar. */
export function Clasificador({ pendientes, sinResponder, categorias, alSaltar, alCerrar }: Props) {
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [recordar, setRecordar] = useState(true);
  const gasto = pendientes[0];

  if (!gasto) {
    return (
      <Hoja alCerrar={alCerrar}>
        <div className="clasificador">
          <p className="vacio-emoji">🎉</p>
          <h2>{sinResponder ? '¡Listo!' : '¡Todo clasificado!'}</h2>
          {sinResponder > 0 && <p className="ayuda">Los que no supiste no te los vuelvo a preguntar. Están en Movimientos, filtrando por «Sin categoría».</p>}
          <button className="principal" onClick={alCerrar}>
            Listo
          </button>
        </div>
      </Hoja>
    );
  }

  const puedeRecordar = convieneRecordar(gasto.nota);

  async function guardar() {
    await clasificar(gasto!, categoriaId!, puedeRecordar && recordar);
    setCategoriaId(null);
    setRecordar(true);
  }

  /** Pasa al siguiente; en el último no queda nada por preguntar y la bandeja se cierra. */
  function saltar() {
    setCategoriaId(null);
    if (pendientes.length === 1) return alCerrar();
    alSaltar(gasto!);
  }

  return (
    <Hoja alCerrar={alCerrar} alDeslizar={(sentido) => sentido > 0 && saltar()}>
      <div className="clasificador">
        <small>
          {pendientes.length === 1 ? 'Queda 1 gasto' : `Quedan ${pendientes.length} gastos`} sin categoría
        </small>
        <h2>¿De qué es este gasto?</h2>
        <div className="pendiente">
          <strong className="numero">{formatearMonto(gasto.centavos, gasto.moneda)}</strong>
          <span>{gasto.nota || 'Sin nota'}</span>
          <small className="capital">{nombreDia(gasto.fecha)}</small>
        </div>
        <ChipsCategoria valor={categoriaId} categorias={categorias} alCambiar={setCategoriaId} />
        {puedeRecordar && (
          <label className="recordar">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
            <span>
              Hacer lo mismo con los próximos <strong>“{gasto.nota}”</strong>
            </span>
          </label>
        )}
        <div className="acciones">
          <button onClick={alCerrar}>Cerrar</button>
          <button onClick={saltar}>No sé, el siguiente</button>
          <button className="principal" disabled={!categoriaId} onClick={guardar}>
            Guardar
          </button>
        </div>
      </div>
    </Hoja>
  );
}
