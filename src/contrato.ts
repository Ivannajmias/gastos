// Lo que viaja entre la app y el Apps Script de cada persona. Lo usan los dos lados.
import type { Banco, Medio, Moneda } from './parsers/tipos';

/** Antepuesto al código de vinculación, para reconocerlo y versionarlo. */
export const PREFIJO_CODIGO = 'GASTOS1.';
/** Antepuesto al id de Gmail para formar el id del gasto. */
export const PREFIJO_MAIL = 'mail:';
/** Antepuesto al id de Splitwise para formar el id del gasto. */
export const PREFIJO_SPLITWISE = 'sw:';
/** Antepuesto al id de un gasto cargado desde Atajos o Siri. */
export const PREFIJO_RAPIDO = 'rapido:';

/** Lo que va codificado en base64 dentro del código de vinculación. */
export interface DatosCodigo {
  /** URL de la web app, termina en /exec. */
  u: string;
  /** Token secreto. */
  t: string;
}

export interface GastoRemoto {
  id: string;
  /** AAAA-MM-DD en hora de Uruguay. */
  fecha: string;
  centavos: number;
  moneda: Moneda;
  /** 'efectivo': cargado desde Atajos o Siri. */
  origen: 'banco' | 'splitwise' | 'efectivo';
  nota: string;
  /** Milisegundos; sirve de cursor para pedir solo lo nuevo. */
  actualizado: number;
  borrado: boolean;
  /** Solo gastos del banco: cuál fue y con qué se pagó. */
  banco?: Banco;
  medio?: Medio;
  /** Solo Splitwise: lo que la persona puso de su bolsillo. Sirve para encontrar el mismo gasto en el banco. */
  pagado?: number;
}

export interface MailParaRevisar {
  id: string;
  fecha: string;
  banco: Banco | 'splitwise';
  asunto: string;
  motivo: string;
}

export interface Pedido {
  token: string;
  /** 'avisos-pendientes' lo manda el service worker al recibir una notificación; se responde con `RespuestaAvisos`. */
  accion: 'sincronizar' | 'restaurar' | 'splitwise' | 'avisos' | 'avisos-pendientes';
  /** Cursor: solo se devuelven gastos con `actualizado` mayor. */
  desde?: number;
  /** Copia de seguridad completa en JSON, para guardar en la planilla. */
  copia?: string;
  /** Con accion 'splitwise': la clave de la API para conectar, o vacío para desconectar. */
  clave?: string;
  /** Con accion 'avisos': adónde mandar las notificaciones de este celular, o vacío para apagarlas. */
  suscripcion?: string;
  /** Con accion 'avisos': la URL de la app, que identifica a quien envía las notificaciones. */
  app?: string;
}

/** Lo que manda el atajo del iPhone. Su clave solo permite agregar gastos; se le responde con una frase, que Siri lee. */
export interface PedidoRapido {
  clave: string;
  accion: 'anotar';
  monto: string | number;
  detalle: string;
}

export type Respuesta =
  | { ok: true; gastos: GastoRemoto[]; revisar: MailParaRevisar[]; cursor: number; splitwise: boolean; avisos: boolean; clavePush: string; aviso?: string; copia?: string }
  | { ok: false; error: 'token' | 'pedido' | 'splitwise' };

/** Una notificación lista para mostrar en el celular. */
export interface AvisoPendiente {
  titulo: string;
  cuerpo: string;
}

/** Respuesta a 'avisos-pendientes': lo que el celular todavía no mostró. La planilla lo da por entregado al responder. */
export interface RespuestaAvisos {
  ok: true;
  pendientes: AvisoPendiente[];
}
