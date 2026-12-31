import { afterEach, describe, expect, it } from 'vitest';
import type { Categoria } from '../db';
import { COLORES, NOMBRES_COLOR, colorLibre, primerEmoji, sinColoresRepetidos } from './categorias';

/** Categoría de prueba con ese color; el id sale de su posición. */
const raices = (...colores: (number | undefined)[]): Categoria[] => colores.map((color, i) => ({ id: `c${i}`, nombre: `C${i}`, padreId: null, color }));

describe('colores de categoría', () => {
  it('cada color tiene un nombre propio', () => {
    expect(new Set(NOMBRES_COLOR).size).toBe(COLORES);
  });

  it('alcanzan para que las diez categorías iniciales no repitan', () => {
    expect(COLORES).toBeGreaterThanOrEqual(10);
  });

  it('una categoría nueva nace con el primer color sin usar', () => {
    expect(colorLibre([])).toBe(0);
    expect(colorLibre(raices(0, 1, 3))).toBe(2);
  });

  it('las subcategorías no ocupan color', () => {
    expect(colorLibre([...raices(0), { id: 's', nombre: 'S', padreId: 'c0', color: 1 }])).toBe(1);
  });

  it('con todos los colores usados, toca el menos usado', () => {
    const todos = Array.from({ length: COLORES }, (_, i) => i);
    expect(colorLibre(raices(...todos, 0, 1))).toBe(2);
  });
});

describe('sinColoresRepetidos', () => {
  it('no toca nada si ninguna choca', () => {
    expect(sinColoresRepetidos(raices(0, 1, 2))).toEqual([]);
  });

  it('la primera conserva su color y las repetidas pasan a colores libres distintos', () => {
    // Como una instalación vieja: diez categorías sobre ocho colores
    const viejas = raices(0, 1, 2, 3, 4, 5, 6, 7, 0, 1);
    expect(sinColoresRepetidos(viejas)).toEqual([
      { id: 'c8', color: 8 },
      { id: 'c9', color: 9 },
    ]);
  });

  it('una categoría sin color cuenta como la del color 0', () => {
    expect(sinColoresRepetidos(raices(0, undefined))).toEqual([{ id: 'c1', color: 1 }]);
  });

  it('ignora las subcategorías', () => {
    expect(sinColoresRepetidos([...raices(0), { id: 's', nombre: 'S', padreId: 'c0', color: 0 }])).toEqual([]);
  });

  it('cuando no quedan colores libres deja las que sobran como están', () => {
    const todos = Array.from({ length: COLORES }, (_, i) => i);
    expect(sinColoresRepetidos(raices(...todos, 0))).toEqual([]);
    expect(sinColoresRepetidos(raices(...todos.slice(1), 1, 1))).toEqual([{ id: `c${COLORES - 1}`, color: 0 }]);
  });
});

describe('primerEmoji', () => {
  const Segmenter = Intl.Segmenter;
  afterEach(() => {
    Object.assign(Intl, { Segmenter });
  });

  /** Los mismos casos con y sin Intl.Segmenter, que falta en navegadores viejos. */
  const enAmbos = (nombre: string, prueba: () => void) => {
    it(nombre, prueba);
    it(`${nombre} (sin Intl.Segmenter)`, () => {
      Object.assign(Intl, { Segmenter: undefined });
      prueba();
    });
  };

  enAmbos('acepta un emoji solo', () => {
    expect(primerEmoji('⚽')).toBe('⚽');
    expect(primerEmoji(' 🐶 ')).toBe('🐶');
  });

  enAmbos('conserva enteros los emojis compuestos', () => {
    for (const emoji of ['🏋️', '👍🏽', '👨‍👩‍👧', '🏳️‍🌈', '🇺🇾', '1️⃣', '❤️']) expect(primerEmoji(emoji)).toBe(emoji);
  });

  enAmbos('si vienen varios, se queda con el primero', () => {
    expect(primerEmoji('⚽🏀🎾')).toBe('⚽');
    expect(primerEmoji('🇺🇾🇦🇷')).toBe('🇺🇾');
  });

  enAmbos('saca el emoji de entre el texto', () => {
    expect(primerEmoji('fútbol ⚽ 5')).toBe('⚽');
  });

  enAmbos('rechaza lo que no es emoji', () => {
    for (const texto of ['', '   ', 'a', 'Fútbol', '123', '#', ':)', '$', 'ñ']) expect(primerEmoji(texto)).toBeNull();
  });
});
