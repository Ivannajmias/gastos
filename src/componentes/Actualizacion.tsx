import { useState } from 'react';
import { actualizar, buscarActualizacion, useVersionNueva } from '../actualizacion';

const TEXTOS = {
  aviso: 'Hay una versión nueva',
  detalle: 'Tus gastos no se tocan.',
  actualizar: 'Actualizar',
  buscar: 'Buscar actualización',
  buscando: 'Buscando…',
  alDia: 'Ya tenés la última versión.',
  sinRespuesta: 'No pude buscar. Revisá la conexión y probá de nuevo.',
};

/** Aviso que aparece solo cuando hay una versión nueva descargada; el botón recarga la app con ella. */
export function AvisoActualizacion() {
  if (!useVersionNueva()) return null;
  return (
    <div className="aviso-version" role="status">
      <span>
        <strong>{TEXTOS.aviso}</strong>
        <small>{TEXTOS.detalle}</small>
      </span>
      <button className="principal" onClick={() => actualizar()}>
        {TEXTOS.actualizar}
      </button>
    </div>
  );
}

/** Para Ajustes: dice de cuándo es la versión instalada y deja buscar una nueva a mano. */
export function VersionApp() {
  const hayNueva = useVersionNueva();
  const [estado, setEstado] = useState<'' | 'buscando' | 'alDia' | 'sinRespuesta'>('');

  /** Pregunta al servidor; si hay versión nueva, el botón pasa a ser "Actualizar". */
  async function buscar() {
    setEstado('buscando');
    const encontro = await buscarActualizacion();
    setEstado(encontro === null ? 'sinRespuesta' : encontro ? '' : 'alDia');
  }

  return (
    <div className="version-app">
      <small>Versión del {new Date(__VERSION__).toLocaleString('es-UY', { dateStyle: 'medium', timeStyle: 'short' })}</small>
      {hayNueva ? (
        <button className="principal" onClick={() => actualizar()}>
          {TEXTOS.actualizar}
        </button>
      ) : (
        <button disabled={estado === 'buscando'} onClick={buscar}>
          {estado === 'buscando' ? TEXTOS.buscando : TEXTOS.buscar}
        </button>
      )}
      {!hayNueva && (estado === 'alDia' || estado === 'sinRespuesta') && (
        <small className="ayuda" role="status">
          {TEXTOS[estado]}
        </small>
      )}
    </div>
  );
}
