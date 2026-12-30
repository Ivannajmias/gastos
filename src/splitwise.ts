// Traduce un gasto de la API de Splitwise a un gasto propio. Sin dependencias: corre en Apps Script.
import { PREFIJO_SPLITWISE, type GastoRemoto, type MailParaRevisar } from './contrato';
import { aCentavos, aMoneda, isoUruguay, motivoMoneda } from './parsers/texto';

/** Los campos de un gasto de Splitwise que se usan. Los montos vienen como texto: "4.5". */
export interface GastoSplitwise {
  id: number;
  description?: string;
  currency_code?: string;
  date?: string;
  /** true = pago entre amigos para saldar cuentas, no un gasto. */
  payment?: boolean;
  deleted_at?: string | null;
  users?: { user_id?: number; owed_share?: string; paid_share?: string }[];
}

export type Conversion =
  | { tipo: 'gasto'; gasto: Omit<GastoRemoto, 'actualizado'> }
  | { tipo: 'borrar'; id: string }
  | { tipo: 'ignorar' }
  | { tipo: 'revisar'; revisar: MailParaRevisar };

/**
 * Cuenta solo la parte propia (owed_share), no el total. Ignora los pagos entre amigos. Si el gasto se borró o su parte quedó en cero, hay que sacarlo.
 */
export function convertir(gasto: GastoSplitwise, miId: number): Conversion {
  if (gasto.payment) return { tipo: 'ignorar' };
  const id = PREFIJO_SPLITWISE + gasto.id;
  const mio = gasto.users?.find((u) => u.user_id === miId);
  // No participar también es "sacarlo": pueden haberlo editado para quitar a la persona
  if (!mio) return { tipo: 'borrar', id };

  const centavos = aCentavos(mio.owed_share ?? '');
  if (gasto.deleted_at || !centavos) return { tipo: 'borrar', id };

  const fecha = isoUruguay(new Date(gasto.date ?? Date.now())).slice(0, 10);
  const nota = gasto.description?.trim() ?? '';
  const moneda = aMoneda(gasto.currency_code ?? '');
  if (!moneda) return { tipo: 'revisar', revisar: { id, fecha, banco: 'splitwise', asunto: nota, motivo: motivoMoneda(gasto.currency_code ?? '') } };

  return { tipo: 'gasto', gasto: { id, fecha, centavos, moneda, origen: 'splitwise', nota, borrado: false, pagado: aCentavos(mio.paid_share ?? '') ?? 0 } };
}
