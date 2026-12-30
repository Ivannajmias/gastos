import type { Banco, Mail, Resultado, ResultadoBanco } from './tipos';
import { parsearItau } from './itau';
import { parsearSantander } from './santander';
import { isoUruguay } from './texto';

export * from './tipos';

const BANCOS: { banco: Banco; dominio: string; parsear: (cuerpo: string, asunto: string) => ResultadoBanco }[] = [
  { banco: 'itau', dominio: 'itau.com.uy', parsear: parsearItau },
  { banco: 'santander', dominio: 'santander.com.uy', parsear: parsearSantander },
];

/** Dominios de los remitentes que se saben leer; con esto se arma la búsqueda en Gmail. */
export const DOMINIOS = BANCOS.map(({ dominio }) => dominio);

/** Elige el parser por remitente. Un mail de banco que no se entiende vuelve "revisar", nunca se descarta. */
export function parsearMail(mail: Mail): Resultado {
  const remitente = mail.remitente.toLowerCase();
  const banco = BANCOS.find(({ dominio }) => remitente.includes(dominio));
  if (!banco) return { estado: 'ajeno' };

  const resultado = banco.parsear(mail.cuerpo, mail.asunto);
  if ('motivo' in resultado) {
    return { estado: 'revisar', idMensaje: mail.id, banco: banco.banco, asunto: mail.asunto, motivo: resultado.motivo };
  }
  return {
    estado: 'ok',
    gasto: {
      ...resultado.lectura,
      idMensaje: mail.id,
      banco: banco.banco,
      fecha: resultado.lectura.fecha ?? isoUruguay(new Date(mail.fecha)),
    },
  };
}
