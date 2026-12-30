import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Clasificador } from './componentes/Clasificador';
import { Repetidos } from './componentes/Repetidos';
import { posiblesDuplicados } from './dominio/duplicados';
import { FormularioGasto } from './componentes/FormularioGasto';
import { db, sinClasificar, type Gasto } from './db';
import { hoy, mesDe, moverMes, nombreMes } from './dominio/formato';
import { Ajustes } from './pantallas/Ajustes';
import { Anual } from './pantallas/Anual';
import { Gastos } from './pantallas/Gastos';
import { Inicio } from './pantallas/Inicio';
import { FILTROS_VACIOS } from './dominio/resumen';
import { mostrarPendientes } from './avisos';
import { estadoGuardado, sincronizar } from './sincronizar';

const MESES_DEL_ANIO = 12;
const PESTANAS = { inicio: 'Inicio', gastos: 'Movimientos', ajustes: 'Ajustes' };
type Pestana = keyof typeof PESTANAS;

/** Un gasto del banco unido a su gemelo de Splitwise no se muestra ni se suma. */
const visible = (gasto: Gasto) => !gasto.duplicadoDe;

export default function App() {
  const [pestana, setPestana] = useState<Pestana>('inicio');
  // Cada pestaña arranca desde arriba
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pestana]);
  const [mes, setMes] = useState(mesDe(hoy()));
  // Con la vista por año, el período es todo el año del mes elegido
  const [anual, setAnual] = useState(false);
  const anio = mes.slice(0, 4);
  const periodo = anual ? anio : mes;
  const periodoPrevio = anual ? String(Number(anio) - 1) : moverMes(mes, -1);
  // Sirve para "AAAA" y para "AAAA-MM": las fechas son texto y todas las del período empiezan igual
  const delPeriodo = (cual: string) => db.gastos.where('fecha').startsWith(`${cual}-`).filter(visible).toArray();
  const [editando, setEditando] = useState<Gasto | 'nuevo' | null>(null);
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);

  const categorias = useLiveQuery(() => db.categorias.toArray(), []) ?? [];
  const reglas = useLiveQuery(() => db.reglas.toArray(), []) ?? [];
  const gastos = useLiveQuery(() => delPeriodo(periodo), [periodo]) ?? [];
  const previos = useLiveQuery(() => delPeriodo(periodoPrevio), [periodoPrevio]) ?? [];
  const mover = (sentido: number) => setMes(moverMes(mes, sentido * (anual ? MESES_DEL_ANIO : 1)));

  const pendientes = useLiveQuery(sinClasificar, []);
  const [clasificando, setClasificando] = useState(false);
  const [uniendo, setUniendo] = useState(false);
  const parejas = useLiveQuery(async () => posiblesDuplicados(await db.gastos.where('fecha').above('').filter((g) => g.origen !== 'efectivo').toArray()), []) ?? [];
  const [yaAviso, setYaAviso] = useState(false);

  // Al entrar, si hay gastos que la app no supo categorizar, pregunta una sola vez.
  useEffect(() => {
    if (yaAviso || !pendientes) return;
    setYaAviso(true);
    setClasificando(pendientes.length > 0);
  }, [pendientes, yaAviso]);

  const [sincronizacion, setSincronizacion] = useState(estadoGuardado);

  // Trae lo nuevo al abrir y cada vez que la app vuelve a estar en pantalla. Sin conexión, sigue con lo que tiene.
  useEffect(() => {
    const traer = () => {
      if (document.visibilityState === 'visible') sincronizar().then(setSincronizacion, () => {});
    };
    traer();
    document.addEventListener('visibilitychange', traer);
    return () => document.removeEventListener('visibilitychange', traer);
  }, []);

  useEffect(() => mostrarPendientes(pendientes?.length ?? 0), [pendientes]);

  function verCategoria(categoriaId: string) {
    setFiltros({ ...FILTROS_VACIOS, categoriaId });
    setPestana('gastos');
  }

  return (
    <>
      <header className="barra">
        {pestana === 'ajustes' ? (
          <h1>Ajustes</h1>
        ) : (
          <>
            <div className="mes">
              <button aria-label={anual ? 'Año anterior' : 'Mes anterior'} onClick={() => mover(-1)}>
                ‹
              </button>
              <h1>{anual ? anio : nombreMes(mes)}</h1>
              <button aria-label={anual ? 'Año siguiente' : 'Mes siguiente'} onClick={() => mover(1)}>
                ›
              </button>
            </div>
            <div className="segmentos centrado periodo" role="group" aria-label="Período">
              <button aria-pressed={!anual} onClick={() => setAnual(false)}>
                Mes
              </button>
              <button aria-pressed={anual} onClick={() => setAnual(true)}>
                Año
              </button>
            </div>
          </>
        )}
      </header>

      <main>
        {pestana !== 'ajustes' && parejas.length > 0 && (
          <button className="aviso" onClick={() => setUniendo(true)}>
            <span aria-hidden="true">🔗</span>
            <span>
              <strong>{parejas.length === 1 ? 'Hay 1 gasto que parece repetido' : `Hay ${parejas.length} gastos que parecen repetidos`}</strong>
              <small>Está en tu banco y en Splitwise. Tocá para revisar</small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        )}
        {pestana !== 'ajustes' && !!pendientes?.length && (
          <button className="aviso" onClick={() => setClasificando(true)}>
            <span aria-hidden="true">📬</span>
            <span>
              <strong>{pendientes.length === 1 ? 'Hay 1 gasto' : `Hay ${pendientes.length} gastos`} sin categoría</strong>
              <small>Tocá para decirme de qué son</small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        )}
        {pestana === 'inicio' && anual && (
          <Anual
            key={anio}
            gastos={gastos}
            previos={previos}
            categorias={categorias}
            anio={anio}
            alVerCategoria={verCategoria}
            alVerMes={(elegido) => {
              setMes(elegido);
              setAnual(false);
            }}
          />
        )}
        {pestana === 'inicio' && !anual && <Inicio key={mes} gastos={gastos} previos={previos} categorias={categorias} mes={mes} alVerCategoria={verCategoria} />}
        {pestana === 'gastos' && <Gastos gastos={gastos} categorias={categorias} filtros={filtros} alFiltrar={setFiltros} alEditar={setEditando} />}
        {pestana === 'ajustes' && <Ajustes categorias={categorias} reglas={reglas} sincronizacion={sincronizacion} alSincronizar={setSincronizacion} />}
      </main>

      {pestana !== 'ajustes' && (
        <button className="agregar" aria-label="Agregar gasto" onClick={() => setEditando('nuevo')}>
          +
        </button>
      )}

      <nav className="pestanas">
        {(Object.keys(PESTANAS) as Pestana[]).map((p) => (
          <button key={p} aria-current={p === pestana} onClick={() => setPestana(p)}>
            {PESTANAS[p]}
          </button>
        ))}
      </nav>

      {uniendo && <Repetidos parejas={parejas} alCerrar={() => setUniendo(false)} />}

      {clasificando && <Clasificador pendientes={pendientes ?? []} categorias={categorias} alCerrar={() => setClasificando(false)} />}

      {editando && (
        <FormularioGasto
          gasto={editando === 'nuevo' ? null : editando}
          categorias={categorias}
          reglas={reglas}
          alCerrar={() => setEditando(null)}
        />
      )}
    </>
  );
}
