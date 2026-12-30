import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { base64Url, clavePublica, pedidoPush } from './push';

// Clave inventada para el test
const PRIVADA = '1f'.repeat(32);
const SUSCRIPCION = 'https://push.ejemplo.com/enviar/abc123';
const AHORA = Date.UTC(2026, 11, 30);

describe('notificaciones push', () => {
  it.each([[[], ''], [[255], '_w'], [[255, 254], '__4'], [[72, 111, 108, 97], 'SG9sYQ']])('base64 para URL de %j', (bytes, esperado) => {
    expect(base64Url(Uint8Array.from(bytes))).toBe(esperado);
  });

  it('la clave pública es un punto sin comprimir de 65 bytes', () => {
    const bytes = Buffer.from(clavePublica(PRIVADA), 'base64url');
    expect([bytes.length, bytes[0]]).toEqual([65, 4]);
  });

  it('arma un pedido con firma válida para esa clave pública', () => {
    const { url, cabeceras } = pedidoPush(SUSCRIPCION, PRIVADA, 'https://ejemplo.github.io/gastos/', AHORA);
    const [, jwt, publica] = /^vapid t=(.+), k=(.+)$/.exec(cabeceras.Authorization)!;
    const [cabecera, datos, firma] = jwt.split('.');
    const punto = Buffer.from(publica, 'base64url');
    const clave = createPublicKey({
      key: { kty: 'EC', crv: 'P-256', x: punto.subarray(1, 33).toString('base64url'), y: punto.subarray(33).toString('base64url') },
      format: 'jwk',
    });

    expect(url).toBe(SUSCRIPCION);
    expect(publica).toBe(clavePublica(PRIVADA));
    expect(JSON.parse(Buffer.from(cabecera, 'base64url').toString())).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(Buffer.from(datos, 'base64url').toString())).toEqual({ aud: 'https://push.ejemplo.com', exp: AHORA / 1000 + 43200, sub: 'https://ejemplo.github.io/gastos/' });
    expect(verify('sha256', Buffer.from(`${cabecera}.${datos}`), { key: clave, dsaEncoding: 'ieee-p1363' }, Buffer.from(firma, 'base64url'))).toBe(true);
  });

  it('rechaza una suscripción que no es https', () => {
    expect(() => pedidoPush('http://push.ejemplo.com/x', PRIVADA, 'https://a.b/', AHORA)).toThrow(/inválida/);
  });
});
