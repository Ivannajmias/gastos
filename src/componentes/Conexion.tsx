import { useState, type ReactNode } from 'react';
import { desuscribir, suscribir } from '../avisos';
import { conectarSplitwise, configurarAvisos, copiaDeLaPlanilla, restaurar, desvincular, estadoGuardado, sincronizar, vincular, vinculo, type EstadoSincronizacion } from '../sincronizar';
import { Hoja } from './Hoja';

interface Props {
  estado: EstadoSincronizacion;
  alCambiar: (estado: EstadoSincronizacion) => void;
}

const ENLACE_GUIA = 'https://github.com/Ivannajmias/gastos/blob/main/INSTALACION.md';
const ENLACE_SPLITWISE = 'https://secure.splitwise.com/apps';

/**
 * Lo que se puede conectar. La sigla y el color arman una insignia propia: no se usan los logos de las marcas.
 * `sobre` es el color de la sigla cuando el texto oscuro de siempre no contrasta con el fondo.
 */
type Servicio = 'itau' | 'santander' | 'splitwise' | 'avisos' | 'planilla';

const SERVICIOS: Record<Servicio, { nombre: string; sigla: string; color: string; sobre?: string; detalle: string }> = {
  itau: { nombre: 'Itaú', sigla: 'it', color: '#ec7000', detalle: 'Tarjeta y transferencias' },
  santander: { nombre: 'Santander', sigla: 'S', color: '#ec0000', sobre: '#ffffff', detalle: 'Tarjeta y transferencias' },
  splitwise: { nombre: 'Splitwise', sigla: 'sw', color: '#1cc29f', detalle: 'Solo tu parte de lo compartido' },
  avisos: { nombre: 'Notificaciones', sigla: '🔔', color: '#a08cf7', detalle: 'Cuando llega un gasto sin categoría' },
  planilla: { nombre: 'Tu planilla', sigla: '▦', color: '#3dbb6f', detalle: 'Donde se guarda la copia de todo' },
};
const BANCOS: Servicio[] = ['itau', 'santander'];

const hora = new Intl.DateTimeFormat('es-UY', { dateStyle: 'short', timeStyle: 'short' });

interface Paso {
  titulo: string;
  cuerpo: ReactNode;
}

function Insignia({ servicio }: { servicio: Servicio }) {
  return (
    <span className="insignia" style={{ background: SERVICIOS[servicio].color, color: SERVICIOS[servicio].sobre }} aria-hidden="true">
      {SERVICIOS[servicio].sigla}
    </span>
  );
}

/** Guía de a un paso por pantalla, con "Atrás" y "Siguiente". El último paso trae su propio botón de terminar. */
function Guia({ servicio, pasos, mensaje, alCerrar }: { servicio: Servicio; pasos: Paso[]; mensaje: string; alCerrar: () => void }) {
  const [indice, setIndice] = useState(0);
  const paso = pasos[Math.min(indice, pasos.length - 1)];
  const ultimo = indice >= pasos.length - 1;

  return (
    <Hoja alCerrar={alCerrar} alDeslizar={(sentido) => setIndice(Math.max(0, Math.min(pasos.length - 1, indice + sentido)))}>
      <div className="guia">
        <div className="guia-cabeza">
          <Insignia servicio={servicio} />
          <h2>{SERVICIOS[servicio].nombre}</h2>
          <button className="redondo" aria-label="Cerrar" onClick={alCerrar}>
            ×
          </button>
        </div>
        {pasos.length > 1 && (
          <p className="guia-progreso" aria-label={`Paso ${indice + 1} de ${pasos.length}`}>
            {pasos.map((_, i) => (
              <span key={i} className={i <= indice ? 'hecho' : ''} />
            ))}
          </p>
        )}
        <h3>{pasos.length > 1 ? `${indice + 1}. ${paso.titulo}` : paso.titulo}</h3>
        <div className="guia-cuerpo">{paso.cuerpo}</div>
        {mensaje && <p role="status">{mensaje}</p>}
        {pasos.length > 1 && (
          <div className="acciones">
            {indice > 0 && <button onClick={() => setIndice(indice - 1)}>Atrás</button>}
            {!ultimo && (
              <button className="principal" onClick={() => setIndice(indice + 1)}>
                Siguiente
              </button>
            )}
          </div>
        )}
      </div>
    </Hoja>
  );
}

/** Ajustes: cada cosa que se conecta es un botón que abre una guía paso a paso. */
export function Conexion({ estado, alCambiar }: Props) {
  const [codigo, setCodigo] = useState('');
  const [claveSplitwise, setClaveSplitwise] = useState('');
  const [ocupada, setOcupada] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [vinculada, setVinculada] = useState(!!vinculo());
  const [abierta, setAbierta] = useState<Servicio | null>(null);

  /** Corre una acción mostrando el resultado o el error en pantalla. */
  async function hacer(accion: () => Promise<string>) {
    setOcupada(true);
    setMensaje('');
    try {
      setMensaje(await accion());
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'Algo salió mal.');
    }
    setOcupada(false);
  }

  const abrir = (servicio: Servicio | null) => {
    setMensaje('');
    setAbierta(servicio);
  };

  const conectar = () =>
    hacer(async () => {
      alCambiar(await vincular(codigo));
      setVinculada(true);
      setCodigo('');
      return 'Listo, quedó conectado. Los gastos nuevos van a entrar solos.';
    });

  const actualizar = () =>
    hacer(async () => {
      alCambiar(await sincronizar());
      return 'Actualizado.';
    });

  const recuperar = () =>
    hacer(async () => {
      const copia = await copiaDeLaPlanilla();
      if (!copia) return 'Tu planilla todavía no tiene una copia guardada.';
      if (!confirm(`La copia de tu planilla tiene ${copia.gastos.length} gastos. Se suman a los de este celular. ¿Restaurar?`)) return '';
      alCambiar(await restaurar(copia));
      return `Listo: se restauraron ${copia.gastos.length} gastos.`;
    });

  const splitwise = (clave: string) =>
    hacer(async () => {
      if (!clave && !confirm('¿Desconectar Splitwise? Los gastos que ya llegaron no se borran.')) return '';
      alCambiar(await conectarSplitwise(clave));
      setClaveSplitwise('');
      return clave ? 'Splitwise conectado. De cada gasto compartido cuento solo tu parte.' : 'Splitwise desconectado.';
    });

  const avisos = (activar: boolean) =>
    hacer(async () => {
      if (activar) {
        alCambiar(await configurarAvisos(await suscribir(estado.clavePush)));
        return 'Listo. Te aviso cuando llegue un gasto que no sé de qué es.';
      }
      await desuscribir();
      alCambiar(await configurarAvisos(''));
      return 'Notificaciones apagadas.';
    });

  function desconectar() {
    if (!confirm('¿Desconectar la app de tu planilla? Los gastos que ya están en el celular no se borran.')) return;
    desvincular();
    setVinculada(false);
    alCambiar(estadoGuardado());
    abrir(null);
  }

  const conectado: Record<Servicio, boolean> = { itau: vinculada, santander: vinculada, planilla: vinculada, splitwise: estado.splitwise, avisos: estado.avisos };

  /** Los pasos para dejar la planilla andando; los comparten los bancos, Splitwise y las notificaciones. */
  const pasosPlanilla: Paso[] = [
    {
      titulo: 'Copiá tu planilla',
      cuerpo: (
        <>
          <p>La app lee los avisos desde una planilla de Google que queda en tu Drive. Solo vos la ves.</p>
          <p>Abrí la guía y seguí la parte "Tu planilla". Se hace una sola vez, desde una computadora es más cómodo.</p>
          <a className="boton" href={ENLACE_GUIA} target="_blank" rel="noreferrer">
            Abrir la guía
          </a>
        </>
      ),
    },
    {
      titulo: 'Dale permiso',
      cuerpo: (
        <>
          <p>
            En la planilla, tocá el menú <strong>Gastos</strong> y después <strong>Configurar</strong>.
          </p>
          <p>
            Google muestra un cartel de "app no verificada". Es normal: la planilla es tuya. Tocá <strong>Avanzado</strong> y después <strong>Ir a Gastos</strong>.
          </p>
        </>
      ),
    },
    {
      titulo: 'Pegá el código',
      cuerpo: (
        <>
          <p>
            En la planilla, menú <strong>Gastos</strong> y después <strong>Ver código de vinculación</strong>. Copialo y pegalo acá.
          </p>
          <textarea aria-label="Código de vinculación" rows={3} placeholder="GASTOS1.…" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          <button className="principal" disabled={ocupada || !codigo.trim()} onClick={conectar}>
            {ocupada ? 'Conectando…' : 'Conectar'}
          </button>
        </>
      ),
    },
  ];

  const pasoAvisosDelBanco = (banco: string): Paso => ({
    titulo: 'Pedile al banco que te avise',
    cuerpo: (
      <>
        <p>
          En la app o la web de {banco}, activá los avisos por mail de cada compra y transferencia. Tienen que llegar a tu Gmail.
        </p>
        <p className="ayuda">
          ¿Te llegan a otro mail? En la{' '}
          <a href={ENLACE_GUIA} target="_blank" rel="noreferrer">
            guía
          </a>{' '}
          está cómo reenviarlos.
        </p>
      </>
    ),
  });

  function pasosDe(servicio: Servicio): Paso[] {
    const { nombre } = SERVICIOS[servicio];

    if (BANCOS.includes(servicio)) {
      if (!vinculada) return [pasoAvisosDelBanco(nombre), ...pasosPlanilla];
      return [
        {
          titulo: `${nombre} está conectado`,
          cuerpo: (
            <>
              <p>Cada aviso de {nombre} que llegue a tu Gmail entra solo, como mucho media hora después.</p>
              <p className="ayuda">Si no aparece ninguno, revisá que el banco te esté mandando los avisos por mail.</p>
              <button className="principal" disabled={ocupada} onClick={actualizar}>
                {ocupada ? 'Buscando…' : 'Buscar gastos ahora'}
              </button>
            </>
          ),
        },
      ];
    }

    if (servicio === 'splitwise') {
      if (estado.splitwise) {
        return [
          {
            titulo: 'Splitwise está conectado',
            cuerpo: (
              <>
                <p>De cada gasto compartido cuento solo tu parte. Los pagos entre amigos no se cuentan.</p>
                <button className="peligro" disabled={ocupada} onClick={() => splitwise('')}>
                  Desconectar Splitwise
                </button>
              </>
            ),
          },
        ];
      }
      const propios: Paso[] = [
        {
          titulo: 'Entrá a Splitwise',
          cuerpo: (
            <>
              <p>Abrí esta página e iniciá sesión con tu cuenta de Splitwise.</p>
              <a className="boton" href={ENLACE_SPLITWISE} target="_blank" rel="noreferrer">
                Abrir Splitwise
              </a>
            </>
          ),
        },
        {
          titulo: 'Creá una clave',
          cuerpo: (
            <>
              <p>
                Tocá <strong>Register your application</strong>. Poné "Gastos" de nombre y completá el resto con cualquier dato. Aceptá y guardá.
              </p>
              <p>
                Al guardar aparece un texto largo llamado <strong>API key</strong>. Copialo.
              </p>
            </>
          ),
        },
        {
          titulo: 'Pegá la clave',
          cuerpo: (
            <>
              <p>La clave se guarda en tu planilla, nunca en la app.</p>
              <input
                type="password"
                aria-label="Clave de Splitwise"
                placeholder="API key"
                autoComplete="off"
                value={claveSplitwise}
                onChange={(e) => setClaveSplitwise(e.target.value)}
              />
              <button className="principal" disabled={ocupada || !claveSplitwise.trim()} onClick={() => splitwise(claveSplitwise.trim())}>
                {ocupada ? 'Conectando…' : 'Conectar Splitwise'}
              </button>
            </>
          ),
        },
      ];
      return vinculada ? propios : [...pasosPlanilla, ...propios];
    }

    if (servicio === 'avisos') {
      if (!vinculada) return pasosPlanilla;
      return [
        {
          titulo: estado.avisos ? 'Notificaciones activadas' : 'Activar notificaciones',
          cuerpo: (
            <>
              <p>Cuando llega un gasto que no sé de qué es, te aviso en el celular para que le pongas categoría.</p>
              <p className="ayuda">En iPhone solo funciona con la app instalada en la pantalla de inicio.</p>
              <button className={estado.avisos ? 'peligro' : 'principal'} disabled={ocupada || !estado.clavePush} onClick={() => avisos(!estado.avisos)}>
                {estado.avisos ? 'Apagar notificaciones' : 'Avisarme'}
              </button>
            </>
          ),
        },
      ];
    }

    return [
      {
        titulo: 'Tu planilla',
        cuerpo: (
          <>
            <p>{estado.ultima ? `Última actualización: ${hora.format(estado.ultima)}.` : 'Todavía no se actualizó.'} Ahí se guarda una copia de todo.</p>
            {estado.aviso && <p className="error">{estado.aviso}</p>}
            <div className="botones">
              <button className="principal" disabled={ocupada} onClick={actualizar}>
                {ocupada ? 'Actualizando…' : 'Actualizar ahora'}
              </button>
              <button disabled={ocupada} onClick={recuperar}>
                Restaurar desde la planilla
              </button>
              <button className="peligro" disabled={ocupada} onClick={desconectar}>
                Desconectar
              </button>
            </div>
            {estado.revisar.length > 0 && (
              <details>
                <summary>{estado.revisar.length === 1 ? 'Hay 1 mail del banco que no pude leer' : `Hay ${estado.revisar.length} mails del banco que no pude leer`}</summary>
                <p className="ayuda">Si alguno era un gasto, cargalo a mano con el botón +. Están anotados en la hoja "Revisar" de tu planilla.</p>
                <ul>
                  {estado.revisar.map((mail) => (
                    <li key={mail.id}>
                      <strong>{mail.asunto || 'Sin asunto'}</strong>
                      <small>
                        {' '}
                        · {mail.fecha} · {mail.motivo}
                      </small>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ),
      },
    ];
  }

  const visibles = (Object.keys(SERVICIOS) as Servicio[]).filter((s) => s !== 'planilla' || vinculada);

  return (
    <section className="tarjeta ajuste">
      <h2>Conexiones</h2>
      <p className="ayuda">Opcional. Para que los gastos entren solos, sin cargarlos a mano. Se hace una sola vez.</p>
      <ul className="conexiones">
        {visibles.map((servicio) => (
          <li key={servicio}>
            <button className="conexion" onClick={() => abrir(servicio)}>
              <Insignia servicio={servicio} />
              <span className="gasto-centro">
                <strong>{SERVICIOS[servicio].nombre}</strong>
                <small>{SERVICIOS[servicio].detalle}</small>
              </span>
              <span className={conectado[servicio] ? 'estado-conexion listo' : 'estado-conexion'}>{conectado[servicio] ? '✓ Conectado' : 'Conectar'}</span>
            </button>
          </li>
        ))}
      </ul>
      {estado.revisar.length > 0 && vinculada && (
        <button className="enlace" onClick={() => abrir('planilla')}>
          {estado.revisar.length === 1 ? 'Hay 1 mail del banco que no pude leer' : `Hay ${estado.revisar.length} mails del banco que no pude leer`}
        </button>
      )}
      {/* La clave cambia al conectar, para que la guía vuelva a empezar con los pasos que quedan */}
      {abierta && <Guia key={`${abierta}-${conectado[abierta]}-${vinculada}`} servicio={abierta} pasos={pasosDe(abierta)} mensaje={mensaje} alCerrar={() => abrir(null)} />}
    </section>
  );
}
