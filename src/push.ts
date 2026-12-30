// Arma el pedido que dispara una notificación en el celular (Web Push sin contenido, firmado con VAPID).
// Sin dependencias del navegador ni de Node: corre en Apps Script, que no trae criptografía de curva elíptica.
import { p256 } from '@noble/curves/nist.js';

/** Cada servicio de notificaciones acepta la firma por 24 h como máximo; se usa la mitad. */
const SEGUNDOS_DE_VALIDEZ = 12 * 60 * 60;
/** Si el celular está apagado, el aviso lo espera hasta un día. */
const SEGUNDOS_DE_ESPERA = 24 * 60 * 60;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Base64 para URLs, sin relleno. Apps Script no tiene btoa. */
export function base64Url(bytes: Uint8Array): string {
  let texto = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const grupo = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const letras = Math.ceil(((Math.min(bytes.length - i, 3) * 8) / 6));
    for (let j = 0; j < letras; j++) texto += ALFABETO[(grupo >> (18 - 6 * j)) & 63];
  }
  return texto;
}

/** Solo para texto ASCII (JSON sin acentos, base64): Apps Script no tiene TextEncoder. */
const aBytes = (texto: string) => Uint8Array.from(texto, (letra) => letra.charCodeAt(0));
const deHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (par) => parseInt(par, 16));

/** Clave pública que la app le da al celular al suscribirse. Sale de la privada (64 caracteres hexadecimales). */
export const clavePublica = (privadaHex: string) => base64Url(p256.getPublicKey(deHex(privadaHex), false));

export interface PedidoPush {
  url: string;
  cabeceras: Record<string, string>;
}

/**
 * Pedido listo para mandar. `contacto` es una URL https que identifica a quien envía (la de la app);
 * los servicios de notificaciones la exigen pero no la usan para nada más.
 */
export function pedidoPush(suscripcion: string, privadaHex: string, contacto: string, ahoraMs: number): PedidoPush {
  const origen = /^https:\/\/[^/]+/.exec(suscripcion)?.[0];
  if (!origen) throw new Error('Suscripción inválida');
  const parte = (datos: object) => base64Url(aBytes(JSON.stringify(datos)));
  const firmado = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: origen, exp: Math.floor(ahoraMs / 1000) + SEGUNDOS_DE_VALIDEZ, sub: contacto })}`;
  const firma = base64Url(p256.sign(aBytes(firmado), deHex(privadaHex)));
  return {
    url: suscripcion,
    cabeceras: { Authorization: `vapid t=${firmado}.${firma}, k=${clavePublica(privadaHex)}`, TTL: String(SEGUNDOS_DE_ESPERA) },
  };
}
