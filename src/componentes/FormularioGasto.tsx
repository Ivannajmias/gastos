import { useState, type FormEvent } from 'react';
import { MONEDAS, db, nuevoId, recordarAutomatizacion, textoOriginal, totalDe, type CambioDeRegla, type Categoria, type Gasto, type Moneda, type Regla, borrarGastos } from '../db';
import { etiqueta } from '../dominio/categorias';
import { NOMBRE_MONEDA, SIMBOLO, conMayuscula, formatearMonto, hoy, leerMonto, montoEditable } from '../dominio/formato';
import { aplicarReglas, calcularParte, categoriaPorRegla, limpiarNombre, nombreYMonto } from '../dominio/reglas';
import { CampoParte, errorDeParte, leerParte, type ModoParte } from './CampoParte';
import { ChipsCategoria } from './ChipsCategoria';
import { Hoja } from './Hoja';

interface Props {
  /** null = gasto nuevo, cargado a mano. */
  gasto: Gasto | null;
  categorias: Categoria[];
  reglas: Regla[];
  alCerrar: () => void;
}

/** Lo que se le ofrece recordar a la persona después de corregir un gasto. */
interface Recuerdo {
  texto: string;
  cambio: CambioDeRegla;
  /** Las casillas que la persona destildó. */
  descartados: (keyof CambioDeRegla)[];
  aExistentes: boolean;
}

/** Con qué modo arranca "Mi parte" al abrirla: dividir entre varios es lo más común. */
const MODO_INICIAL: ModoParte = 'entre';

/**
 * Hoja para cargar o editar un gasto. En uno existente se puede anotar solo la parte propia; y al corregirle
 * el nombre, la categoría o la parte, ofrece hacer lo mismo sola con los próximos.
 */
export function FormularioGasto({ gasto, categorias, reglas, alCerrar }: Props) {
  const compartido = gasto?.centavosTotal !== undefined;
  const montoInicial = gasto ? montoEditable(totalDe(gasto)) : '';
  const [monto, setMonto] = useState(montoInicial);
  const [moneda, setMoneda] = useState<Moneda>(gasto?.moneda ?? MONEDAS[0]);
  const [categoriaId, setCategoriaId] = useState(gasto?.categoriaId ?? null);
  const [categoriaAMano, setCategoriaAMano] = useState(!!gasto);
  const [nota, setNota] = useState(gasto?.nota ?? '');
  const [fecha, setFecha] = useState(gasto?.fecha ?? hoy());
  /** null = no es compartido: cuenta el total. */
  const [modoParte, setModoParte] = useState<ModoParte | null>(compartido ? 'monto' : null);
  const [valorParte, setValorParte] = useState(compartido ? montoEditable(gasto.centavos) : '');
  const [error, setError] = useState('');
  const [recuerdo, setRecuerdo] = useState<Recuerdo | null>(null);

  // Splitwise ya trae solo la parte propia
  const puedeCompartir = !!gasto && gasto.origen !== 'splitwise';
  const total = leerMonto(monto);
  const parte = modoParte && leerParte(modoParte, valorParte);
  const propia = total && parte ? calcularParte(total, parte) : null;

  function cambiarNota(valor: string) {
    setNota(valor);
    if (!categoriaAMano) setCategoriaId(categoriaPorRegla(valor, reglas));
  }

  function cambiarParte(modo: ModoParte | null, valor: string) {
    setModoParte(modo);
    setValorParte(valor);
    setError('');
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!total) return setError('Revisá el monto. Escribilo así: 250 o 1.250,50 (la coma separa los centavos).');
    if (modoParte && !parte) return setError(errorDeParte(modoParte));
    if (propia === total) return setError(`Tu parte tiene que ser menor que el total (${formatearMonto(total, moneda)}).`);
    if (!fecha) return setError('Elegí la fecha del gasto.');
    const centavos = propia ?? total;
    const nombre = nota.trim();
    // Solo lo que llegó del banco tiene un texto original que cuidar
    const original = gasto?.origen === 'banco' ? textoOriginal(gasto) : nombre;
    const cambioNombre = !!gasto && nombre !== gasto.nota;
    const cambioMonto = !!gasto && (centavos !== gasto.centavos || total !== totalDe(gasto));
    await db.gastos.put({
      ...gasto,
      id: gasto?.id ?? nuevoId(),
      origen: gasto?.origen ?? 'efectivo',
      fecha,
      moneda,
      categoriaId,
      ...nombreYMonto(original, total, nombre, centavos),
      editado: gasto?.editado || cambioNombre || cambioMonto || undefined,
      actualizado: Date.now(),
    });
    if (!gasto) return alCerrar();

    // Se ofrece recordar solo lo que la persona cambió y la app no habría hecho sola
    const previsto = aplicarReglas(original, total, reglas);
    const delBanco = gasto.origen === 'banco';
    const cambio: CambioDeRegla = {
      ...(delBanco && cambioNombre && nombre && nombre !== previsto.nota && { alias: nombre }),
      ...(categoriaId && categoriaId !== gasto.categoriaId && categoriaId !== previsto.categoriaId && { categoriaId }),
      ...(delBanco && parte && cambioMonto && centavos !== previsto.centavos && { parte }),
    };
    const texto = limpiarNombre(original).toLowerCase();
    if (!texto || !Object.keys(cambio).length) return alCerrar();
    setRecuerdo({ texto, cambio, descartados: [], aExistentes: false });
  }

  async function recordar(evento: FormEvent) {
    evento.preventDefault();
    const { texto, cambio, descartados, aExistentes } = recuerdo!;
    const elegido = Object.fromEntries(Object.entries(cambio).filter(([clave]) => !descartados.includes(clave as keyof CambioDeRegla)));
    await recordarAutomatizacion(texto.trim(), elegido, aExistentes);
    alCerrar();
  }

  /** Tocar afuera cierra la hoja; si ya había algo escrito, pregunta antes de perderlo. */
  function cerrarDesdeAfuera() {
    const escribio = monto !== montoInicial || nota !== (gasto?.nota ?? '');
    if (!escribio || confirm('¿Salir sin guardar? Se pierde lo que escribiste.')) alCerrar();
  }

  async function eliminar() {
    if (!confirm('¿Eliminar este gasto?')) return;
    await borrarGastos([gasto!.id]);
    alCerrar();
  }

  /** Casilla de una de las cosas que se pueden recordar; arranca tildada. */
  function casilla(clave: keyof CambioDeRegla, antes: string, valor: string) {
    const { descartados } = recuerdo!;
    return (
      <label className="recordar">
        <input
          type="checkbox"
          checked={!descartados.includes(clave)}
          onChange={(e) => setRecuerdo({ ...recuerdo!, descartados: e.target.checked ? descartados.filter((d) => d !== clave) : [...descartados, clave] })}
        />
        <span>
          {antes} <strong>{valor}</strong>
        </span>
      </label>
    );
  }

  return (
    <Hoja alCerrar={recuerdo === null ? cerrarDesdeAfuera : alCerrar}>
        {recuerdo !== null ? (
          <form onSubmit={recordar}>
            <h2>¿Lo recuerdo para la próxima?</h2>
            <p className="ayuda">Cuando llegue otro gasto con este texto, lo dejo así sin que hagas nada.</p>
            <label>
              Cuando el gasto diga
              <input value={recuerdo.texto} onChange={(e) => setRecuerdo({ ...recuerdo, texto: e.target.value })} />
            </label>
            <div className="casillas">
              {recuerdo.cambio.alias && casilla('alias', 'Llamarlo siempre', recuerdo.cambio.alias)}
              {recuerdo.cambio.categoriaId && casilla('categoriaId', 'Ponerlo siempre en', etiqueta(recuerdo.cambio.categoriaId, categorias))}
              {recuerdo.cambio.parte &&
                casilla('parte', 'Mi parte siempre es', recuerdo.cambio.parte.tipo === 'monto' ? formatearMonto(recuerdo.cambio.parte.centavos, moneda) : `1 de ${recuerdo.cambio.parte.personas}`)}
              <label className="recordar">
                <input type="checkbox" checked={recuerdo.aExistentes} onChange={(e) => setRecuerdo({ ...recuerdo, aExistentes: e.target.checked })} />
                <span>Cambiar también los gastos que ya tengo con ese texto</span>
              </label>
            </div>
            <div className="acciones">
              <button type="button" onClick={alCerrar}>
                No, gracias
              </button>
              <button className="principal" disabled={!recuerdo.texto.trim() || recuerdo.descartados.length === Object.keys(recuerdo.cambio).length}>
                Sí, recordar
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={guardar}>
            <h2>{gasto ? 'Editar gasto' : 'Nuevo gasto'}</h2>
            <div className="monto">
              <input
                aria-label={modoParte ? 'Total que se pagó' : 'Monto'}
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
            {puedeCompartir &&
              (modoParte === null ? (
                <button type="button" className="enlace" onClick={() => cambiarParte(MODO_INICIAL, '')}>
                  Lo compartí: anotar solo mi parte
                </button>
              ) : (
                <div className="campo mi-parte">
                  Mi parte
                  <CampoParte modo={modoParte} valor={valorParte} alCambiar={cambiarParte} />
                  {total && (
                    <small role="status">
                      {propia && propia < total ? `Te tocan ${formatearMonto(propia, moneda)} de ${formatearMonto(total, moneda)}` : `De ${formatearMonto(total, moneda)}`}
                    </small>
                  )}
                  <button type="button" className="enlace" onClick={() => cambiarParte(null, '')}>
                    No lo compartí: contar el total
                  </button>
                </div>
              ))}
            <label>
              Nota
              <input value={nota} placeholder="Ej.: feria, taxi" onChange={(e) => cambiarNota(e.target.value)} />
            </label>
            {gasto?.notaOriginal && gasto.notaOriginal !== nota && <small className="llego-como">Llegó como: {gasto.notaOriginal}</small>}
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
