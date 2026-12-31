import { useState, type FormEvent } from 'react';
import { db, nuevoId, type Categoria, type Regla } from '../db';
import { arbol, etiqueta } from '../dominio/categorias';
import { montoEditable } from '../dominio/formato';
import { normalizar, type Parte } from '../dominio/reglas';
import { CampoParte, errorDeParte, leerParte, valorDeParte, type ModoParte } from './CampoParte';
import { Hoja } from './Hoja';

interface Props {
  categorias: Categoria[];
  /** Todas las reglas: acá se muestran las que cambian el nombre o la parte. */
  reglas: Regla[];
}

/** Valor del selector de categoría cuando la automatización no la cambia. */
const SIN_CATEGORIA = '';
/** Valor del selector de parte cuando el gasto no se comparte. */
const TODO = 'todo';

const describirParte = (parte: Parte) => `mi parte: ${parte.tipo === 'monto' ? montoEditable(parte.centavos) : `1 de ${parte.personas}`}`;

/** "McDonald's · Comida › Restaurantes · mi parte: 1 de 14": lo que la regla le hace al gasto. */
function describir(regla: Regla, categorias: Categoria[]): string {
  return [regla.alias, regla.categoriaId && etiqueta(regla.categoriaId, categorias), regla.parte && describirParte(regla.parte)].filter(Boolean).join(' · ');
}

/** Hoja para crear o cambiar una automatización. */
function Editor({ regla, categorias, reglas, alCerrar }: Props & { regla: Regla | null; alCerrar: () => void }) {
  const [texto, setTexto] = useState(regla?.texto ?? '');
  const [alias, setAlias] = useState(regla?.alias ?? '');
  const [categoriaId, setCategoriaId] = useState(regla?.categoriaId ?? SIN_CATEGORIA);
  const [modoParte, setModoParte] = useState<ModoParte | null>(regla?.parte?.tipo ?? null);
  const [valorParte, setValorParte] = useState(regla?.parte ? valorDeParte(regla.parte) : '');
  const [error, setError] = useState('');

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    const parte = modoParte ? leerParte(modoParte, valorParte) : undefined;
    if (!texto.trim()) return setError('Escribí el texto que trae el gasto. Ej.: spotify.');
    if (parte === null) return setError(errorDeParte(modoParte!));
    if (!alias.trim() && !parte && !categoriaId) return setError('Elegí al menos una cosa para hacer con esos gastos.');
    // Si ya había otra con ese texto, quedan unidas en una sola
    const otra = reglas.find((r) => r.id !== regla?.id && normalizar(r.texto) === normalizar(texto));
    await db.transaction('rw', db.reglas, async () => {
      if (otra && regla) await db.reglas.delete(regla.id);
      await db.reglas.put({
        id: otra?.id ?? regla?.id ?? nuevoId(),
        texto: texto.trim(),
        categoriaId: categoriaId || (otra?.categoriaId ?? null),
        ...(alias.trim() && { alias: alias.trim() }),
        ...(parte && { parte }),
      });
    });
    alCerrar();
  }

  return (
    <Hoja alCerrar={alCerrar}>
      <form onSubmit={guardar}>
        <h2>{regla ? 'Cambiar' : 'Nueva'}</h2>
        <label>
          Cuando el gasto diga
          <input value={texto} placeholder="Ej.: spotify" autoFocus={!regla} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <label>
          Llamarlo (opcional)
          <input value={alias} placeholder="Ej.: Spotify" onChange={(e) => setAlias(e.target.value)} />
        </label>
        <label>
          Ponerlo en
          <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            <option value={SIN_CATEGORIA}>No cambiar la categoría</option>
            {arbol(categorias).flatMap(({ categoria, hijos }) =>
              [categoria, ...hijos].map((c) => (
                <option key={c.id} value={c.id}>
                  {etiqueta(c.id, categorias)}
                </option>
              )),
            )}
          </select>
        </label>
        <div className="campo mi-parte">
          Mi parte
          <select
            aria-label="Si lo compartís"
            value={modoParte === null ? TODO : 'compartido'}
            onChange={(e) => {
              setModoParte(e.target.value === TODO ? null : 'entre');
              setValorParte('');
            }}
          >
            <option value={TODO}>Lo pago todo yo</option>
            <option value="compartido">Lo comparto: anotar solo mi parte</option>
          </select>
          {modoParte && (
            <CampoParte
              modo={modoParte}
              valor={valorParte}
              alCambiar={(modo, valor) => {
                setModoParte(modo);
                setValorParte(valor);
              }}
            />
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="acciones">
          <button type="button" onClick={alCerrar}>
            Cancelar
          </button>
          <button className="principal">Guardar</button>
        </div>
      </form>
    </Hoja>
  );
}

/**
 * Tarjeta de Ajustes con lo que la app hace sola al llegar un gasto del banco: ponerle un nombre más claro
 * y anotar solo la parte propia. Se pueden ver, cambiar, eliminar y crear.
 */
export function Automatizaciones({ categorias, reglas }: Props) {
  const [editando, setEditando] = useState<Regla | 'nueva' | null>(null);
  const propias = reglas.filter((r) => r.alias || r.parte).sort((a, b) => a.texto.localeCompare(b.texto, 'es'));

  /** Elimina la regla entera: esos gastos tampoco se categorizan solos después. */
  function eliminar(regla: Regla) {
    if (confirm(`¿Dejar de hacer esto con los gastos que digan «${regla.texto}»?`)) db.reglas.delete(regla.id);
  }

  return (
    <section className="tarjeta ajuste">
      <h2>Nombres y gastos compartidos</h2>
      <p className="ayuda">
        Lo que la app hace sola cuando llega un gasto del banco: ponerle un nombre más claro y, si lo compartís, anotar solo tu parte.
      </p>
      {propias.length > 0 && (
        <details className="automatizaciones">
          <summary>{propias.length === 1 ? 'Ver la que hay' : `Ver las ${propias.length} que hay`}</summary>
          <ul>
            {propias.map((regla) => (
              <li className="fila" key={regla.id}>
                <span className="texto-regla">
                  Cuando diga <strong>«{regla.texto}»</strong> → {describir(regla, categorias)}
                </span>
                <button aria-label={`Cambiar ${regla.texto}`} onClick={() => setEditando(regla)}>
                  Cambiar
                </button>
                <button className="peligro" aria-label={`Eliminar ${regla.texto}`} onClick={() => eliminar(regla)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <button onClick={() => setEditando('nueva')}>+ Nueva</button>
      {editando && <Editor regla={editando === 'nueva' ? null : editando} categorias={categorias} reglas={reglas} alCerrar={() => setEditando(null)} />}
    </section>
  );
}
