import { useState, type FormEvent } from 'react';
import { MONEDAS, db, nuevoId, type Categoria, type Gasto, type Moneda, type Regla, borrarGastos } from '../db';
import { categoriaPorRegla, etiqueta, normalizar } from '../dominio/categorias';
import { NOMBRE_MONEDA, SIMBOLO, hoy, montoEditable } from '../dominio/formato';
import { aCentavos } from '../parsers/texto';
import { ChipsCategoria } from './ChipsCategoria';
import { Hoja } from './Hoja';

const CLAVE_MONEDA = 'ultimaMoneda';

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
  const [moneda, setMoneda] = useState<Moneda>(gasto?.moneda ?? (localStorage.getItem(CLAVE_MONEDA) as Moneda | null) ?? 'UYU');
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
    const centavos = aCentavos(monto.trim());
    if (!centavos || !fecha) return setError('Poné un monto y una fecha válidos.');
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
    localStorage.setItem(CLAVE_MONEDA, moneda);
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

  async function eliminar() {
    if (!confirm('¿Eliminar este gasto?')) return;
    await borrarGastos([gasto!.id]);
    alCerrar();
  }

  return (
    <Hoja alCerrar={alCerrar}>
        {textoRegla !== null ? (
          <form onSubmit={crearRegla}>
            <h2>¿Crear una regla?</h2>
            <p className="ayuda">
              Los próximos gastos que tengan este texto van a quedar en <strong>{etiqueta(categoriaId, categorias)}</strong>.
            </p>
            <label>
              Texto a buscar
              <input value={textoRegla} onChange={(e) => setTextoRegla(e.target.value)} />
            </label>
            <div className="acciones">
              <button type="button" onClick={alCerrar}>
                No, gracias
              </button>
              <button className="principal">Crear regla</button>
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
                onChange={(e) => setMonto(e.target.value)}
              />
              <div className="segmentos" role="group" aria-label="Moneda">
                {MONEDAS.map((m) => (
                  <button type="button" key={m} aria-pressed={m === moneda} aria-label={NOMBRE_MONEDA[m]} onClick={() => setMoneda(m)}>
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
