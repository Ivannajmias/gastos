import type { Medio, ResultadoBanco } from './tipos';
import { MONTO, MOTIVO_FORMATO, aCentavos, aMoneda, aplanar, motivoMoneda, motivoMonto } from './texto';

// "Adem.s": si el mail llega con otra codificación, la tilde viene rota
const FIN = String.raw`\s*(?:Adem.s|$)`;

const AVISOS: { medio: Medio; patron: RegExp }[] = [
  {
    medio: 'credito',
    patron: new RegExp(
      String.raw`nro\.\s*\*+(?<ultimos4>\d{4})\s+Importe:\s*(?<monto>${MONTO})\s+(?<moneda>\S+)\s+Comercio:\s*(?<descripcion>.+?)${FIN}`,
      'i',
    ),
  },
  {
    medio: 'debito',
    patron: new RegExp(
      String.raw`terminada en\s+(?<ultimos4>\d{4})\s*\.\s*Realizado en\s+(?<descripcion>.+?)\s+Monto:\s*(?<monto>${MONTO})\s+(?<moneda>[^\s.]+)`,
      'i',
    ),
  },
  {
    medio: 'transferencia',
    patron: new RegExp(
      String.raw`desde la cuenta\s+\*+(?<ultimos4>\d{4})\s+Importe:\s*(?<monto>${MONTO})\s+(?<moneda>\S+)\s+Cuenta destino:\s*(?<cuenta>\S+)(?:\s+Banco\/Instituci.n destino:\s*(?<destino>.+?))?${FIN}`,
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
