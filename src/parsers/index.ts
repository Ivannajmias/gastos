import type { Banco, Mail, Resultado, ResultadoBanco } from './tipos';
import { parsearItau } from './itau';
import { parsearSantander } from './santander';
import { MOTIVO_FORMATO, aplanar, isoUruguay } from './texto';

export * from './tipos';

const BANCOS: { banco: Banco; dominio: string; parsear: (cuerpo: string, asunto: string) => ResultadoBanco }[] = [
  { banco: 'itau', dominio: 'itau.com.uy', parsear: parsearItau },
  { banco: 'santander', dominio: 'santander.com.uy', parsear: parsearSantander },
];

/** Dominios de los remitentes que se saben leer; con esto se arma la búsqueda en Gmail. */
export const DOMINIOS = BANCOS.map(({ dominio }) => dominio);

/** Sube cada vez que cambian los parsers: la planilla vuelve a intentar los mails que tenía "para revisar". */
export const VERSION_PARSERS = 2;

/** Caracteres de cada cuerpo del mail que se guardan junto a un "para revisar", para poder diagnosticarlo. */
export const LARGO_EXTRACTO = 400;
const SEPARADOR_EXTRACTO = ' ‖ ';

/** Asuntos que hablan de un movimiento de plata. Sin depender de tildes: pueden llegar rotas. */
const ASUNTO_DE_MOVIMIENTO = /consum|compra|transfer|d\S{1,2}bito|transacci|pago|tarjeta|retiro|extracci|giro|movimiento/i;
/** Un consumo que el banco no aprobó no es un gasto. */
const RECHAZO = /rechazad|denegad|no autorizad|no (?:fue |se )?aprob/i;
export const MOTIVO_RECHAZO = 'Parece un consumo rechazado';

const leyo = (resultado: ResultadoBanco): resultado is Extract<ResultadoBanco, { lectura: unknown }> => 'lectura' in resultado;

/**
 * Elige el parser por remitente y prueba cada versión del cuerpo hasta que una se entienda.
 * Un aviso de movimiento que no se entiende vuelve "revisar", nunca se descarta; el resto de los
 * mails del banco (alertas de inicio de sesión, encuestas, consumos rechazados) son ajenos.
 */
export function parsearMail(mail: Mail): Resultado {
  const remitente = mail.remitente.toLowerCase();
  const banco = BANCOS.find(({ dominio }) => remitente.includes(dominio));
  if (!banco || RECHAZO.test(mail.asunto)) return { estado: 'ajeno' };

  const cuerpos = [mail.cuerpo, mail.cuerpoAlternativo ?? ''].map(aplanar).filter(Boolean);
  const intentos = cuerpos.map((cuerpo) => banco.parsear(cuerpo, mail.asunto));
  const leido = intentos.find(leyo);
  // Sin asunto de movimiento solo cuenta si el cuerpo se leyó entero como un gasto
  if (!leido && !ASUNTO_DE_MOVIMIENTO.test(mail.asunto)) return { estado: 'ajeno' };

  const rechazado = cuerpos.some((cuerpo) => RECHAZO.test(cuerpo));
  if (!leido || rechazado) {
    const fallos = intentos.flatMap((intento) => (leyo(intento) ? [] : [intento.motivo]));
    return {
      estado: 'revisar',
      idMensaje: mail.id,
      banco: banco.banco,
      asunto: mail.asunto,
      motivo: rechazado ? MOTIVO_RECHAZO : (fallos.find((motivo) => motivo !== MOTIVO_FORMATO) ?? MOTIVO_FORMATO),
      texto: cuerpos.map((cuerpo) => cuerpo.slice(0, LARGO_EXTRACTO)).join(SEPARADOR_EXTRACTO),
    };
  }
  return {
    estado: 'ok',
    gasto: {
      ...leido.lectura,
      idMensaje: mail.id,
      banco: banco.banco,
      fecha: leido.lectura.fecha ?? isoUruguay(new Date(mail.fecha)),
    },
  };
}
