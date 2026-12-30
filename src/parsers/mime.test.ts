import { describe, expect, it } from 'vitest';
import { parsearMail } from './index';
import { cabecera, cuerpoDe, htmlATexto, type Parte } from './mime';

// El "decodificador" de prueba devuelve el dato tal cual y anota el charset pedido.
const pedidos: string[] = [];
const decodificar = (datos: unknown, charset: string) => {
  pedidos.push(charset);
  return String(datos);
};

const HTML_SANTANDER = `<html><head><style>td{color:red}</style></head><body>
<h2>Aviso de transacci&oacute;n</h2>
<p>Se realiz&oacute; una transacci&oacute;n con tu tarjeta<br>VISA<br>terminada en<br>9876</p>
<table><tr><td>Importe:</td><td>UYU&nbsp;72,00</td></tr>
<tr><td>Establecimiento:</td><td>KIOSCO N&#186; 7</td></tr>
<tr><td>Fecha y hora:</td><td>29/dic./2026 21:35:04</td></tr></table>
<p>&iquest;No hiciste esta transacci&oacute;n?</p></body></html>`;

describe('htmlATexto', () => {
  it('saca etiquetas, estilos y entidades', () => {
    expect(htmlATexto('<style>p{}</style><p>Caf&eacute; &amp; t&#233; &#xF1;</p><div>dos</div>')).toBe('Café & té ñ\ndos');
  });
});

describe('cuerpoDe', () => {
  const mensaje: Parte = {
    mimeType: 'multipart/alternative',
    headers: [{ name: 'From', value: 'Banco <a@b.uy>' }],
    parts: [
      { mimeType: 'text/plain', headers: [{ name: 'Content-Type', value: 'text/plain; charset="ISO-8859-1"' }], body: { data: 'plano' } },
      { mimeType: 'text/html', body: { data: '<p>html</p>' } },
    ],
  };

  it('prefiere el texto plano y respeta su charset', () => {
    expect(cuerpoDe(mensaje, decodificar)).toBe('plano');
    expect(pedidos.at(-1)).toBe('ISO-8859-1');
  });
  it('sin texto plano convierte el HTML, aunque esté anidado', () => {
    const soloHtml: Parte = { mimeType: 'multipart/mixed', parts: [{ mimeType: 'multipart/related', parts: [mensaje.parts![1]] }] };
    expect(cuerpoDe(soloHtml, decodificar)).toBe('html');
    expect(pedidos.at(-1)).toBe('utf-8');
  });
  it('sin cuerpo devuelve vacío', () => expect(cuerpoDe({ mimeType: 'multipart/mixed' }, decodificar)).toBe(''));
  it('cabecera sin distinguir mayúsculas', () => expect(cabecera(mensaje, 'from')).toBe('Banco <a@b.uy>'));
});

describe('de punta a punta', () => {
  it('un mail solo HTML de Santander termina en gasto', () => {
    const cuerpo = cuerpoDe({ mimeType: 'text/html', body: { data: HTML_SANTANDER } }, decodificar);
    const r = parsearMail({ id: 'm', remitente: 'x@notificaciones.santander.com.uy', asunto: 'Aviso: uso de tarjeta de CREDITO', cuerpo, fecha: '2026-12-30T00:00:00Z' });
    expect(r).toMatchObject({ estado: 'ok', gasto: { centavos: 7200, moneda: 'UYU', descripcion: 'KIOSCO Nº 7', ultimos4: '9876' } });
  });
  it('Itaú con tildes rotas por la codificación igual se lee', () => {
    const cuerpo = 'VISA nro. ***1234 Importe: 25.0 UYU Comercio: ALMACEN EL FARO Adem\uFFFDs ingresando con tu documento';
    const r = parsearMail({ id: 'm', remitente: 'comunicaciones@itau.com.uy', asunto: 'Aviso', cuerpo, fecha: '2026-12-30T00:00:00Z' });
    expect(r).toMatchObject({ estado: 'ok', gasto: { descripcion: 'ALMACEN EL FARO' } });
  });
});
