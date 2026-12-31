import { leerMonto } from '../dominio/formato';
import { MINIMO_PERSONAS, type Parte } from '../dominio/reglas';

export type ModoParte = Parte['tipo'];

/** Con qué modo arranca "Mi parte" al abrirla: dividir entre varios es lo más común. */
export const MODO_INICIAL: ModoParte = 'entre';

const MODOS: Record<ModoParte, { nombre: string; ejemplo: string; teclado: 'numeric' | 'decimal'; error: string }> = {
  entre: { nombre: 'Dividir entre', ejemplo: 'Cuántos eran. Ej.: 14', teclado: 'numeric', error: `Escribí entre cuántos se dividió, contándote: ${MINIMO_PERSONAS} o más.` },
  monto: { nombre: 'Un monto fijo', ejemplo: 'Lo que te toca. Ej.: 286', teclado: 'decimal', error: 'Revisá tu parte. Escribila así: 286 o 1.250,50.' },
};

/** Qué decirle a la persona cuando lo que escribió como su parte no se entiende. */
export const errorDeParte = (modo: ModoParte) => MODOS[modo].error;

/** La parte tal como la escribió la persona. null si no se entiende. */
export function leerParte(modo: ModoParte, valor: string): Parte | null {
  if (modo === 'monto') {
    const centavos = leerMonto(valor);
    return centavos ? { tipo: 'monto', centavos } : null;
  }
  const personas = Number(valor.trim());
  return Number.isInteger(personas) && personas >= MINIMO_PERSONAS ? { tipo: 'entre', personas } : null;
}

/** La parte de una regla, de vuelta a lo que se escribe en el campo. */
export const valorDeParte = (parte: Parte) => (parte.tipo === 'monto' ? (parte.centavos / 100).toString().replace('.', ',') : String(parte.personas));

interface Props {
  modo: ModoParte;
  valor: string;
  alCambiar: (modo: ModoParte, valor: string) => void;
}

/** Para decir qué parte de un gasto compartido es propia: el total dividido entre varios, o un monto fijo. */
export function CampoParte({ modo, valor, alCambiar }: Props) {
  return (
    <>
      <div className="segmentos ancho" role="group" aria-label="Cómo se reparte">
        {(Object.keys(MODOS) as ModoParte[]).map((m) => (
          <button type="button" key={m} aria-pressed={m === modo} onClick={() => m !== modo && alCambiar(m, '')}>
            {MODOS[m].nombre}
          </button>
        ))}
      </div>
      <input aria-label={MODOS[modo].nombre} inputMode={MODOS[modo].teclado} placeholder={MODOS[modo].ejemplo} value={valor} onChange={(e) => alCambiar(modo, e.target.value)} />
    </>
  );
}
