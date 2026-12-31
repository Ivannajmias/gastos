import { useState } from 'react';
import { borrarGastos, clasificar, totalDe, type Categoria, type Gasto } from '../db';
import { convieneRecordar } from '../dominio/categorias';
import { formatearMonto, nombreDia } from '../dominio/formato';
import { calcularParte } from '../dominio/reglas';
import { CampoParte, MODO_INICIAL, errorDeParte, leerParte, type ModoParte } from './CampoParte';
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
  /** null = no es compartido: cuenta el total. */
  const [modoParte, setModoParte] = useState<ModoParte | null>(null);
  const [valorParte, setValorParte] = useState('');
  const [error, setError] = useState('');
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

  // Splitwise ya trae solo la parte propia
  const puedeCompartir = gasto.origen !== 'splitwise';
  const total = totalDe(gasto);
  const parte = modoParte && leerParte(modoParte, valorParte);
  const propia = parte ? calcularParte(total, parte) : null;

  function cambiarParte(modo: ModoParte | null, valor: string) {
    setModoParte(modo);
    setValorParte(valor);
    setError('');
  }

  /** Deja la bandeja como nueva para el gasto que sigue. */
  function limpiar() {
    setCategoriaId(null);
    setRecordar(true);
    cambiarParte(null, '');
  }

  async function guardar() {
    if (modoParte && !parte) return setError(errorDeParte(modoParte));
    if (propia === total) return setError(`Tu parte tiene que ser menor que el total (${formatearMonto(total, gasto!.moneda)}).`);
    await clasificar(gasto!, categoriaId!, puedeRecordar && recordar, parte ?? undefined);
    limpiar();
  }

  /** Pasa al siguiente; en el último no queda nada por preguntar y la bandeja se cierra. */
  function saltar() {
    limpiar();
    if (pendientes.length === 1) return alCerrar();
    alSaltar(gasto!);
  }

  /** Saca de la app algo que llegó del banco y no es un gasto propio (una transferencia entre cuentas, por ejemplo). */
  async function descartar() {
    if (!confirm('¿Sacar este movimiento de la app? No se cuenta en ningún total.')) return;
    await borrarGastos([gasto!.id]);
    limpiar();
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
        {puedeCompartir &&
          (modoParte === null ? (
            <button type="button" className="enlace" onClick={() => cambiarParte(MODO_INICIAL, '')}>
              Lo compartí: anotar solo mi parte
            </button>
          ) : (
            <div className="campo mi-parte">
              Mi parte
              <CampoParte modo={modoParte} valor={valorParte} alCambiar={cambiarParte} />
              {propia && propia < total && (
                <small>
                  Te tocan {formatearMonto(propia, gasto.moneda)} de {formatearMonto(total, gasto.moneda)}
                </small>
              )}
              <button type="button" className="enlace" onClick={() => cambiarParte(null, '')}>
                No lo compartí: contar el total
              </button>
            </div>
          ))}
        <ChipsCategoria valor={categoriaId} categorias={categorias} alCambiar={setCategoriaId} />
        {puedeRecordar && (
          <label className="recordar">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
            <span>
              Hacer lo mismo con los próximos <strong>“{gasto.nota}”</strong>
            </span>
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="enlace descartar" onClick={descartar}>
          No es un gasto mío: sacarlo
        </button>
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
