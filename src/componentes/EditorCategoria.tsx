import { useState, type FormEvent } from 'react';
import { borrarCategoria, db, nuevoId, type Categoria, type Regla } from '../db';
import { COLORES, EMOJI_GENERICO } from '../dominio/categorias';
import { Hoja } from './Hoja';
import { Icono, conColor } from './Icono';

const EMOJIS = ['🛒', '🍔', '☕', '🚌', '🚗', '⛽', '🏠', '💡', '📱', '💊', '🏋️', '🎉', '🎬', '✈️', '👕', '🎁', '🐶', '📚', '👶', '💇', '🔧', '🏦', '🍺', '📦'];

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
  const cambiar = (cambios: Partial<Categoria>) => db.categorias.update(categoria.id, cambios);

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
          <Icono aspecto={{ emoji: categoria.emoji || EMOJI_GENERICO, color: categoria.color ?? 0 }} />
          <input
            aria-label="Nombre de la categoría"
            key={categoria.nombre}
            defaultValue={categoria.nombre}
            onBlur={(e) => e.target.value.trim() && cambiar({ nombre: e.target.value.trim() })}
          />
        </div>

        <div className="chips" role="group" aria-label="Emoji">
          {EMOJIS.map((emoji) => (
            <button key={emoji} className="chip emoji" aria-pressed={emoji === categoria.emoji} onClick={() => cambiar({ emoji })}>
              {emoji}
            </button>
          ))}
        </div>

        <div className="chips" role="group" aria-label="Color">
          {Array.from({ length: COLORES }, (_, color) => (
            <button
              key={color}
              className="muestra"
              style={conColor(color)}
              aria-label={`Color ${color + 1}`}
              aria-pressed={color === (categoria.color ?? 0)}
              onClick={() => cambiar({ color })}
            />
          ))}
        </div>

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
