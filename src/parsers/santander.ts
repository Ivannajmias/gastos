import type { ResultadoBanco } from './tipos';
import { MONTO, MOTIVO_FORMATO, aCentavos, aMoneda, aplanar, motivoMoneda, motivoMonto } from './texto';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const DESFASE_UY = '-03:00';

const TARJETA = /terminada en\s+(?<ultimos4>\d{4})\s+(?<detalle>.+?)\s*(?:.?No hiciste|$)/i;
const ETIQUETAS = /(Importe|Establecimiento|Fecha y hora):/gi;
// Sin las etiquetas queda "UYU 72,00 COMERCIO 29/dic./2026 21:35:04", vengan por fila o por columna.
const DETALLE = new RegExp(
  String.raw`^(?<moneda>\S+)\s+(?<monto>${MONTO})\s+(?<descripcion>.+?)\s+(?<dia>\d{1,2})\/(?<mes>[a-z]{3})[a-z]*\.?\/(?<anio>\d{4})\s+(?<hora>\d{2}:\d{2}:\d{2})`,
  'i',
);

/** Lee el "Aviso de transacción" de tarjetas de Santander Uruguay. */
export function parsearSantander(cuerpo: string, asunto: string): ResultadoBanco {
  const tarjeta = TARJETA.exec(aplanar(cuerpo))?.groups;
  const grupos = tarjeta && DETALLE.exec(aplanar(tarjeta.detalle.replace(ETIQUETAS, ' ')))?.groups;
  if (!tarjeta || !grupos) return { motivo: MOTIVO_FORMATO };

  const centavos = aCentavos(grupos.monto);
  if (centavos === null) return { motivo: motivoMonto(grupos.monto) };
  const moneda = aMoneda(grupos.moneda);
  if (!moneda) return { motivo: motivoMoneda(grupos.moneda) };
  // "sep" y "set" son el mismo mes
  const mes = MESES.indexOf(grupos.mes.toLowerCase().replace('sep', 'set')) + 1;
  if (!mes) return { motivo: `Mes desconocido: ${grupos.mes}` };

  const dosDigitos = (n: number | string) => String(n).padStart(2, '0');
  return {
    lectura: {
      medio: /d[eé]bito/i.test(asunto) ? 'debito' : 'credito',
      centavos,
      moneda,
      descripcion: grupos.descripcion,
      ultimos4: tarjeta.ultimos4,
      fecha: `${grupos.anio}-${dosDigitos(mes)}-${dosDigitos(grupos.dia)}T${grupos.hora}${DESFASE_UY}`,
    },
  };
}
