export type Moneda = 'UYU' | 'USD';
export type Medio = 'credito' | 'debito' | 'transferencia';
export type Banco = 'itau' | 'santander';

/** Mail tal como lo entrega Gmail: cuerpo en texto plano, fecha ISO. */
export interface Mail {
  id: string;
  remitente: string;
  asunto: string;
  cuerpo: string;
  /** La otra versión del mismo mail (la HTML pasada a texto), por si la primera no se entiende. */
  cuerpoAlternativo?: string;
  fecha: string;
}

/** Lo que cada parser de banco extrae del cuerpo. */
export interface Lectura {
  medio: Medio;
  centavos: number;
  moneda: Moneda;
  descripcion: string;
  ultimos4: string;
  /** Solo si el mail trae la fecha de la compra; si no, se usa la del mail. */
  fecha?: string;
}

export interface GastoBanco extends Lectura {
  idMensaje: string;
  banco: Banco;
  fecha: string;
}

export type ResultadoBanco = { lectura: Lectura } | { motivo: string };

export type Resultado =
  | { estado: 'ok'; gasto: GastoBanco }
  | { estado: 'revisar'; idMensaje: string; banco: Banco; asunto: string; motivo: string; texto: string }
  | { estado: 'ajeno' };
