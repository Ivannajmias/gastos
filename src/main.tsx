import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import './estilos.css';
import './estilos/categorias.css';
import './estilos/reparto.css';
import './estilos/automatizaciones.css';
import './estilos/navegacion.css';
import { aplicarTema } from './tema';

// Antes de dibujar, para que no parpadee el tema equivocado
aplicarTema();

// Pide al navegador que no borre los datos locales si falta espacio.
navigator.storage?.persist?.();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
