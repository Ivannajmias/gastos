import type { Medio, ResultadoBanco } from './tipos';
import { MONTO, MOTIVO_FORMATO, aCentavos, aMoneda, aplanar, motivoMoneda, motivoMonto } from './texto';

// Separador entre una etiqueta y su valor. Además de espacios admite asteriscos: los números vienen
// enmascarados ("***1234"), una negrita del HTML puede cortar justo ahí ("*** 1234") y la versión
// de texto plano de un mail HTML suele marcar las negritas con asteriscos ("*585.0 UYU*").
const S = String.raw`[\s*]`;
// "Adem.s": la tilde puede llegar rota (uno o dos caracteres) si el mail viene con otra codificación
const FIN = String.raw`${S}*(?:Adem\S{1,2}s\s|$)`;

const AVISOS: { medio: Medio; patron: RegExp }[] = [
  {
    medio: 'credito',
    patron: new RegExp(
      String.raw`nro\.${S}*(?<ultimos4>\d{4})${S}+Importe:${S}*(?<monto>${MONTO})${S}+(?<moneda>[^\s*]+)${S}+Comercio:${S}*(?<descripcion>.+?)${FIN}`,
      'i',
    ),
  },
  {
    medio: 'debito',
    patron: new RegExp(
      String.raw`terminada en${S}+(?<ultimos4>\d{4})${S}*\.${S}*Realizado en${S}+(?<descripcion>.+?)${S}+Monto:${S}*(?<monto>${MONTO})${S}+(?<moneda>[^\s.*]+)`,
      'i',
    ),
  },
  {
    medio: 'transferencia',
    patron: new RegExp(
      String.raw`desde la cuenta${S}+(?<ultimos4>\d{4})${S}+Importe:${S}*(?<monto>${MONTO})${S}+(?<moneda>[^\s*]+)${S}+Cuenta destino:${S}*(?<cuenta>[^\s*]+)(?:${S}+Banco\/Instituci\S{1,2}n destino:${S}*(?<destino>.+?))?${FIN}`,
      'i',
    ),
  },
];

/** Lee los avisos de Itaú Uruguay: consumo con crédito, consumo con débito y transferencia realizada. */
export function parsearItau(cuerpo: string): ResultadoBanco {
  const texto = aplanar(cuerpo);
  for (const { medio, patron } of AVISOS) {
    const grupos = patron.exec(texto)?.groups;
    if (!grupos) continue;
    const centavos = aCentavos(grupos.monto);
    if (centavos === null) return { motivo: motivoMonto(grupos.monto) };
    const moneda = aMoneda(grupos.moneda);
    if (!moneda) return { motivo: motivoMoneda(grupos.moneda) };
    const descripcion =
      medio === 'transferencia'
        ? `Transferencia a ${grupos.destino ?? `cuenta ${grupos.cuenta}`}`
        : grupos.descripcion;
    return { lectura: { medio, centavos, moneda, descripcion, ultimos4: grupos.ultimos4 } };
  }
  return { motivo: MOTIVO_FORMATO };
}
