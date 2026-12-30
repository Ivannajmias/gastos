import { describe, expect, it } from 'vitest';
import { parsearMail, type Mail } from './index';
import { aCentavos } from './texto';

// Todos los datos son inventados: mismos formatos que los avisos reales, otros números y comercios.
const PIE = 'Además ingresando con tu documento y contraseña, a www.itau.com.uy podés ver el detalle\nde todos tus movimientos.\n\nItaú';

const mail = (parcial: Partial<Mail>): Mail => ({
  id: 'msg-1',
  remitente: 'Itaú Comunicaciones <comunicaciones@itau.com.uy>',
  asunto: 'Aviso',
  cuerpo: '',
  fecha: '2026-03-01T01:30:00Z',
  ...parcial,
});

const itau = (cuerpo: string, asunto = 'Aviso') => parsearMail(mail({ cuerpo: `${cuerpo}\n\n${PIE}`, asunto }));

const santander = (cuerpo: string, asunto = 'Aviso: uso de tarjeta de CREDITO') =>
  parsearMail(mail({ remitente: 'Banco Santander <notificaciones@notificaciones.santander.com.uy>', asunto, cuerpo }));

describe('aCentavos', () => {
  it.each([
    ['600.00', 60000],
    ['25.0', 2500],
    ['72,00', 7200],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['55350.00', 5535000],
    ['7', 700],
    ['1.234', 123400],
  ])('%s', (texto, centavos) => expect(aCentavos(texto)).toBe(centavos));

  it('rechaza lo que no es un monto', () => expect(aCentavos('abc')).toBeNull());
});

describe('Itaú', () => {
  it('consumo con crédito', () => {
    const r = itau(
      'Aviso de consumo aprobado con tarjeta de crédito\n\nSe aprobó un consumo con su tarjeta de crédito\n\nDetalles:\n\nVISA nro. ***1234\nImporte: 25.0 UYU\nComercio: ALMACEN EL FARO',
    );
    expect(r).toEqual({
      estado: 'ok',
      gasto: {
        idMensaje: 'msg-1',
        banco: 'itau',
        medio: 'credito',
        centavos: 2500,
        moneda: 'UYU',
        descripcion: 'ALMACEN EL FARO',
        ultimos4: '1234',
        // 01:30 UTC del 1/3 es 22:30 del 28/2 en Uruguay
        fecha: '2026-02-28T22:30:00-03:00',
      },
    });
  });

  it('consumo con crédito en dólares', () => {
    const r = itau('VISA nro. ***1234 Importe: 1,049.99 USD Comercio: TIENDA ONLINE SA');
    expect(r).toMatchObject({ estado: 'ok', gasto: { centavos: 104999, moneda: 'USD', descripcion: 'TIENDA ONLINE SA' } });
  });

  it('consumo con débito', () => {
    const r = itau(
      'Se aprobo un consumo de su tarjeta Visa terminada en 5678 . Realizado en FARMACIA\nDEL PUERTO VIS3 Monto: 855.00 Pesos. Si no fuiste tú comunicate al 1784.',
    );
    expect(r).toMatchObject({
      estado: 'ok',
      gasto: { medio: 'debito', centavos: 85500, moneda: 'UYU', descripcion: 'FARMACIA DEL PUERTO VIS3', ultimos4: '5678' },
    });
  });

  it('consumo con débito en dólares', () => {
    const r = itau('Se aprobo un consumo de su tarjeta Visa terminada en 5678 . Realizado en APP*MUSICA Monto: 9.99 Dolares. Si no fuiste tú');
    expect(r).toMatchObject({ estado: 'ok', gasto: { centavos: 999, moneda: 'USD' } });
  });

  it('transferencia con banco destino', () => {
    const r = itau(
      'Transferencia realizada.\n\nDetalles:\n\nTransferencia realizada desde la cuenta ****4321\nImporte: 600.00 UYU\nCuenta destino: 9990001112223\nBanco/Institución destino: Banco Ejemplo',
    );
    expect(r).toMatchObject({
      estado: 'ok',
      gasto: { medio: 'transferencia', centavos: 60000, moneda: 'UYU', descripcion: 'Transferencia a Banco Ejemplo', ultimos4: '4321' },
    });
  });

  it('transferencia sin banco destino y con moneda URGP', () => {
    const r = itau('Transferencia realizada desde la cuenta ****4321 Importe: 12500.00 URGP Cuenta destino: 8888');
    expect(r).toMatchObject({
      estado: 'ok',
      gasto: { centavos: 1250000, moneda: 'UYU', descripcion: 'Transferencia a cuenta 8888' },
    });
  });

  it('moneda desconocida va a revisar', () => {
    const r = itau('VISA nro. ***1234 Importe: 10.00 EUR Comercio: CAFE PARIS');
    expect(r).toEqual({ estado: 'revisar', idMensaje: 'msg-1', banco: 'itau', asunto: 'Aviso', motivo: 'Moneda desconocida: EUR' });
  });

  it('aviso con otro formato va a revisar, no se descarta', () => {
    const r = itau('Te contamos las novedades de este mes.', 'Novedades');
    expect(r).toMatchObject({ estado: 'revisar', asunto: 'Novedades', motivo: 'Formato de aviso no reconocido' });
  });
});

describe('Santander', () => {
  const ENCABEZADO = 'Aviso de transacción\n\nSe realizó una transacción con tu tarjeta\nVISA\nterminada en\n9876\n\n';
  const CIERRE = '\n\n¿No hiciste esta transacción?\nContactanos al 132';
  const ESPERADO = {
    banco: 'santander',
    medio: 'credito',
    centavos: 7200,
    moneda: 'UYU',
    descripcion: 'KIOSCO N× 7',
    ultimos4: '9876',
    fecha: '2026-12-29T21:35:04-03:00',
  };

  it('etiquetas y valores por fila', () => {
    const r = santander(`${ENCABEZADO}Importe: UYU 72,00\nEstablecimiento: KIOSCO N× 7\nFecha y hora: 29/dic./2026 21:35:04${CIERRE}`);
    expect(r).toMatchObject({ estado: 'ok', gasto: ESPERADO });
  });

  it('etiquetas en una columna y valores en otra', () => {
    const r = santander(`${ENCABEZADO}Importe:\nEstablecimiento:\nFecha y hora:\nUYU 72,00\nKIOSCO N×\n7\n29/dic./2026\n21:35:04${CIERRE}`);
    expect(r).toMatchObject({ estado: 'ok', gasto: ESPERADO });
  });

  it('débito en dólares con miles, mes "sept."', () => {
    const r = santander(
      `${ENCABEZADO}Importe: USD 1.250,50\nEstablecimiento: HOTEL DEL MAR\nFecha y hora: 3/sept./2026 08:05:00${CIERRE}`,
      'Aviso: uso de tarjeta de DEBITO',
    );
    expect(r).toMatchObject({
      estado: 'ok',
      gasto: { medio: 'debito', centavos: 125050, moneda: 'USD', fecha: '2026-09-03T08:05:00-03:00' },
    });
  });

  it('formato desconocido va a revisar', () => {
    expect(santander('Tu resumen ya está disponible.')).toMatchObject({ estado: 'revisar', banco: 'santander' });
  });
});

describe('otros remitentes', () => {
  it('un mail que no es de un banco conocido es ajeno', () => {
    expect(parsearMail(mail({ remitente: 'Alguien <alguien@example.com>', cuerpo: 'Importe: 10.00 UYU' }))).toEqual({ estado: 'ajeno' });
  });
});
