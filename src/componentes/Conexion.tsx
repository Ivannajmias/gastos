import { useState } from 'react';
import { desuscribir, suscribir } from '../avisos';
import { conectarSplitwise, configurarAvisos, copiaDeLaPlanilla, restaurar, desvincular, estadoGuardado, sincronizar, vincular, vinculo, type EstadoSincronizacion } from '../sincronizar';

interface Props {
  estado: EstadoSincronizacion;
  alCambiar: (estado: EstadoSincronizacion) => void;
}

const hora = new Intl.DateTimeFormat('es-UY', { dateStyle: 'short', timeStyle: 'short' });

/** Ajustes: vincular la app con la planilla, actualizar a mano y ver los mails que no se pudieron leer. */
export function Conexion({ estado, alCambiar }: Props) {
  const [codigo, setCodigo] = useState('');
  const [claveSplitwise, setClaveSplitwise] = useState('');
  const [ocupada, setOcupada] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [vinculada, setVinculada] = useState(!!vinculo());

  /** Corre una acción mostrando el error en pantalla si falla. */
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

  const conectar = () =>
    hacer(async () => {
      alCambiar(await vincular(codigo));
      setVinculada(true);
      setCodigo('');
      return 'Listo, la app quedó vinculada con tu planilla.';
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
    if (!confirm('¿Desvincular la app de tu planilla? Los gastos que ya están en el celular no se borran.')) return;
    desvincular();
    setVinculada(false);
    alCambiar(estadoGuardado());
  }

  return (
    <section className="tarjeta ajuste">
      <h2>Conexiones</h2>
      {vinculada ? (
        <>
          <p className="ayuda">
            Vinculada ✓ {estado.ultima && `· Última actualización: ${hora.format(estado.ultima)}`}
            <br />
            Los avisos de Itaú y Santander que lleguen a tu Gmail entran solos, y se guarda una copia de todo en tu planilla.
          </p>
          <div className="botones">
            <button className="principal" disabled={ocupada} onClick={actualizar}>
              {ocupada ? 'Actualizando…' : 'Actualizar ahora'}
            </button>
            <button disabled={ocupada} onClick={recuperar}>
              Restaurar desde la planilla
            </button>
            <button className="peligro" disabled={ocupada} onClick={desconectar}>
              Desvincular
            </button>
          </div>
          {estado.aviso && <p className="error">{estado.aviso}</p>}

          <h3>Splitwise</h3>
          {estado.splitwise ? (
            <div className="botones">
              <span>Conectado ✓</span>
              <button className="peligro" disabled={ocupada} onClick={() => splitwise('')}>
                Desconectar Splitwise
              </button>
            </div>
          ) : (
            <>
              <p className="ayuda">
                Opcional. Si compartís gastos, cuento solo tu parte. Conseguís la clave en secure.splitwise.com/apps: registrá una aplicación (cualquier
                nombre) y copiá la "API key".
              </p>
              <input
                type="password"
                aria-label="Clave de Splitwise"
                placeholder="Clave (API key)"
                autoComplete="off"
                value={claveSplitwise}
                onChange={(e) => setClaveSplitwise(e.target.value)}
              />
              <button disabled={ocupada || !claveSplitwise.trim()} onClick={() => splitwise(claveSplitwise.trim())}>
                Conectar Splitwise
              </button>
            </>
          )}

          <h3>Notificaciones</h3>
          <div className="botones">
            {estado.avisos ? <span>Activadas ✓</span> : <span className="ayuda">Opcional. Un aviso en el celular cuando llega un gasto sin categoría.</span>}
            <button className={estado.avisos ? 'peligro' : ''} disabled={ocupada || !estado.clavePush} onClick={() => avisos(!estado.avisos)}>
              {estado.avisos ? 'Apagar notificaciones' : 'Avisarme'}
            </button>
          </div>

          {estado.revisar.length > 0 && (
            <details>
              <summary>
                {estado.revisar.length === 1 ? 'Hay 1 mail del banco que no pude leer' : `Hay ${estado.revisar.length} mails del banco que no pude leer`}
              </summary>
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
      ) : (
        <>
          <p className="ayuda">
            Para que los gastos del banco lleguen solos, pegá acá el código que te muestra tu planilla en el menú Gastos &gt; Ver código de vinculación.
          </p>
          <textarea aria-label="Código de vinculación" rows={3} placeholder="GASTOS1.…" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          <button className="principal" disabled={ocupada || !codigo.trim()} onClick={conectar}>
            {ocupada ? 'Vinculando…' : 'Vincular'}
          </button>
        </>
      )}
      {mensaje && <p role="status">{mensaje}</p>}
    </section>
  );
}
