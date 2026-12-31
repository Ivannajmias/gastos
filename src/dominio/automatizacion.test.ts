import { describe, expect, it } from 'vitest';
import type { GastoRemoto } from '../contrato';
import type { Gasto, Regla } from '../db';
import { posiblesDuplicados } from './duplicados';
import { aplicarReglas, calcularParte, categoriaPorRegla, contiene, limpiarNombre } from './reglas';
import { aCsv, armarRespaldo, leerRespaldo } from './respaldo';
import { fusionar } from './sincronizacion';

const REGLAS: Regla[] = [
  { id: '1', texto: 'pedidosya', categoriaId: 'delivery', alias: 'PedidosYa' },
  { id: '2', texto: 'arcos dorados', categoriaId: 'restaurantes', alias: "McDonald's" },
  { id: '3', texto: 'pizzeria', categoriaId: 'restaurantes' },
  { id: '4', texto: 'spotify', categoriaId: 'streaming', alias: 'Spotify', parte: { tipo: 'monto', centavos: 150 } },
  { id: '5', texto: 'cancha norte', categoriaId: null, parte: { tipo: 'entre', personas: 14 } },
  { id: '6', texto: 'cabify', categoriaId: 'taxi', alias: 'Cabify' },
];

describe('limpieza de nombres', () => {
  it.each([
    ['DLO*PedidosYa Pizzeria MONTE', 'PedidosYa Pizzeria'],
    ['DLO*Arcos Dorados UY VIS3', 'Arcos Dorados'],
    ['DLO*PedidosYa Pizza PVIS3', 'PedidosYa Pizza'],
    ['GOOGLE *Spotify Music 855-8', 'Spotify Music'],
    ['SAN ROQUE BENITO BLANC MONTE', 'San Roque Benito Blanc'],
    ['DLO * CABIFY UY', 'Cabify'],
    ['MERPAGO*TIENDA  DE LA ESQUINA', 'Tienda De La Esquina'],
    ['MERCADOPAGO*KIOSCO 0800123456', 'Kiosco'],
    ['PAYPAL *STEAM GAMES', 'Steam Games'],
    ['dlocal*Rappi Uruguay', 'Rappi Uruguay'],
    ['FARMACIA EL TÚNEL MONTEVIDEO', 'Farmacia El Túnel'],
    ["MCDONALD'S TRES CRUCES", "Mcdonald's Tres Cruces"],
    ['TA-TA POCITOS', 'Ta-Ta Pocitos'],
  ])('%s → %s', (entrada, salida) => expect(limpiarNombre(entrada)).toBe(salida));

  it.each([
    ['Transferencia a Juan Pérez'],
    // una sigla sola no se pasa a minúsculas
    ['UTE'],
    // solo el lugar: no queda nada antes, no se corta
    ['UY'],
    // pasarela sin nada después
    ['DLO*'],
    // números cortos pueden ser parte del nombre
    ['Bar 62'],
    // escrito a mano con mayúsculas mixtas: no es texto del banco
    ['Cena en Monte'],
    ['Entradas vis3'],
    // un asterisco que no es de una pasarela conocida
    ['Uber *Trip'],
    ['San Roque Benito Blanc'],
  ])('no toca: %s', (texto) => expect(limpiarNombre(texto)).toBe(texto));

  it('solo el lugar: no se corta, aunque deja de gritar', () => expect(limpiarNombre('MONTE')).toBe('Monte'));
  it('una sigla con algo más pierde las mayúsculas (la arregla el nombre de la regla)', () => {
    expect(limpiarNombre('MERPAGO*UTE 123')).toBe('Ute 123');
    expect(aplicarReglas('MERPAGO*UTE 123', 100, [{ texto: 'ute', categoriaId: 'luz', alias: 'UTE' }]).nota).toBe('UTE');
  });
  it('nunca devuelve vacío si había algo', () => expect(limpiarNombre('  VIS3 ')).toBe('VIS3'));
  it('limpiar dos veces da lo mismo', () => {
    for (const texto of ['DLO*Arcos Dorados UY VIS3', 'SAN ROQUE BENITO BLANC MONTE', 'GOOGLE *Spotify Music 855-8']) {
      expect(limpiarNombre(limpiarNombre(texto))).toBe(limpiarNombre(texto));
    }
  });
});

describe('parte propia', () => {
  it('monto fijo', () => expect(calcularParte(400000, { tipo: 'monto', centavos: 28600 })).toBe(28600));
  it('dividir entre varios redondea a centavos', () => expect(calcularParte(400000, { tipo: 'entre', personas: 14 })).toBe(28571));
  it('sin parte es el total', () => expect(calcularParte(400000)).toBe(400000));
  it.each([
    ['mayor al total', { tipo: 'monto', centavos: 500000 }],
    ['igual al total', { tipo: 'monto', centavos: 400000 }],
    ['cero', { tipo: 'monto', centavos: 0 }],
    ['negativa', { tipo: 'monto', centavos: -5 }],
    ['con decimales', { tipo: 'monto', centavos: 10.5 }],
    ['entre cero', { tipo: 'entre', personas: 0 }],
    ['entre uno', { tipo: 'entre', personas: 1 }],
    ['entre negativos', { tipo: 'entre', personas: -2 }],
    ['entre tantos que no queda ni un centavo', { tipo: 'entre', personas: 900000 }],
  ] as const)('una parte sin sentido se ignora: %s', (_, parte) => expect(calcularParte(400000, parte)).toBe(400000));
});

describe('aplicar reglas a un gasto que llega', () => {
  it('sin regla, igual limpia el nombre', () => {
    expect(aplicarReglas('SAN ROQUE BENITO BLANC MONTE', 5000, REGLAS)).toEqual({ nota: 'San Roque Benito Blanc', centavos: 5000, categoriaId: null });
  });
  it('la regla pone nombre y categoría, comparando contra el texto original', () => {
    expect(aplicarReglas('DLO*Arcos Dorados UY VIS3', 45000, REGLAS)).toEqual({ nota: "McDonald's", centavos: 45000, categoriaId: 'restaurantes' });
    expect(aplicarReglas('DLO * CABIFY UY', 20000, REGLAS)).toEqual({ nota: 'Cabify', centavos: 20000, categoriaId: 'taxi' });
  });
  it('gana la regla más larga', () => {
    expect(aplicarReglas('DLO*PedidosYa Pizzeria MONTE', 60000, REGLAS)).toEqual({ nota: 'PedidosYa', centavos: 60000, categoriaId: 'delivery' });
  });
  it('Spotify compartido: nombre, categoría y parte fija', () => {
    expect(aplicarReglas('GOOGLE *Spotify Music 855-8', 599, REGLAS)).toEqual({ nota: 'Spotify', centavos: 150, categoriaId: 'streaming' });
  });
  it('fútbol: una regla sin nombre ni categoría solo divide', () => {
    expect(aplicarReglas('Transferencia a CANCHA NORTE SRL', 400000, REGLAS)).toEqual({ nota: 'Transferencia a CANCHA NORTE SRL', centavos: 28571, categoriaId: null });
  });
  it('cada dato sale de la regla más larga que lo tenga', () => {
    const reglas: Regla[] = [...REGLAS, { id: '7', texto: 'spotify music', categoriaId: null, alias: 'Spotify familiar' }];
    expect(aplicarReglas('GOOGLE *Spotify Music 855-8', 599, reglas)).toEqual({ nota: 'Spotify familiar', centavos: 150, categoriaId: 'streaming' });
  });
  it('una parte mayor al total no se aplica', () => expect(aplicarReglas('Spotify', 100, REGLAS).centavos).toBe(100));
  it('una regla sin categoría no tapa la categoría de otra más corta', () => {
    const reglas: Regla[] = [{ id: 'a', texto: 'cancha norte srl', categoriaId: null, alias: 'Fútbol' }, { id: 'b', texto: 'cancha', categoriaId: 'deporte' }];
    expect(categoriaPorRegla('CANCHA NORTE SRL', reglas)).toBe('deporte');
  });
  it('palabras enteras', () => {
    expect(contiene('DLO*PedidosYa Pizza PVIS3', 'pedidosya pizza')).toBe(true);
    expect(contiene('COMPUTER SHOP', 'ute')).toBe(false);
    expect(contiene('algo', ' ')).toBe(false);
  });
});

describe('fusionar con nombres y partes', () => {
  const remoto = (parcial: Partial<GastoRemoto>): GastoRemoto => ({
    id: 'mail:1', fecha: '2026-12-10', centavos: 45000, moneda: 'UYU', origen: 'banco', nota: 'DLO*Arcos Dorados UY VIS3', actualizado: 9, borrado: false, ...parcial,
  });
  const yaGuardado = (remotoOriginal: GastoRemoto, cambios: Partial<Gasto> = {}): Map<string, Gasto> => {
    const [guardado] = fusionar([remotoOriginal], new Map(), REGLAS).poner;
    return new Map([[guardado.id, { ...guardado, ...cambios }]]);
  };

  it('un gasto nuevo del banco llega con nombre limpio y guarda el texto original', () => {
    const [nuevo] = fusionar([remoto({})], new Map(), REGLAS).poner;
    expect(nuevo).toMatchObject({ nota: "McDonald's", notaOriginal: 'DLO*Arcos Dorados UY VIS3', centavos: 45000, categoriaId: 'restaurantes' });
    expect(nuevo.centavosTotal).toBeUndefined();
  });
  it('si el nombre no cambia, no se guarda el original aparte', () => {
    const [nuevo] = fusionar([remoto({ nota: 'Kiosco Pepe' })], new Map(), REGLAS).poner;
    expect(nuevo.nota).toBe('Kiosco Pepe');
    expect(nuevo.notaOriginal).toBeUndefined();
  });
  it('un gasto compartido llega con la parte propia y guarda el total', () => {
    const [nuevo] = fusionar([remoto({ nota: 'Transferencia a CANCHA NORTE SRL', centavos: 400000 })], new Map(), REGLAS).poner;
    expect(nuevo).toMatchObject({ centavos: 28571, centavosTotal: 400000, categoriaId: null });
  });
  it('lo de Splitwise no se renombra ni se divide: solo se categoriza', () => {
    const [nuevo] = fusionar([remoto({ id: 'sw:1', origen: 'splitwise', nota: 'Spotify de la casa', centavos: 599 })], new Map(), REGLAS).poner;
    expect(nuevo).toMatchObject({ nota: 'Spotify de la casa', centavos: 599, categoriaId: 'streaming' });
    expect(nuevo).not.toHaveProperty('notaOriginal');
  });

  it('si vuelve a llegar igual, conserva el nombre, la parte y la categoría que puso la persona', () => {
    const locales = yaGuardado(remoto({}), { nota: 'Almuerzo con Ana', centavos: 20000, centavosTotal: 45000, categoriaId: 'salidas', editado: true });
    const [otraVez] = fusionar([remoto({ actualizado: 10 })], locales, REGLAS).poner;
    expect(otraVez).toMatchObject({ nota: 'Almuerzo con Ana', notaOriginal: 'DLO*Arcos Dorados UY VIS3', centavos: 20000, centavosTotal: 45000, categoriaId: 'salidas', actualizado: 10 });
  });
  it('no vuelve a aplicar reglas nuevas sobre un gasto que ya estaba', () => {
    const locales = yaGuardado(remoto({ nota: 'KIOSCO PEPE' }));
    const reglas: Regla[] = [{ id: 'k', texto: 'kiosco pepe', categoriaId: 'super', alias: 'El kiosco', parte: { tipo: 'entre', personas: 2 } }];
    const [otraVez] = fusionar([remoto({ nota: 'KIOSCO PEPE' })], locales, reglas).poner;
    expect(otraVez).toMatchObject({ nota: 'Kiosco Pepe', notaOriginal: 'KIOSCO PEPE', centavos: 45000, categoriaId: null });
  });
  it('si el banco cambia el texto, el nombre puesto a mano se conserva y el original se actualiza', () => {
    const locales = yaGuardado(remoto({}), { nota: 'Almuerzo con Ana', editado: true });
    const [otraVez] = fusionar([remoto({ nota: 'DLO*Arcos Dorados UY' })], locales, REGLAS).poner;
    expect(otraVez).toMatchObject({ nota: 'Almuerzo con Ana', notaOriginal: 'DLO*Arcos Dorados UY' });
  });
  it('si el banco cambia el texto de uno sin tocar, se vuelve a limpiar', () => {
    const [otraVez] = fusionar([remoto({ nota: 'DLO*CABIFY UY' })], yaGuardado(remoto({})), REGLAS).poner;
    expect(otraVez).toMatchObject({ nota: 'Cabify', notaOriginal: 'DLO*CABIFY UY', categoriaId: 'restaurantes' });
  });
  it('si cambia el total, la parte vieja ya no vale: se recalcula con las reglas', () => {
    const locales = yaGuardado(remoto({ nota: 'Transferencia a CANCHA NORTE SRL', centavos: 400000 }));
    const [otraVez] = fusionar([remoto({ nota: 'Transferencia a CANCHA NORTE SRL', centavos: 420000 })], locales, REGLAS).poner;
    expect(otraVez).toMatchObject({ centavos: 30000, centavosTotal: 420000 });
  });
  it('un gasto de antes de esta versión (sin texto original) no se renombra al volver a llegar', () => {
    const viejo: Gasto = { id: 'mail:1', fecha: '2026-12-10', centavos: 45000, moneda: 'UYU', origen: 'banco', nota: 'DLO*Arcos Dorados UY VIS3', categoriaId: null, actualizado: 1 };
    const [otraVez] = fusionar([remoto({})], new Map([[viejo.id, viejo]]), REGLAS).poner;
    expect(otraVez).toMatchObject({ nota: 'DLO*Arcos Dorados UY VIS3', categoriaId: null });
  });
});

describe('repetidos con Splitwise', () => {
  it('un gasto del banco ya dividido se compara por su total', () => {
    const banco: Gasto = { id: 'mail:1', fecha: '2026-12-10', centavos: 28571, centavosTotal: 400000, moneda: 'UYU', origen: 'banco', nota: 'Cancha', categoriaId: null, actualizado: 1 };
    const splitwise: Gasto = { id: 'sw:1', fecha: '2026-12-11', centavos: 28571, pagado: 400000, moneda: 'UYU', origen: 'splitwise', nota: 'Fútbol', categoriaId: null, actualizado: 1 };
    expect(posiblesDuplicados([banco, splitwise])).toEqual([{ banco, splitwise }]);
  });
});

describe('copia de seguridad con los campos nuevos', () => {
  const GASTO: Gasto = {
    id: 'mail:1', fecha: '2026-12-10', centavos: 28571, centavosTotal: 400000, moneda: 'UYU', origen: 'banco', nota: 'Fútbol', notaOriginal: 'Transferencia a CANCHA NORTE SRL', editado: true, categoriaId: null, actualizado: 1,
  };

  it('conserva nombre original, total y automatizaciones', () => {
    const respaldo = armarRespaldo([GASTO], [], REGLAS);
    expect(leerRespaldo(JSON.stringify(respaldo))).toEqual(respaldo);
  });
  it('acepta una copia vieja, sin los campos nuevos', () => {
    const vieja = { version: 1, exportado: '', gastos: [{ ...GASTO, centavosTotal: undefined, notaOriginal: undefined }], categorias: [], reglas: [{ id: 'r', texto: 'ancap', categoriaId: 'nafta' }] };
    expect(leerRespaldo(JSON.stringify(vieja)).reglas).toHaveLength(1);
  });
  it.each([
    ['total menor que la parte', { gastos: [{ ...GASTO, centavosTotal: 100 }] }],
    ['total no entero', { gastos: [{ ...GASTO, centavosTotal: 4000.5 }] }],
    ['texto original que no es texto', { gastos: [{ ...GASTO, notaOriginal: 7 }] }],
    ['nombre de regla que no es texto', { reglas: [{ ...REGLAS[0], alias: 7 }] }],
    ['parte de tipo desconocido', { reglas: [{ ...REGLAS[0], parte: { tipo: 'porcentaje', valor: 10 } }] }],
    ['parte entre uno', { reglas: [{ ...REGLAS[0], parte: { tipo: 'entre', personas: 1 } }] }],
    ['parte de monto cero', { reglas: [{ ...REGLAS[0], parte: { tipo: 'monto', centavos: 0 } }] }],
    ['regla sin categoriaId', { reglas: [{ id: 'r', texto: 'x' }] }],
  ])('rechaza: %s', (_, parcial) => {
    expect(() => leerRespaldo(JSON.stringify({ version: 1, gastos: [], categorias: [], reglas: [], ...parcial }))).toThrow(/incompleta o dañada/);
  });

  it('el CSV suma el total y el texto original', () => {
    expect(aCsv([GASTO, { ...GASTO, centavosTotal: undefined, notaOriginal: undefined }], []).split('\r\n')).toEqual([
      'Fecha;Monto;Moneda;Categoría;Origen;Nota;Total;Texto original',
      '2026-12-10;285,71;UYU;Sin categoría;Banco;Fútbol;4000,00;Transferencia a CANCHA NORTE SRL',
      '2026-12-10;285,71;UYU;Sin categoría;Banco;Fútbol;;',
    ]);
  });
});
