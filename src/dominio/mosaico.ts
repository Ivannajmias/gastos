/** Por debajo de esta parte del total, una categoría no tiene lugar para leerse: va a "Otras". */
export const PARTE_MINIMA = 0.06;

export interface Tesela {
  clave: string;
  /** Posición y tamaño en porcentaje del mosaico. */
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/**
 * Reparte un rectángulo entre los ítems, con el área proporcional al valor. Parte la lista en dos
 * mitades de peso parecido y corta el rectángulo por su lado más largo, para que las teselas no queden finitas.
 * `proporcion` es ancho/alto del mosaico en pantalla; los ítems vienen ordenados de mayor a menor.
 */
export function mosaico(items: { clave: string; valor: number }[], proporcion: number): Tesela[] {
  const teselas: Tesela[] = [];
  const repartir = (lista: typeof items, caja: Caja) => {
    if (lista.length === 0) return;
    if (lista.length === 1) return void teselas.push({ clave: lista[0].clave, ...caja });
    const total = lista.reduce((suma, item) => suma + item.valor, 0);
    let corte = 1;
    let acumulado = lista[0].valor;
    while (corte < lista.length - 1 && acumulado + lista[corte].valor / 2 < total / 2) acumulado += lista[corte++].valor;
    const parte = total ? acumulado / total : 0.5;
    const aLoAncho = caja.ancho * proporcion >= caja.alto;
    const primera = aLoAncho ? { ...caja, ancho: caja.ancho * parte } : { ...caja, alto: caja.alto * parte };
    const segunda = aLoAncho
      ? { ...caja, x: caja.x + primera.ancho, ancho: caja.ancho - primera.ancho }
      : { ...caja, y: caja.y + primera.alto, alto: caja.alto - primera.alto };
    repartir(lista.slice(0, corte), primera);
    repartir(lista.slice(corte), segunda);
  };
  repartir(items.filter((item) => item.valor > 0), { x: 0, y: 0, ancho: 100, alto: 100 });
  return teselas;
}
