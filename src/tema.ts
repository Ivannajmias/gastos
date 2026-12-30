/** Cómo se ve la app: lo que diga el celular, o claro u oscuro elegido a mano. */
export type Tema = 'auto' | 'claro' | 'oscuro';

export const TEMAS: Record<Tema, string> = { auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };

const CLAVE = 'tema';
/** Color de la barra del navegador en cada tema; coincide con --fondo. */
const COLOR_BARRA = { claro: '#f4ecdf', oscuro: '#111a26' };
const prefiereOscuro = matchMedia('(prefers-color-scheme: dark)');

export const temaGuardado = (): Tema => (localStorage.getItem(CLAVE) as Tema | null) ?? 'auto';

/** Pinta la app con el tema pedido. En automático sigue al celular. */
export function aplicarTema(tema: Tema = temaGuardado()) {
  const efectivo = tema === 'auto' ? (prefiereOscuro.matches ? 'oscuro' : 'claro') : tema;
  document.documentElement.dataset.tema = efectivo;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[efectivo]);
}

export function guardarTema(tema: Tema) {
  localStorage.setItem(CLAVE, tema);
  aplicarTema(tema);
}

// Si el celular cambia de claro a oscuro con la app abierta, el modo automático lo sigue
prefiereOscuro.addEventListener('change', () => aplicarTema());
