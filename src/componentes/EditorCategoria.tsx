import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { borrarCategoria, db, nuevoId, type Categoria, type Regla } from '../db';
import { EMOJI_GENERICO, NOMBRES_COLOR, primerEmoji } from '../dominio/categorias';
import { Hoja } from './Hoja';
import { Icono, conColor } from './Icono';

/** Emojis sugeridos, por tema. Cualquier otro se escribe en el campo "Otro". */
const EMOJIS: [tema: string, emojis: string[]][] = [
  ['Comida', ['🛒', '🍔', '🍕', '☕', '🍺', '🍷', '🥐', '🍎', '🧉']],
  ['Transporte', ['🚌', '🚗', '⛽', '🚕', '🚲', '🏍️', '✈️', '🧳']],
  ['Casa', ['🏠', '💡', '💧', '🔥', '📱', '📶', '🔧', '🛋️', '🧹']],
  ['Salud y cuidado', ['💊', '🩺', '🦷', '💇', '💅', '🧴']],
  ['Deporte', ['⚽', '🏀', '🎾', '🏐', '🏋️', '🏃', '🏊', '🧘']],
  ['Salidas y ocio', ['🎉', '🎬', '🎵', '🎮', '🎭', '🏖️', '📺']],
  ['Compras y regalos', ['👕', '👟', '🎁', '💍', '🛍️', '📦']],
  ['Familia y mascotas', ['👶', '🧸', '🐶', '🐱', '🐾']],
  ['Estudio y trabajo', ['📚', '🎓', '✏️', '💻', '💼']],
  ['Plata', ['🏦', '💳', '💰', '📈', '🧾', '❤️']],
];

type Selector = 'emoji' | 'color';

interface Props {
  categoria: Categoria;
  hijos: Categoria[];
  /** Reglas de la categoría y de sus subcategorías. */
  reglas: Regla[];
  alCerrar: () => void;
}

/** Todo lo de una categoría en un lugar: emoji, color, nombre, subcategorías y los textos que la asignan sola. */
export function EditorCategoria({ categoria, hijos, reglas, alCerrar }: Props) {
  const [subcategoria, setSubcategoria] = useState('');
  const [texto, setTexto] = useState('');
  const [destino, setDestino] = useState(categoria.id);
  const [abierto, setAbierto] = useState<Selector | null>(null);
  const [otro, setOtro] = useState('');
  const botones = useRef<Partial<Record<Selector, HTMLButtonElement | null>>>({});
  const emoji = categoria.emoji || EMOJI_GENERICO;
  const color = categoria.color ?? 0;
  const cambiar = (cambios: Partial<Categoria>) => db.categorias.update(categoria.id, cambios);

  /** Guarda lo elegido, pliega el selector y devuelve el foco al botón que lo abrió. */
  function elegir(cambios: Partial<Categoria>) {
    cambiar(cambios);
    if (abierto) botones.current[abierto]?.focus();
    setAbierto(null);
    setOtro('');
  }

  /** Lo escrito en "Otro" se guarda apenas trae un emoji; si no, queda a la vista con su aviso. */
  function escribirOtro(valor: string) {
    const escrito = primerEmoji(valor);
    if (escrito) elegir({ emoji: escrito });
    else setOtro(valor);
  }

  /** Botón de una fila compacta: muestra lo elegido y despliega o pliega su selector. */
  const boton = (selector: Selector, titulo: string, valor: ReactNode) => (
    <button
      type="button"
      className="aspecto"
      ref={(el) => void (botones.current[selector] = el)}
      aria-expanded={abierto === selector}
      aria-controls={`selector-${selector}`}
      onClick={() => setAbierto(abierto === selector ? null : selector)}
    >
      <span className="aspecto-titulo">{titulo}</span>
      {valor}
      <span className="aspecto-flecha" aria-hidden="true">
        ▾
      </span>
    </button>
  );

  async function agregarSubcategoria(evento: FormEvent) {
    evento.preventDefault();
    if (!subcategoria.trim()) return;
    await db.categorias.add({ id: nuevoId(), nombre: subcategoria.trim(), padreId: categoria.id });
    setSubcategoria('');
  }

  async function agregarRegla(evento: FormEvent) {
    evento.preventDefault();
    if (!texto.trim()) return;
    await db.reglas.add({ id: nuevoId(), texto: texto.trim(), categoriaId: destino });
    setTexto('');
  }

  async function eliminar() {
    if (!confirm(`¿Eliminar "${categoria.nombre}"? Sus gastos quedan sin categoría.`)) return;
    await borrarCategoria(categoria.id);
    alCerrar();
  }

  return (
    <Hoja alCerrar={alCerrar}>
      <div className="editor">
        <div className="fila">
          <Icono aspecto={{ emoji, color }} />
          <input
            aria-label="Nombre de la categoría"
            key={categoria.nombre}
            defaultValue={categoria.nombre}
            onBlur={(e) => e.target.value.trim() && cambiar({ nombre: e.target.value.trim() })}
          />
        </div>

        <div className="aspectos">
          {boton('emoji', 'Emoji', <span className="aspecto-valor">{emoji}</span>)}
          {boton(
            'color',
            'Color',
            <>
              <span className="aspecto-muestra" style={conColor(color)} aria-hidden="true" />
              <span className="aspecto-valor">{NOMBRES_COLOR[color]}</span>
            </>,
          )}
        </div>

        {abierto === 'emoji' && (
          <div id="selector-emoji" className="selector">
            {EMOJIS.map(([tema, emojis]) => (
              <div key={tema} className="chips" role="group" aria-label={tema}>
                <small>{tema}</small>
                {emojis.map((e) => (
                  <button key={e} type="button" className="chip emoji" aria-pressed={e === emoji} onClick={() => elegir({ emoji: e })}>
                    {e}
                  </button>
                ))}
              </div>
            ))}
            <label className="campo">
              Otro
              <input
                value={otro}
                placeholder="Escribí o pegá un emoji"
                autoComplete="off"
                aria-invalid={!!otro.trim()}
                aria-describedby="ayuda-otro"
                onChange={(e) => escribirOtro(e.target.value)}
              />
            </label>
            <p id="ayuda-otro" className={otro.trim() ? 'ayuda error' : 'ayuda'} role="status">
              {otro.trim() ? 'Eso no es un emoji. Borralo y elegí uno del teclado de emojis de tu celular.' : 'Abrí el teclado de emojis de tu celular (la carita) y tocá el que quieras.'}
            </p>
          </div>
        )}

        {abierto === 'color' && (
          <div id="selector-color" className="selector chips" role="group" aria-label="Color">
            {NOMBRES_COLOR.map((nombre, indice) => (
              <button
                key={nombre}
                type="button"
                className="muestra"
                style={conColor(indice)}
                aria-label={nombre}
                title={nombre}
                aria-pressed={indice === color}
                onClick={() => elegir({ color: indice })}
              />
            ))}
          </div>
        )}

        <h3>Subcategorías</h3>
        <p className="ayuda">Para dividir esta categoría en partes. Son opcionales.</p>
        <ul>
          {hijos.map((hijo) => (
            <li className="fila" key={hijo.id}>
              <input
                aria-label="Nombre de la subcategoría"
                key={hijo.nombre}
                defaultValue={hijo.nombre}
                onBlur={(e) => e.target.value.trim() && db.categorias.update(hijo.id, { nombre: e.target.value.trim() })}
              />
              <button className="peligro" aria-label={`Eliminar ${hijo.nombre}`} onClick={() => borrarCategoria(hijo.id)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        <form className="fila" onSubmit={agregarSubcategoria}>
          <input aria-label="Subcategoría nueva" placeholder="Ej.: Nafta" value={subcategoria} onChange={(e) => setSubcategoria(e.target.value)} />
          <button>Agregar</button>
        </form>

        <h3>Se asigna sola</h3>
        <p className="ayuda">Si un gasto trae alguno de estos textos, cae en esta categoría sin que hagas nada.</p>
        <div className="chips">
          {reglas.map((regla) => (
            <button key={regla.id} className="chip" aria-label={`Quitar ${regla.texto}`} onClick={() => db.reglas.delete(regla.id)}>
              {regla.texto}
              {regla.categoriaId !== categoria.id && ` → ${hijos.find((h) => h.id === regla.categoriaId)?.nombre}`} ✕
            </button>
          ))}
        </div>
        <form className="fila" onSubmit={agregarRegla}>
          <input aria-label="Texto nuevo" placeholder="Ej.: Tienda Inglesa" value={texto} onChange={(e) => setTexto(e.target.value)} />
          {hijos.length > 0 && (
            <select aria-label="Dónde cae" value={destino} onChange={(e) => setDestino(e.target.value)}>
              <option value={categoria.id}>{categoria.nombre}</option>
              {hijos.map((hijo) => (
                <option key={hijo.id} value={hijo.id}>
                  {hijo.nombre}
                </option>
              ))}
            </select>
          )}
          <button>Agregar</button>
        </form>

        <div className="acciones">
          <button className="peligro" onClick={eliminar}>
            Eliminar categoría
          </button>
          <button className="principal" onClick={alCerrar}>
            Listo
          </button>
        </div>
      </div>
    </Hoja>
  );
}
