import { useState, type ChangeEvent } from 'react';
import { VersionApp } from '../componentes/Actualizacion';
import { Automatizaciones } from '../componentes/Automatizaciones';
import { Conexion } from '../componentes/Conexion';
import { EditorCategoria } from '../componentes/EditorCategoria';
import { Icono } from '../componentes/Icono';
import { db, nuevoId, type Categoria, type Regla } from '../db';
import { EMOJI_GENERICO, arbol, aspecto, colorLibre } from '../dominio/categorias';
import { hoy } from '../dominio/formato';
import type { EstadoSincronizacion } from '../sincronizar';
import { TEMAS, guardarTema, temaGuardado, type Tema } from '../tema';
import { aCsv, armarRespaldo, leerRespaldo } from '../dominio/respaldo';

const CATEGORIA_NUEVA = 'Categoría nueva';
// BOM: sin esto Excel muestra mal las tildes del CSV
const BOM = '\uFEFF';

interface Props {
  categorias: Categoria[];
  reglas: Regla[];
  sincronizacion: EstadoSincronizacion;
  alSincronizar: (estado: EstadoSincronizacion) => void;
}

/** En iPhone la descarga directa falla dentro de la app instalada: ahí se usa el menú Compartir. */
async function entregarArchivo(nombre: string, contenido: string, tipo: string) {
  const archivo = new File([contenido], nombre, { type: tipo });
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [archivo] })) {
    return navigator.share({ files: [archivo] }).catch(() => {});
  }
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}

/** Apariencia, categorías, copia de seguridad y, al final, las conexiones. */
export function Ajustes({ categorias, reglas, sincronizacion, alSincronizar }: Props) {
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [tema, setTema] = useState(temaGuardado);
  const ramas = arbol(categorias);
  const editando = ramas.find((r) => r.categoria.id === editandoId);
  const reglasDe = (rama: (typeof ramas)[number]) => reglas.filter((r) => [rama.categoria, ...rama.hijos].some((c) => c.id === r.categoriaId));

  async function crearCategoria() {
    const id = nuevoId();
    await db.categorias.add({ id, nombre: CATEGORIA_NUEVA, padreId: null, emoji: EMOJI_GENERICO, color: colorLibre(categorias) });
    setEditandoId(id);
  }

  async function exportar(formato: 'json' | 'csv') {
    const gastos = await db.gastos.orderBy('fecha').toArray();
    const sinRepetidos = gastos.filter((g) => !g.duplicadoDe);
    if (formato === 'csv') return entregarArchivo(`gastos-${hoy()}.csv`, BOM + aCsv(sinRepetidos, categorias), 'text/csv');
    const respaldo = armarRespaldo(gastos, categorias, reglas);
    return entregarArchivo(`gastos-copia-${hoy()}.json`, JSON.stringify(respaldo), 'application/json');
  }

  async function importar(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!archivo) return;
    try {
      const respaldo = leerRespaldo(await archivo.text());
      if (!confirm(`La copia tiene ${respaldo.gastos.length} gastos. Se suman a los de este celular; los repetidos se actualizan. ¿Importar?`)) return;
      await db.transaction('rw', db.gastos, db.categorias, db.reglas, () =>
        Promise.all([db.gastos.bulkPut(respaldo.gastos), db.categorias.bulkPut(respaldo.categorias), db.reglas.bulkPut(respaldo.reglas)]),
      );
      setAviso(`Listo: se importaron ${respaldo.gastos.length} gastos.`);
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'No se pudo importar la copia.');
    }
  }

  return (
    <>
      <section className="tarjeta ajuste">
        <h2>Apariencia</h2>
        <div className="segmentos ancho" role="group" aria-label="Tema">
          {(Object.keys(TEMAS) as Tema[]).map((t) => (
            <button
              key={t}
              aria-pressed={t === tema}
              onClick={() => {
                guardarTema(t);
                setTema(t);
              }}
            >
              {TEMAS[t]}
            </button>
          ))}
        </div>
        {tema === 'auto' && <p className="ayuda">Sigue al modo claro u oscuro de tu celular.</p>}
      </section>

      <section className="tarjeta ajuste">
        <h2>Categorías</h2>
        <p className="ayuda">Tocá una para cambiarle el nombre, el emoji, sus subcategorías o los textos que la asignan sola.</p>
        <ul className="lista-categorias">
          {ramas.map((rama) => (
            <li key={rama.categoria.id}>
              <button className="gasto" onClick={() => setEditandoId(rama.categoria.id)}>
                <Icono aspecto={aspecto(rama.categoria.id, categorias)} />
                <span className="gasto-centro">
                  <strong>{rama.categoria.nombre}</strong>
                  <small>{[...rama.hijos.map((h) => h.nombre), reglasDe(rama).length === 1 ? '1 texto automático' : `${reglasDe(rama).length} textos automáticos`].join(' · ')}</small>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
        <button onClick={crearCategoria}>+ Nueva categoría</button>
      </section>

      <Automatizaciones categorias={categorias} reglas={reglas} />

      <section className="tarjeta ajuste">
        <h2>Copia de seguridad</h2>
        <p className="ayuda">Si vinculaste tu planilla, la copia se guarda sola ahí. Si no, los gastos están solo en este celular: guardá una copia cada tanto.</p>
        <div className="botones">
          <button onClick={() => exportar('json')}>Guardar copia</button>
          <label className="boton">
            Importar copia
            <input type="file" accept="application/json,.json" hidden onChange={importar} />
          </label>
          <button onClick={() => exportar('csv')}>Exportar a Excel (CSV)</button>
        </div>
        {aviso && <p role="status">{aviso}</p>}
      </section>

      {/* Al final: se configura una sola vez */}
      <Conexion estado={sincronizacion} alCambiar={alSincronizar} />

      <VersionApp />

      {editando && <EditorCategoria categoria={editando.categoria} hijos={editando.hijos} reglas={reglasDe(editando)} alCerrar={() => setEditandoId(null)} />}
    </>
  );
}
