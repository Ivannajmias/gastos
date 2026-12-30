import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Clasificador } from './componentes/Clasificador';
import { Repetidos } from './componentes/Repetidos';
import { SelectorPeriodo } from './componentes/SelectorPeriodo';
import { posiblesDuplicados } from './dominio/duplicados';
import { FormularioGasto } from './componentes/FormularioGasto';
import { db, sinClasificar, type Gasto } from './db';
import { hoy, mesDe, moverMes, nombreMesCorto } from './dominio/formato';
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
const ORDEN = Object.keys(PESTANAS) as Pestana[];
/** Cuánto hay que arrastrar el dedo, en píxeles, para que cuente como deslizar entre pestañas. */
const RECORRIDO_MINIMO = 70;
/** El arrastre tiene que ser bastante más horizontal que vertical, para no confundirlo con desplazar la página. */
const VECES_MAS_HORIZONTAL = 2;
/** Zonas donde el dedo ya hace otra cosa: recorrer un gráfico o escribir. */
/** Con una hoja abierta (.fondo) no se cambia de pestaña: el gesto es de la hoja. */
const SIN_DESLIZAR = '.fondo, .ritmo, .barras, input, textarea, select';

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
  const [eligiendoPeriodo, setEligiendoPeriodo] = useState(false);
  // No se puede avanzar más allá del período en curso
  const esElUltimo = anual ? anio >= hoy().slice(0, 4) : mes >= mesDe(hoy());

  const sinCategoria = pendientes?.length ?? 0;
  const cosas = sinCategoria + parejas.length;
  /** Una sola fila para todos los pendientes: abre la bandeja y, al cerrarla, los repetidos. */
  const invitacion = cosas > 0 && (
    <button className="invitacion" onClick={() => (sinCategoria ? setClasificando(true) : setUniendo(true))}>
      <span>
        <strong>{cosas === 1 ? 'Hay 1 gasto para ordenar' : `Hay ${cosas} gastos para ordenar`}</strong>
        <small>
          {[sinCategoria > 0 && `${sinCategoria} sin categoría`, parejas.length > 0 && (parejas.length === 1 ? '1 que parece repetido' : `${parejas.length} que parecen repetidos`)]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </span>
      <span aria-hidden="true">›</span>
    </button>
  );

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

  const [toque, setToque] = useState<{ x: number; y: number } | null>(null);
  /** Deslizar hacia un costado pasa a la pestaña de ese lado. */
  function alSoltar(x: number, y: number) {
    setToque(null);
    if (!toque) return;
    const horizontal = x - toque.x;
    if (Math.abs(horizontal) < RECORRIDO_MINIMO || Math.abs(horizontal) < Math.abs(y - toque.y) * VECES_MAS_HORIZONTAL) return;
    const destino = ORDEN[ORDEN.indexOf(pestana) + (horizontal < 0 ? 1 : -1)];
    if (destino) setPestana(destino);
  }

  function verCategoria(categoriaId: string) {
    setFiltros({ ...FILTROS_VACIOS, categoriaId });
    setPestana('gastos');
  }

  // Ajustes no carga gastos: ahí el botón + sobra
  const conBoton = pestana !== 'ajustes';

  return (
    <>
      <header className="barra">
        {pestana === 'ajustes' ? (
          <h1>Ajustes</h1>
        ) : (
          <div className="encabezado">
            <button className="redondo" aria-label={anual ? 'Año anterior' : 'Mes anterior'} onClick={() => mover(-1)}>
              ‹
            </button>
            <button className="titulo-periodo" aria-label={`Elegir período. Viendo ${anual ? anio : `${nombreMesCorto(mes)} de ${anio}`}`} onClick={() => setEligiendoPeriodo(true)}>
              <h1>
                {!anual && <span className="capital">{nombreMesCorto(mes)}</span>}
                <span className={anual ? '' : 'anio'}>{anio}</span>
              </h1>
              <span className="chevron" aria-hidden="true">
                ▾
              </span>
            </button>
            <button className="redondo" aria-label={anual ? 'Año siguiente' : 'Mes siguiente'} disabled={esElUltimo} onClick={() => mover(1)}>
              ›
            </button>
          </div>
        )}
      </header>

      <main
        className={conBoton ? 'con-boton' : undefined}
        onTouchStart={(e) => setToque((e.target as Element).closest(SIN_DESLIZAR) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => alSoltar(e.changedTouches[0].clientX, e.changedTouches[0].clientY)}
        onTouchCancel={() => setToque(null)}
      >
        {pestana === 'gastos' && invitacion}
        {pestana === 'inicio' && anual && (
          <Anual
            key={anio}
            gastos={gastos}
            previos={previos}
            categorias={categorias}
            anio={anio}
            invitacion={invitacion}
            alVerCategoria={verCategoria}
            alVerMes={(elegido) => {
              setMes(elegido);
              setAnual(false);
            }}
          />
        )}
        {pestana === 'inicio' && !anual && <Inicio key={mes} gastos={gastos} previos={previos} categorias={categorias} mes={mes} invitacion={invitacion} alVerCategoria={verCategoria} />}
        {pestana === 'gastos' && <Gastos gastos={gastos} categorias={categorias} filtros={filtros} alFiltrar={setFiltros} alEditar={setEditando} />}
        {pestana === 'ajustes' && <Ajustes categorias={categorias} reglas={reglas} sincronizacion={sincronizacion} alSincronizar={setSincronizacion} />}
      </main>

      {conBoton && (
        <button className="agregar" aria-label="Agregar gasto" onClick={() => setEditando('nuevo')}>
          {/* Dibujado y no un "+" de texto: la letra no queda centrada en el círculo */}
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </button>
      )}

      <nav className="pestanas">
        {ORDEN.map((p) => (
          <button key={p} aria-current={p === pestana} onClick={() => setPestana(p)}>
            {PESTANAS[p]}
          </button>
        ))}
      </nav>

      {uniendo && <Repetidos parejas={parejas} alCerrar={() => setUniendo(false)} />}

      {clasificando && (
        <Clasificador
          pendientes={pendientes ?? []}
          categorias={categorias}
          alCerrar={() => {
            setClasificando(false);
            // Después de las categorías, sigue con los que parecen repetidos
            if (yaAviso && parejas.length > 0) setUniendo(true);
          }}
        />
      )}

      {eligiendoPeriodo && (
        <SelectorPeriodo
          mes={mes}
          anual={anual}
          visible={visible}
          alElegirMes={(elegido) => {
            setMes(elegido);
            setAnual(false);
            setEligiendoPeriodo(false);
          }}
          alElegirAnio={(elegido) => {
            setMes(`${elegido}-${mes.slice(5)}`);
            setAnual(true);
            setEligiendoPeriodo(false);
          }}
          alCerrar={() => setEligiendoPeriodo(false)}
        />
      )}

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
