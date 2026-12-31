import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// La app se parte en archivos (site/assets/*): al abrirla baja solo la primera pantalla y el resto llega por detrás.
// El nombre de cada archivo cambia con su contenido, así que el navegador los guarda para siempre.
// `npm run build:archivo` lo mete todo en un único index.html que se puede abrir con doble clic, sin servidor.
// Los datos van aparte en site/data.js (los escribe Python).
const BUILD_ID = String(Date.now());
const logo = () => readFileSync(new URL('./src/brand/runch-logo-terracota.svg', import.meta.url), 'utf8')
  .replace(/fill="#[0-9A-Fa-f]{6}"/, 'fill="currentColor"').replace(/(\.\d)\d+/g, '$1');  // un decimal sobra a este tamaño

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    ...(mode === 'archivo' ? [viteSingleFile()] : []),
    // Logo que se ve mientras carga y versión de esta compilación: Python la copia a data.js y la página se recarga
    // sola si detecta que hay una más nueva.
    { name: 'portada-de-carga', transformIndexHtml: (html) => html.replace('<!--logo-->', logo)
      .replace('</head>', `<meta name="app-build" content="${BUILD_ID}" /></head>`) },
  ],
  publicDir: 'public',  // manifiesto, service worker e iconos de la app instalable
  build: {
    outDir: '../site',
    emptyOutDir: false,
    chunkSizeWarningLimit: 900,
    rolldownOptions: mode === 'archivo' ? {} : {
      output: {
        // Lo que no cambia entre versiones (React y la base de MUI) va aparte: al publicar una versión nueva no se vuelve a bajar.
        codeSplitting: { groups: [{ name: 'base', test: /node_modules\/(react|react-dom|scheduler|stylis|@emotion|@mui\/(system|utils|styled-engine|private-theming))\// }] },
      },
    },
  },
}));
