import { useState } from 'react';
import { clasificar, type Categoria, type Gasto } from '../db';
import { convieneRecordar } from '../dominio/categorias';
import { formatearMonto, nombreDia } from '../dominio/formato';
import { ChipsCategoria } from './ChipsCategoria';
import { Hoja } from './Hoja';

interface Props {
  /** Gastos sin categoría, del más nuevo al más viejo. */
  pendientes: Gasto[];
  categorias: Categoria[];
  alCerrar: () => void;
}

/** Bandeja "¿de qué es este gasto?": muestra de a uno los que la app no supo categorizar. */
export function Clasificador({ pendientes, categorias, alCerrar }: Props) {
  const [salteados, setSalteados] = useState<string[]>([]);
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [recordar, setRecordar] = useState(true);
  const gasto = pendientes.find((g) => !salteados.includes(g.id));

  if (!gasto) {
    return (
      <Hoja alCerrar={alCerrar}>
        <div className="clasificador">
          <p className="vacio-emoji">🎉</p>
          <h2>¡Todo clasificado!</h2>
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

  function saltar() {
    setSalteados([...salteados, gasto!.id]);
    setCategoriaId(null);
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
