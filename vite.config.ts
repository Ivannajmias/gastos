import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const COLOR_APP = '#0f766e';

export default defineConfig({
  // Rutas relativas: la app funciona igual en la raíz de un dominio o en una subcarpeta
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Suma al service worker generado el código que muestra las notificaciones
      workbox: { importScripts: ['avisos-sw.js'], globPatterns: ['**/*.{js,css,html,woff2}'] },
      includeAssets: ['icono.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Gastos',
        short_name: 'Gastos',
        description: 'Mis gastos, guardados en mi celular.',
        lang: 'es-UY',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        theme_color: COLOR_APP,
        background_color: COLOR_APP,
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
