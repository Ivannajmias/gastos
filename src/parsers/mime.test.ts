import { describe, expect, it } from 'vitest';
import { parsearMail } from './index';
import { cabecera, cuerposDe, htmlATexto, type Parte } from './mime';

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

// Inventado: la misma forma que un aviso de consumo de Itaú, con negritas que parten el número de tarjeta.
const HTML_ITAU = `<html><head><title>Aviso</title></head><body><!-- plantilla 7 -->
<h3>Aviso de consumo aprobado con tarjeta de cr&eacute;dito</h3>
<p>Se aprob&oacute; un consumo con su tarjeta de cr&eacute;dito</p><p>Detalles:</p>
<p><b>VISA</b>&nbsp;nro. ***<b>1234</b><br>Importe:&#160;<b>585.0</b> <strong>UYU</strong><br>Comercio:&zwnj; ALMACEN <span>EL FARO</span> MONTE</p>
<p>Adem&aacute;s ingresando con tu documento y contrase&ntilde;a, a www.itau.com.uy pod&eacute;s ver el detalle.</p></body></html>`;
const ASUNTO_ITAU = 'Aviso de consumo aprobado con tarjeta de crédito';
const itau = (cuerpos: string[], asunto = ASUNTO_ITAU) =>
  parsearMail({ id: 'm', remitente: 'Itaú Comunicaciones <comunicaciones@itau.com.uy>', asunto, cuerpo: cuerpos[0] ?? '', cuerpoAlternativo: cuerpos[1], fecha: '2026-12-30T00:00:00Z' });
const GASTO_ITAU = { estado: 'ok', gasto: { medio: 'credito', centavos: 58500, moneda: 'UYU', descripcion: 'ALMACEN EL FARO MONTE', ultimos4: '1234' } };

describe('cuerposDe', () => {
  const mensaje: Parte = {
    mimeType: 'multipart/alternative',
    headers: [{ name: 'From', value: 'Banco <a@b.uy>' }],
    parts: [
      { mimeType: 'text/plain', headers: [{ name: 'Content-Type', value: 'text/plain; charset="ISO-8859-1"' }], body: { data: 'plano' } },
      { mimeType: 'text/html', body: { data: '<p>html</p>' } },
    ],
  };

  it('devuelve el texto plano y después el HTML, cada uno con su charset', () => {
    expect(cuerposDe(mensaje, decodificar)).toEqual(['plano', 'html']);
    expect(pedidos.slice(-2)).toEqual(['ISO-8859-1', 'utf-8']);
  });
  it('saltea una parte de texto plano vacía', () => {
    const planoVacio: Parte = { mimeType: 'multipart/alternative', parts: [{ mimeType: 'text/plain', body: { data: ' \n' } }, mensaje.parts![1]] };
    expect(cuerposDe(planoVacio, decodificar)).toEqual(['html']);
  });
  it('sin texto plano convierte el HTML, aunque esté anidado', () => {
    const soloHtml: Parte = { mimeType: 'multipart/mixed', parts: [{ mimeType: 'multipart/related', parts: [mensaje.parts![1]] }] };
    expect(cuerposDe(soloHtml, decodificar)).toEqual(['html']);
    expect(pedidos.at(-1)).toBe('utf-8');
  });
  it('sin cuerpo devuelve vacío', () => expect(cuerposDe({ mimeType: 'multipart/mixed' }, decodificar)).toEqual([]));
  it('cabecera sin distinguir mayúsculas', () => expect(cabecera(mensaje, 'from')).toBe('Banco <a@b.uy>'));
});

describe('de punta a punta', () => {
  it('un mail solo HTML de Santander termina en gasto', () => {
    const [cuerpo] = cuerposDe({ mimeType: 'text/html', body: { data: HTML_SANTANDER } }, decodificar);
    const r = parsearMail({ id: 'm', remitente: 'x@notificaciones.santander.com.uy', asunto: 'Aviso: uso de tarjeta de CREDITO', cuerpo, fecha: '2026-12-30T00:00:00Z' });
    expect(r).toMatchObject({ estado: 'ok', gasto: { centavos: 7200, moneda: 'UYU', descripcion: 'KIOSCO Nº 7', ultimos4: '9876' } });
  });
  it('Itaú con tildes rotas por la codificación igual se lee', () => {
    const cuerpo = 'VISA nro. ***1234 Importe: 25.0 UYU Comercio: ALMACEN EL FARO Adem\uFFFDs ingresando con tu documento';
    const r = parsearMail({ id: 'm', remitente: 'comunicaciones@itau.com.uy', asunto: 'Aviso', cuerpo, fecha: '2026-12-30T00:00:00Z' });
    expect(r).toMatchObject({ estado: 'ok', gasto: { descripcion: 'ALMACEN EL FARO' } });
  });
  it('Itaú solo HTML, con negritas que parten el número, entidades y comentarios', () => {
    expect(itau(cuerposDe({ mimeType: 'text/html', body: { data: HTML_ITAU } }, decodificar))).toMatchObject(GASTO_ITAU);
  });
  it('Itaú con una parte de texto plano inútil y el HTML bueno', () => {
    const mensaje: Parte = {
      mimeType: 'multipart/alternative',
      parts: [
        { mimeType: 'text/plain', body: { data: 'Este mensaje solo se puede ver en HTML.' } },
        { mimeType: 'text/html', body: { data: HTML_ITAU } },
      ],
    };
    expect(itau(cuerposDe(mensaje, decodificar))).toMatchObject(GASTO_ITAU);
  });
  it('un mail de Itaú que no es un movimiento no va a revisar', () => {
    const cuerpos = cuerposDe({ mimeType: 'text/html', body: { data: '<p>Detectamos un inicio de sesi&oacute;n en tu cuenta.</p>' } }, decodificar);
    expect(itau(cuerpos, 'Alerta por inicio de sesión')).toEqual({ estado: 'ajeno' });
  });
});
