import { useState, type FormEvent } from 'react';
import { MONEDAS, db, nuevoId, type Categoria, type Gasto, type Moneda, type Regla, borrarGastos } from '../db';
import { categoriaPorRegla, etiqueta, normalizar } from '../dominio/categorias';
import { NOMBRE_MONEDA, SIMBOLO, conMayuscula, hoy, leerMonto, montoEditable } from '../dominio/formato';
import { ChipsCategoria } from './ChipsCategoria';
import { Hoja } from './Hoja';

interface Props {
  /** null = gasto nuevo, cargado a mano. */
  gasto: Gasto | null;
  categorias: Categoria[];
  reglas: Regla[];
  alCerrar: () => void;
}

/** Hoja para cargar o editar un gasto. Al corregir la categoría de uno existente, ofrece crear la regla. */
export function FormularioGasto({ gasto, categorias, reglas, alCerrar }: Props) {
  const [monto, setMonto] = useState(gasto ? montoEditable(gasto.centavos) : '');
  const [moneda, setMoneda] = useState<Moneda>(gasto?.moneda ?? MONEDAS[0]);
  const [categoriaId, setCategoriaId] = useState(gasto?.categoriaId ?? null);
  const [categoriaAMano, setCategoriaAMano] = useState(!!gasto);
  const [nota, setNota] = useState(gasto?.nota ?? '');
  const [fecha, setFecha] = useState(gasto?.fecha ?? hoy());
  const [error, setError] = useState('');
  const [textoRegla, setTextoRegla] = useState<string | null>(null);

  function cambiarNota(valor: string) {
    setNota(valor);
    if (!categoriaAMano) setCategoriaId(categoriaPorRegla(valor, reglas));
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    const centavos = leerMonto(monto);
    if (!centavos) return setError('Revisá el monto. Escribilo así: 250 o 1.250,50 (la coma separa los centavos).');
    if (!fecha) return setError('Elegí la fecha del gasto.');
    await db.gastos.put({
      id: gasto?.id ?? nuevoId(),
      origen: gasto?.origen ?? 'efectivo',
      fecha,
      centavos,
      moneda,
      categoriaId,
      nota: nota.trim(),
      actualizado: Date.now(),
    });
    const corrigio = gasto && categoriaId && categoriaId !== gasto.categoriaId;
    if (corrigio && nota.trim() && categoriaPorRegla(nota, reglas) !== categoriaId) return setTextoRegla(nota.trim());
    alCerrar();
  }

  async function crearRegla(evento: FormEvent) {
    evento.preventDefault();
    const texto = textoRegla!.trim();
    if (texto && categoriaId) {
      const existente = reglas.find((r) => normalizar(r.texto) === normalizar(texto));
      await db.reglas.put({ id: existente?.id ?? nuevoId(), texto, categoriaId });
    }
    alCerrar();
  }

  /** Tocar afuera cierra la hoja; si ya había algo escrito, pregunta antes de perderlo. */
  function cerrarDesdeAfuera() {
    const escribio = monto !== (gasto ? montoEditable(gasto.centavos) : '') || nota !== (gasto?.nota ?? '');
    if (!escribio || confirm('¿Salir sin guardar? Se pierde lo que escribiste.')) alCerrar();
  }

  async function eliminar() {
    if (!confirm('¿Eliminar este gasto?')) return;
    await borrarGastos([gasto!.id]);
    alCerrar();
  }

  return (
    <Hoja alCerrar={textoRegla === null ? cerrarDesdeAfuera : alCerrar}>
        {textoRegla !== null ? (
          <form onSubmit={crearRegla}>
            <h2>¿Lo recuerdo para la próxima?</h2>
            <p className="ayuda">
              Así los próximos gastos que digan esto quedan solos en <strong>{etiqueta(categoriaId, categorias)}</strong>.
            </p>
            <label>
              Cuando el gasto diga
              <input value={textoRegla} onChange={(e) => setTextoRegla(e.target.value)} />
            </label>
            <div className="acciones">
              <button type="button" onClick={alCerrar}>
                No, gracias
              </button>
              <button className="principal">Sí, recordar</button>
            </div>
          </form>
        ) : (
          <form onSubmit={guardar}>
            <h2>{gasto ? 'Editar gasto' : 'Nuevo gasto'}</h2>
            <div className="monto">
              <input
                aria-label="Monto"
                inputMode="decimal"
                placeholder="0,00"
                autoFocus={!gasto}
                value={monto}
                onChange={(e) => {
                  setMonto(e.target.value);
                  setError('');
                }}
              />
              <div className="segmentos" role="group" aria-label="Moneda">
                {MONEDAS.map((m) => (
                  <button type="button" key={m} aria-pressed={m === moneda} aria-label={conMayuscula(NOMBRE_MONEDA[m])} onClick={() => setMoneda(m)}>
                    {SIMBOLO[m]}
                  </button>
                ))}
              </div>
            </div>
            <label>
              Nota
              <input value={nota} placeholder="Ej.: feria, taxi" onChange={(e) => cambiarNota(e.target.value)} />
            </label>
            <div className="campo">
              Categoría
              <ChipsCategoria
                valor={categoriaId}
                categorias={categorias}
                alCambiar={(id) => {
                  setCategoriaId(id);
                  setCategoriaAMano(true);
                }}
              />
            </div>
            <label>
              Fecha
              <input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="acciones">
              {gasto && (
                <button type="button" className="peligro" onClick={eliminar}>
                  Eliminar
                </button>
              )}
              <button type="button" onClick={alCerrar}>
                Cancelar
              </button>
              <button className="principal">Guardar</button>
            </div>
          </form>
        )}
    </Hoja>
  );
}
