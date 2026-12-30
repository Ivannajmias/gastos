import { db, unirDuplicado } from '../db';
import type { Pareja } from '../dominio/duplicados';
import { formatearMonto, nombreDia } from '../dominio/formato';
import { Hoja } from './Hoja';

interface Props {
  parejas: Pareja[];
  alCerrar: () => void;
}

/** Pregunta, de a una, si un gasto del banco y uno de Splitwise son el mismo. Nunca une sin preguntar. */
export function Repetidos({ parejas, alCerrar }: Props) {
  const pareja = parejas[0];
  if (!pareja) {
    return (
      <Hoja alCerrar={alCerrar}>
        <div className="clasificador">
          <p className="vacio-emoji">👌</p>
          <h2>No quedan gastos repetidos</h2>
          <button className="principal" onClick={alCerrar}>
            Listo
          </button>
        </div>
      </Hoja>
    );
  }

  const { banco, splitwise } = pareja;
  const monto = (centavos: number) => formatearMonto(centavos, splitwise.moneda);

  return (
    <Hoja alCerrar={alCerrar}>
      <div className="clasificador">
        <small>{parejas.length === 1 ? 'Queda 1 posible repetido' : `Quedan ${parejas.length} posibles repetidos`}</small>
        <h2>¿Es el mismo gasto?</h2>
        <div className="pendiente">
          <small>En tu banco</small>
          <strong className="numero">{monto(banco.centavos)}</strong>
          <span>{banco.nota || 'Sin nota'}</span>
          <small className="capital">{nombreDia(banco.fecha)}</small>
        </div>
        <div className="pendiente">
          <small>En Splitwise</small>
          <strong className="numero">{monto(splitwise.centavos)}</strong>
          <span>
            {splitwise.nota || 'Sin nota'} · pusiste {monto(splitwise.pagado ?? 0)}
          </span>
          <small className="capital">{nombreDia(splitwise.fecha)}</small>
        </div>
        <p className="ayuda">
          Si es el mismo, cuento solo tu parte: <strong>{monto(splitwise.centavos)}</strong>. El resto te lo deben.
        </p>
        <div className="acciones">
          <button onClick={alCerrar}>Ahora no</button>
          <button onClick={() => db.gastos.update(banco.id, { sinDuplicado: true, actualizado: Date.now() })}>Son distintos</button>
          <button className="principal" onClick={() => unirDuplicado(banco, splitwise)}>
            Es el mismo
          </button>
        </div>
      </div>
    </Hoja>
  );
}
