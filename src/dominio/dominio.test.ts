import { describe, expect, it } from 'vitest';
import type { GastoRemoto } from '../contrato';
import { fusionar, leerCodigo } from './sincronizacion';
import { panoramaAnual } from './panorama';
import { mosaico } from './mosaico';
import type { Categoria, Gasto, Regla } from '../db';
import { FILTRO_SIN_CATEGORIA, convieneRecordar, arbol, aspecto, categoriaPorRegla, etiqueta } from './categorias';
import { mayoresCambios, panorama, promedioDiario, proyeccion, variacion } from './panorama';
import { formatearMonto, formatearRedondo, leerMonto, montoEditable, moverMes, nombreMes } from './formato';
import { aCsv, armarRespaldo, leerRespaldo } from './respaldo';
import { FUENTES, fuenteDe, opcionesPresentes } from './origen';
import { FILTROS_VACIOS, filtrar, resumir } from './resumen';

const CATEGORIAS: Categoria[] = [
  { id: 'trans', nombre: 'Transporte', padreId: null },
  { id: 'nafta', nombre: 'Nafta', padreId: 'trans' },
  { id: 'super', nombre: 'Supermercado', padreId: null },
];

const gasto = (parcial: Partial<Gasto>): Gasto => ({
  id: 'g1',
  fecha: '2026-12-10',
  centavos: 10000,
  moneda: 'UYU',
  origen: 'efectivo',
  categoriaId: null,
  nota: '',
  actualizado: 0,
  ...parcial,
});

const GASTOS: Gasto[] = [
  gasto({ id: 'a', centavos: 50000, categoriaId: 'super', nota: 'Tienda Inglesa' }),
  gasto({ id: 'b', centavos: 120000, categoriaId: 'nafta', origen: 'banco', fecha: '2026-12-12' }),
  gasto({ id: 'c', centavos: 30000, categoriaId: 'trans' }),
  gasto({ id: 'd', centavos: 2500, moneda: 'USD', origen: 'splitwise', categoriaId: 'borrada' }),
];

describe('formato', () => {
  it('formatea sin mezclar símbolos', () => {
    expect(formatearMonto(123456, 'UYU')).toBe('$\u00a01.234,56');
    expect(formatearMonto(999, 'USD')).toBe('US$\u00a09,99');
  });
  it('redondo, sin centavos', () => expect(formatearRedondo(4989049, 'UYU')).toBe('$\u00a049.890'));
  it('monto editable', () => expect(montoEditable(60000)).toBe('600,00'));
  it('mueve meses cruzando el año', () => {
    expect(moverMes('2026-12', 1)).toBe('2027-01');
    expect(moverMes('2026-01', -1)).toBe('2025-12');
  });
  it('nombre del mes', () => expect(nombreMes('2026-12')).toBe('diciembre de 2026'));
});

describe('categorías y reglas', () => {
  it('arma el árbol ordenado', () => {
    expect(arbol(CATEGORIAS).map((r) => [r.categoria.nombre, r.hijos.map((h) => h.nombre)])).toEqual([
      ['Supermercado', []],
      ['Transporte', ['Nafta']],
    ]);
  });
  it('etiqueta', () => {
    expect(etiqueta('nafta', CATEGORIAS)).toBe('Transporte › Nafta');
    expect(etiqueta('super', CATEGORIAS)).toBe('Supermercado');
    expect(etiqueta(null, CATEGORIAS)).toBe('Sin categoría');
  });

  const REGLAS: Regla[] = [
    { id: 'r1', texto: 'Tienda Inglesa', categoriaId: 'super' },
    { id: 'r2', texto: 'ancap', categoriaId: 'nafta' },
    { id: 'r3', texto: 'tienda', categoriaId: 'trans' },
    { id: 'r4', texto: '  ', categoriaId: 'trans' },
  ];
  it('ignora mayúsculas y tildes', () => expect(categoriaPorRegla('ESTACIÓN ÁNCAP 12', REGLAS)).toBe('nafta'));
  it('gana la regla más específica', () => expect(categoriaPorRegla('tienda inglesa pocitos', REGLAS)).toBe('super'));
  it('solo palabras enteras', () => {
    const cortas: Regla[] = [{ id: 'a', texto: 'ute', categoriaId: 'luz' }, { id: 'b', texto: 'ta-ta', categoriaId: 'super' }];
    expect(categoriaPorRegla('COMPUTER SHOP', cortas)).toBeNull();
    expect(categoriaPorRegla('MERPAGO*UTE 123', cortas)).toBe('luz');
    expect(categoriaPorRegla('TA TA POCITOS', cortas)).toBe('super');
  });
  it('no conviene recordar transferencias ni notas vacías', () => {
    expect(convieneRecordar('ABITAB COBRANZAS')).toBe(true);
    expect(convieneRecordar('Transferencia a Mercado Pago')).toBe(false);
    expect(convieneRecordar(' ')).toBe(false);
  });
  it('sin coincidencia ni reglas vacías', () => expect(categoriaPorRegla('farmacia', REGLAS)).toBeNull());
});

describe('resumen', () => {
  const resumen = resumir(GASTOS, CATEGORIAS);

  it('no mezcla monedas', () => {
    expect(resumen.UYU?.total).toBe(200000);
    expect(resumen.USD?.total).toBe(2500);
  });
  it('agrupa subcategorías bajo su categoría, de mayor a menor', () => {
    expect(resumen.UYU?.porCategoria).toEqual([
      { clave: 'trans', centavos: 150000, hijos: [{ clave: 'nafta', centavos: 120000 }] },
      { clave: 'super', centavos: 50000 },
    ]);
  });
  it('una categoría borrada cuenta como sin categoría', () => {
    expect(resumen.USD?.porCategoria).toEqual([{ clave: '', centavos: 2500 }]);
  });
  it('por origen', () => {
    expect(resumen.UYU?.porOrigen).toEqual([
      { clave: 'banco', centavos: 120000 },
      { clave: 'efectivo', centavos: 80000 },
    ]);
  });
});

describe('filtros', () => {
  const ids = (filtros: Partial<typeof FILTROS_VACIOS>) => filtrar(GASTOS, { ...FILTROS_VACIOS, ...filtros }, CATEGORIAS).map((g) => g.id);

  it('sin filtros ordena por fecha descendente', () => expect(ids({})[0]).toBe('b'));
  it('la categoría incluye sus subcategorías', () => expect(ids({ categoriaId: 'trans' })).toEqual(['b', 'c']));
  it('por moneda y origen', () => {
    expect(ids({ moneda: 'USD' })).toEqual(['d']);
    expect(ids({ origen: 'banco' })).toEqual(['b']);
  });

  it('por banco y por método de pago', () => {
    const delBanco = [gasto({ id: 'i', origen: 'banco', banco: 'itau', medio: 'credito' }), gasto({ id: 's', origen: 'banco', banco: 'santander', medio: 'debito' }), gasto({ id: 'm' })];
    const de = (filtros: Partial<typeof FILTROS_VACIOS>) => filtrar(delBanco, { ...FILTROS_VACIOS, ...filtros }, CATEGORIAS).map((g) => g.id);
    expect(de({ origen: 'itau' })).toEqual(['i']);
    expect(de({ origen: 'efectivo' })).toEqual(['m']);
    expect(de({ medio: 'debito' })).toEqual(['s']);
  });

  it('ofrece solo las opciones que tienen gastos, más la elegida', () => {
    const fuentes = [gasto({ origen: 'banco', banco: 'itau' }), gasto({})].map(fuenteDe);
    expect(opcionesPresentes(FUENTES, fuentes, '').map((o) => o.valor)).toEqual(['itau', 'efectivo']);
    expect(opcionesPresentes(FUENTES, fuentes, 'splitwise').map((o) => o.valor)).toEqual(['itau', 'splitwise', 'efectivo']);
  });
  it('por texto sin tildes', () => expect(ids({ texto: 'INGLÉSA' })).toEqual(['a']));
});

describe('copia de seguridad', () => {
  it('lo exportado se vuelve a leer igual', () => {
    const respaldo = armarRespaldo(GASTOS, CATEGORIAS, []);
    expect(leerRespaldo(JSON.stringify(respaldo))).toEqual(respaldo);
  });
  it.each([
    ['no es JSON', 'hola'],
    ['otra versión', JSON.stringify({ version: 99, gastos: [], categorias: [], reglas: [] })],
    ['falta una tabla', JSON.stringify({ version: 1, gastos: [] })],
    ['gasto con moneda inválida', JSON.stringify({ version: 1, gastos: [{ ...GASTOS[0], moneda: 'EUR' }], categorias: [], reglas: [] })],
    ['gasto con monto no entero', JSON.stringify({ version: 1, gastos: [{ ...GASTOS[0], centavos: 1.5 }], categorias: [], reglas: [] })],
  ])('rechaza: %s', (_, texto) => expect(() => leerRespaldo(texto)).toThrow());

  it('CSV con decimales con coma y celdas protegidas', () => {
    const csv = aCsv([gasto({ centavos: 123456, categoriaId: 'nafta', nota: '=SUMA(A1); "x"' })], CATEGORIAS);
    expect(csv.split('\r\n')).toEqual([
      'Fecha;Monto;Moneda;Categoría;Origen;Nota;Total;Texto original',
      `2026-12-10;1234,56;UYU;Transporte › Nafta;Efectivo;"'=SUMA(A1); ""x""";;`,
    ]);
  });
});

describe('panorama del inicio', () => {
  const PREVIOS: Gasto[] = [
    gasto({ id: 'p1', fecha: '2026-11-05', centavos: 40000, categoriaId: 'super' }),
    gasto({ id: 'p2', fecha: '2026-11-08', centavos: 200000, categoriaId: 'nafta' }),
    gasto({ id: 'p3', fecha: '2026-11-25', centavos: 900000, categoriaId: 'super' }),
  ];

  it('mes en curso: compara hasta el mismo día del mes anterior', () => {
    const p = panorama(GASTOS, PREVIOS, CATEGORIAS, 'UYU', '2026-12', '2026-12-15');
    expect(p).toMatchObject({ total: 200000, anterior: 240000, corte: 15, cantidad: 3 });
    expect(variacion(p.total, p.anterior)).toBe(-17);
    expect(p.categorias.map((f) => [f.clave, f.centavos, f.anterior])).toEqual([
      ['trans', 150000, 200000],
      ['super', 50000, 40000],
    ]);
    expect(p.dias).toHaveLength(31);
    expect([p.dias[9], p.dias[11]]).toEqual([80000, 120000]);
  });

  it('mes cerrado: compara los meses completos', () => {
    const p = panorama(GASTOS, PREVIOS, CATEGORIAS, 'UYU', '2026-12', '2027-01-03');
    expect(p).toMatchObject({ anterior: 1140000, corte: null });
    expect(promedioDiario(p)).toBe(Math.round(200000 / 31));
    expect(proyeccion(p)).toBeNull();
  });

  it('no mezcla monedas y sin mes anterior no hay variación', () => {
    const p = panorama(GASTOS, PREVIOS, CATEGORIAS, 'USD', '2026-12', '2026-12-15');
    expect(p).toMatchObject({ total: 2500, anterior: 0 });
    expect(variacion(p.total, p.anterior)).toBeNull();
  });

  it('mayor suba y mayor baja', () => {
    const { categorias } = panorama(GASTOS, PREVIOS, CATEGORIAS, 'UYU', '2026-12', '2026-12-15');
    const { suba, baja } = mayoresCambios(categorias);
    expect([suba?.clave, baja?.clave]).toEqual(['super', 'trans']);
    expect(mayoresCambios([])).toEqual({ suba: null, baja: null });
  });

  it('proyecta el cierre solo con el mes avanzado', () => {
    const p = panorama(GASTOS, [], CATEGORIAS, 'UYU', '2026-12', '2026-12-15');
    expect(proyeccion(p)).toBe(Math.round(200000 / 15) * 31);
    expect(proyeccion(panorama(GASTOS, [], CATEGORIAS, 'UYU', '2026-12', '2026-12-02'))).toBeNull();
  });

  it('filtra los gastos sin categoría', () => {
    expect(filtrar(GASTOS, { ...FILTROS_VACIOS, categoriaId: FILTRO_SIN_CATEGORIA }, CATEGORIAS).map((g) => g.id)).toEqual(['d']);
  });

  it('una subcategoría se dibuja como su categoría', () => {
    const conAspecto = [{ ...CATEGORIAS[0], emoji: '🚌', color: 3 }, ...CATEGORIAS.slice(1)];
    expect(aspecto('nafta', conAspecto)).toEqual({ nombre: 'Transporte', emoji: '🚌', color: 3 });
    expect(aspecto(null, conAspecto).color).toBeNull();
  });
});

describe('sincronización', () => {
  const codigo = (datos: object) => `GASTOS1.${btoa(JSON.stringify(datos))}`;
  const TOKEN = 'a'.repeat(64);
  const URL_SCRIPT = 'https://script.google.com/macros/s/XYZ/exec';

  it('lee el código de vinculación, aunque venga con saltos de línea', () => {
    const partido = codigo({ u: URL_SCRIPT, t: TOKEN }).replace(/(.{20})/g, '$1\n');
    expect(leerCodigo(partido)).toEqual({ url: URL_SCRIPT, token: TOKEN });
  });
  it.each([
    ['otro sitio', codigo({ u: 'https://ejemplo.com/exec', t: TOKEN })],
    ['token corto', codigo({ u: URL_SCRIPT, t: 'abc' })],
    ['sin prefijo', btoa(JSON.stringify({ u: URL_SCRIPT, t: TOKEN }))],
    ['basura', 'GASTOS1.%%%'],
  ])('rechaza código: %s', (_, texto) => expect(() => leerCodigo(texto)).toThrow(/no es válido/));

  const remoto = (parcial: Partial<GastoRemoto>): GastoRemoto => ({
    id: 'mail:1', fecha: '2026-12-10', centavos: 5000, moneda: 'UYU', origen: 'banco', nota: 'ANCAP', actualizado: 9, borrado: false, ...parcial,
  });
  const REGLAS: Regla[] = [{ id: 'r', texto: 'ancap', categoriaId: 'nafta' }];

  it('un gasto nuevo se categoriza con las reglas', () => {
    const { poner } = fusionar([remoto({}), remoto({ id: 'mail:2', nota: 'ABITAB' })], new Map(), REGLAS);
    expect(poner.map((g) => [g.id, g.categoriaId, g.origen])).toEqual([['mail:1', 'nafta', 'banco'], ['mail:2', null, 'banco']]);
    expect(poner[0]).not.toHaveProperty('borrado');
  });
  it('uno que ya estaba conserva la categoría elegida a mano y toma los datos nuevos', () => {
    const local = gasto({ id: 'mail:1', categoriaId: 'super', centavos: 1 });
    const { poner } = fusionar([remoto({ centavos: 7000 })], new Map([[local.id, local]]), REGLAS);
    expect(poner[0]).toMatchObject({ categoriaId: 'super', centavos: 7000 });
  });
  it('un borrado solo se borra si estaba', () => {
    const local = gasto({ id: 'mail:1' });
    expect(fusionar([remoto({ borrado: true }), remoto({ id: 'mail:9', borrado: true })], new Map([[local.id, local]]), REGLAS)).toEqual({ poner: [], borrar: ['mail:1'] });
  });
});

describe('panorama anual', () => {
  const del = (fecha: string, centavos: number, extra: Partial<Gasto> = {}) => gasto({ id: fecha + centavos, fecha, centavos, ...extra });
  const ACTUALES = [del('2026-01-10', 1000), del('2026-03-05', 5000, { nota: 'Pasaje' }), del('2026-03-20', 2000), del('2026-02-01', 900, { moneda: 'USD' })];
  const PREVIOS = [del('2025-02-01', 4000), del('2025-11-01', 7000)];

  it('año en curso: compara contra el anterior hasta la misma fecha y promedia los meses transcurridos', () => {
    const p = panoramaAnual(ACTUALES, PREVIOS, [], 'UYU', '2026', '2026-04-15');
    expect(p).toMatchObject({ total: 8000, anterior: 4000, enCurso: true, mesesContados: 4, promedioMensual: 2000, cantidad: 3 });
    expect(p.meses).toEqual([1000, 0, 7000, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(p.mayor?.nota).toBe('Pasaje');
  });
  it('año terminado: compara contra el anterior completo y promedia doce meses', () => {
    // Quien empezó a anotar en octubre promedia sobre tres meses, no sobre doce
    const tardio = [gasto({ fecha: '2026-10-05', centavos: 3000 }), gasto({ fecha: '2026-12-01', centavos: 6000 })];
    expect(panoramaAnual(tardio, [], [], 'UYU', '2026', '2026-12-30')).toMatchObject({ mesesContados: 3, promedioMensual: 3000 });
    expect(panoramaAnual(ACTUALES, PREVIOS, [], 'UYU', '2026', '2027-02-01')).toMatchObject({ anterior: 11000, enCurso: false, mesesContados: 12, promedioMensual: 667 });
  });
  it('no mezcla monedas', () => {
    expect(panoramaAnual(ACTUALES, PREVIOS, [], 'USD', '2026', '2026-04-15')).toMatchObject({ total: 900, anterior: 0, cantidad: 1 });
  });
});

describe('año: cambios y evolución', () => {
  const CATS: Categoria[] = [
    { id: 'comida', nombre: 'Comida', padreId: null },
    { id: 'resto', nombre: 'Restaurantes', padreId: 'comida' },
    { id: 'casa', nombre: 'Casa', padreId: null },
    { id: 'viajes', nombre: 'Viajes', padreId: null },
  ];
  const del = (fecha: string, centavos: number, categoriaId: string | null) => gasto({ id: fecha + categoriaId, fecha, centavos, categoriaId });
  const p = panoramaAnual(
    [del('2026-01-10', 3000, 'casa'), del('2026-03-05', 500, 'resto'), del('2026-03-20', 200, 'comida')],
    [del('2025-01-10', 2000, 'casa'), del('2025-02-01', 900, 'viajes')],
    CATS, 'UYU', '2026', '2027-01-01',
  );

  it('ordena de lo que más subió a lo que más bajó e incluye lo que quedó en cero', () => {
    expect(p.cambios).toEqual([{ clave: 'casa', diferencia: 1000 }, { clave: 'comida', diferencia: 700 }, { clave: 'viajes', diferencia: -900 }]);
  });
  it('la evolución suma las subcategorías en su categoría, mes por mes', () => {
    expect(p.evolucion.map((e) => [e.clave, e.meses[0], e.meses[2]])).toEqual([['casa', 3000, 0], ['comida', 0, 700]]);
  });
  it('sin año anterior no hay cambios que mostrar', () => {
    expect(panoramaAnual([del('2026-01-10', 3000, 'casa')], [], CATS, 'UYU', '2026', '2027-01-01').cambios).toEqual([]);
  });
});

describe('mosaico', () => {
  const area = (t: { ancho: number; alto: number }) => (t.ancho * t.alto) / 100;
  it('el área de cada tesela es proporcional a su valor y entre todas cubren todo', () => {
    const teselas = mosaico([{ clave: 'a', valor: 50 }, { clave: 'b', valor: 30 }, { clave: 'c', valor: 20 }], 1.3);
    expect(teselas.map((t) => [t.clave, Math.round(area(t))])).toEqual([['a', 50], ['b', 30], ['c', 20]]);
    for (const t of teselas) expect(t.x + t.ancho <= 100.001 && t.y + t.alto <= 100.001).toBe(true);
  });
  it('un solo ítem ocupa todo; los de valor cero no aparecen', () => {
    expect(mosaico([{ clave: 'a', valor: 10 }, { clave: 'b', valor: 0 }], 1)).toEqual([{ clave: 'a', x: 0, y: 0, ancho: 100, alto: 100 }]);
  });
});

describe('leerMonto', () => {
  it.each([
    ['1250', 125000],
    ['1250,5', 125050],
    ['1250.50', 125050],
    ['1.250,50', 125050],
    ['1.234', 123400],
    [' 12,05 ', 1205],
  ])('lee %s', (texto, centavos) => expect(leerMonto(texto)).toBe(centavos));

  it.each(['10,999', '1,234.56', '12.5.3', '0', '-50', 'abc12x', '', '99999999999999999999'])('rechaza %s en vez de adivinar', (texto) =>
    expect(leerMonto(texto)).toBeNull(),
  );
});

describe('panorama: categorías que cayeron a cero', () => {
  it('cuentan como la mayor baja aunque este mes no tengan gastos', () => {
    const categorias = [
      { id: 'compras', nombre: 'Compras', padreId: null },
      { id: 'super', nombre: 'Super', padreId: null },
    ] as Categoria[];
    const base = { id: 'x', moneda: 'UYU', origen: 'efectivo', nota: '', actualizado: 0 } as Gasto;
    const actuales = [{ ...base, fecha: '2026-11-05', centavos: 3000, categoriaId: 'super' }];
    const previos = [
      { ...base, fecha: '2026-10-05', centavos: 5000, categoriaId: 'super' },
      { ...base, fecha: '2026-10-06', centavos: 90000, categoriaId: 'compras' },
    ];
    const p = panorama(actuales, previos, categorias, 'UYU', '2026-11', '2026-12-30');
    expect(mayoresCambios([...p.categorias, ...p.cayeron]).baja).toMatchObject({ clave: 'compras', centavos: 0, anterior: 90000 });
  });
});
