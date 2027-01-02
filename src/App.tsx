import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { AvisoActualizacion } from './componentes/Actualizacion';
import { Clasificador } from './componentes/Clasificador';
import { Repetidos } from './componentes/Repetidos';
import { SelectorPeriodo } from './componentes/SelectorPeriodo';
import { posiblesDuplicados } from './dominio/duplicados';
import { clavePareja } from './dominio/preguntados';
import { FormularioGasto } from './componentes/FormularioGasto';
import { PREFIJO_RAPIDO } from './contrato';
import { db, sinClasificar, type Gasto } from './db';
import { hoy, mesDe, moverMes, nombreMesCorto } from './dominio/formato';
import { Ajustes } from './pantallas/Ajustes';
import { Anual } from './pantallas/Anual';
import { Gastos } from './pantallas/Gastos';
import { Inicio } from './pantallas/Inicio';
import { FILTROS_VACIOS } from './dominio/resumen';
import { mostrarPendientes } from './avisos';
import { useAtras } from './navegacion';
import { CLAVE_GASTOS_PREGUNTADOS, CLAVE_PAREJAS_PREGUNTADAS, usePreguntados } from './preguntados';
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
const idDe = (gasto: Gasto) => gasto.id;
/** Un período es "AAAA" (año) o "AAAA-MM" (mes). */
const LARGO_ANIO = 4;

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
  // Van juntos con su período: al cambiar de mes, useLiveQuery sigue dando lo anterior hasta que llega lo nuevo,
  // y un gasto del día 31 dibujado en un mes de 30 rompía la pantalla
  const datos = useLiveQuery(async () => ({ periodo, gastos: await delPeriodo(periodo), previos: await delPeriodo(periodoPrevio) }), [periodo, periodoPrevio]);
  const gastos = datos?.gastos ?? [];
  const datosAnuales = datos?.periodo.length === LARGO_ANIO;
  const mover = (sentido: number) => setMes(moverMes(mes, sentido * (anual ? MESES_DEL_ANIO : 1)));

  const pendientes = useLiveQuery(sinClasificar, []);
  // 'nuevos': la bandeja se abrió sola, con los que nunca se preguntaron. 'todos': la abrió la persona, con todo lo pendiente
  const [clasificando, setClasificando] = useState<'nuevos' | 'todos' | null>(null);
  // Los que la persona salteó desde que abrió la bandeja: no vuelven a pasar en esa misma vuelta
  const [salteados, setSalteados] = useState<string[]>([]);
  // 'nuevas': solo las parejas por las que nunca se preguntó. 'todas': también las que quedaron sin responder
  const [uniendo, setUniendo] = useState<'nuevas' | 'todas' | null>(null);
  const parejas = useLiveQuery(async () => posiblesDuplicados(await db.gastos.where('fecha').above('').filter((g) => g.origen !== 'efectivo').toArray()), []);
  // Cada gasto y cada pareja se pregunta una sola vez: lo ya preguntado no vuelve a salir solo
  const gastosPorPreguntar = usePreguntados(CLAVE_GASTOS_PREGUNTADOS, pendientes, idDe);
  const parejasPorPreguntar = usePreguntados(CLAVE_PAREJAS_PREGUNTADAS, parejas, clavePareja);
  const parejasSinResponder = (parejas?.length ?? 0) - parejasPorPreguntar.nuevos.length;
  const [eligiendoPeriodo, setEligiendoPeriodo] = useState(false);
  // No se puede avanzar más allá del período en curso
  const esElUltimo = anual ? anio >= hoy().slice(0, 4) : mes >= mesDe(hoy());

  // Todo lo que sigue sin categoría queda en el cartel, aunque ya se haya preguntado por ello
  const sinCategoria = pendientes?.length ?? 0;
  const repetidos = parejasPorPreguntar.nuevos.length;
  const cosas = sinCategoria + repetidos;
  // Lo cargado a mano en la app sin categoría fue decisión de la persona: no dispara la bandeja. Atajos no la pregunta, así que sí
  const recienLlegados = gastosPorPreguntar.nuevos.filter((g) => g.origen !== 'efectivo' || g.id.startsWith(PREFIJO_RAPIDO));
  const enBandeja = (clasificando === 'todos' ? (pendientes ?? []) : gastosPorPreguntar.nuevos).filter((g) => !salteados.includes(g.id));
  /** Una sola fila para todo lo pendiente, solo en Movimientos: abre la bandeja y, al cerrarla, los repetidos. */
  const invitacion = cosas > 0 && (
    <button className="invitacion" onClick={() => (sinCategoria ? setClasificando('todos') : setUniendo('nuevas'))}>
      <span>
        <strong>{cosas === 1 ? 'Hay 1 gasto para ordenar' : `Hay ${cosas} gastos para ordenar`}</strong>
        <small>
          {[sinCategoria > 0 && `${sinCategoria} sin categoría`, repetidos > 0 && (repetidos === 1 ? '1 que parece repetido' : `${repetidos} que parecen repetidos`)]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </span>
      <span aria-hidden="true">›</span>
    </button>
  );

  // La bandeja se abre sola una única vez por cada gasto que llega; después queda en el cartel. Primero las categorías y después los repetidos.
  useEffect(() => {
    if (clasificando || uniendo || !pendientes || !parejas) return;
    if (recienLlegados.length) setClasificando('nuevos');
    else if (repetidos) setUniendo('nuevas');
  }, [pendientes, parejas, clasificando, uniendo]);

  /** Al cerrar la bandeja, lo que quedó sin ver ya tuvo su turno: no vuelve a abrirla, pero sigue en el cartel. */
  function cerrarBandeja() {
    gastosPorPreguntar.marcar(gastosPorPreguntar.nuevos);
    setClasificando(null);
    setSalteados([]);
    // Después de las categorías, sigue con los que parecen repetidos
    if (repetidos) setUniendo('nuevas');
  }

  /** Lo mismo con los repetidos: lo que se cerró sin responder queda para revisar desde Movimientos. */
  function cerrarRepetidos() {
    parejasPorPreguntar.marcar(parejasPorPreguntar.nuevos);
    setUniendo(null);
  }

  // El botón Atrás del celular deshace lo último antes de salir: primero las hojas (ver Hoja), después esto
  useAtras(pestana !== 'inicio', () => setPestana('inicio'));
  useAtras(anual || mes !== mesDe(hoy()), () => {
    setMes(mesDe(hoy()));
    setAnual(false);
  });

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
        <AvisoActualizacion />
        {pestana === 'gastos' && invitacion}
        {pestana === 'inicio' && datos && datosAnuales && (
          <Anual
            key={datos.periodo}
            gastos={gastos}
            previos={datos.previos}
            categorias={categorias}
            anio={datos.periodo}
            alVerCategoria={verCategoria}
            alVerMes={(elegido) => {
              setMes(elegido);
              setAnual(false);
            }}
          />
        )}
        {pestana === 'inicio' && datos && !datosAnuales && <Inicio key={datos.periodo} gastos={gastos} previos={datos.previos} categorias={categorias} mes={datos.periodo} alVerCategoria={verCategoria} />}
        {pestana === 'gastos' && <Gastos gastos={gastos} categorias={categorias} filtros={filtros} alFiltrar={setFiltros} alEditar={setEditando} />}
        {pestana === 'gastos' && parejasSinResponder > 0 && (
          <button className="repasar" onClick={() => setUniendo('todas')}>
            {parejasSinResponder === 1 ? 'Hay 1 gasto que parece repetido. Revisar' : `Hay ${parejasSinResponder} gastos que parecen repetidos. Revisar`}
          </button>
        )}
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

      {uniendo && (
        <Repetidos
          parejas={uniendo === 'todas' ? (parejas ?? []) : parejasPorPreguntar.nuevos}
          alSaltar={(pareja) => parejasPorPreguntar.marcar([pareja])}
          alCerrar={cerrarRepetidos}
        />
      )}

      {clasificando && (
        <Clasificador
          pendientes={enBandeja}
          sinResponder={sinCategoria - enBandeja.length}
          categorias={categorias}
          alSaltar={(gasto) => {
            gastosPorPreguntar.marcar([gasto]);
            setSalteados([...salteados, gasto.id]);
          }}
          alCerrar={cerrarBandeja}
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
