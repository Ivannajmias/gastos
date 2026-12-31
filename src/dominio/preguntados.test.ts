import { describe, expect, it } from 'vitest';
import type { Gasto } from '../db';
import { clavePareja, porPreguntar, recordar } from './preguntados';

const gasto = (id: string) => ({ id }) as Gasto;
const id = (g: Gasto) => g.id;

describe('preguntar una sola vez', () => {
  it('sin nada preguntado, queda todo por preguntar', () => {
    expect(porPreguntar([gasto('a'), gasto('b')], [], id).map(id)).toEqual(['a', 'b']);
  });

  it('lo ya preguntado no vuelve a salir, se haya respondido o no', () => {
    expect(porPreguntar([gasto('a'), gasto('b'), gasto('c')], ['a', 'c'], id).map(id)).toEqual(['b']);
  });

  it('con todo preguntado no queda nada, aunque sigan sin categoría', () => {
    expect(porPreguntar([gasto('a')], ['a'], id)).toEqual([]);
  });

  it('un gasto nuevo se pregunta aunque los anteriores ya se hayan preguntado', () => {
    expect(porPreguntar([gasto('nuevo'), gasto('a')], ['a'], id).map(id)).toEqual(['nuevo']);
  });

  it('recordar suma sin repetir', () => {
    expect(recordar(['a'], ['a', 'b'], ['a', 'b', 'c'])).toEqual(['a', 'b']);
  });

  it('recordar olvida lo que ya tiene categoría o ya no existe', () => {
    expect(recordar(['a', 'borrado', 'clasificado'], [], ['a'])).toEqual(['a']);
  });

  it('una pareja se recuerda por sus dos gastos', () => {
    const pareja = { banco: gasto('b1'), splitwise: gasto('s1') };
    expect(porPreguntar([pareja], [clavePareja(pareja)], clavePareja)).toEqual([]);
    expect(porPreguntar([{ banco: gasto('b1'), splitwise: gasto('s2') }], [clavePareja(pareja)], clavePareja)).toHaveLength(1);
  });
});
