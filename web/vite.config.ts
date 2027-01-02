import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { PAGE_FILES } from './src/pageFiles.ts';
import { thinIcons } from './tools/iconos.ts';

// La app se parte en archivos (site/assets/*): al abrirla baja solo la primera pantalla y el resto llega por detrás.
// El nombre de cada archivo cambia con su contenido, así que el navegador los guarda para siempre.
// `npm run build:archivo` lo mete todo en un único index.html que se puede abrir con doble clic, sin servidor.
// Los datos van aparte en site/data.js (los escribe Python).
const BUILD_ID = String(Date.now());
const logo = () => readFileSync(new URL('./src/brand/runch-logo-terracota.svg', import.meta.url), 'utf8')
  .replace(/fill="#[0-9A-Fa-f]{6}"/, 'fill="currentColor"').replace(/(\.\d)\d+/g, '$1');  // un decimal sobra a este tamaño

/** Fecha de las últimas novedades: decide si se ve el botón, y así la lista entera puede bajar más tarde. */
const newsDate = () => readFileSync(new URL('./src/whatsnew.tsx', import.meta.url), 'utf8').match(/\bid: '[^']+', date: '([\d-]+)'/)![1];

/** Página → archivos que necesita además de los del arranque. */
function pageFiles(bundle?: Record<string, { type: string; fileName: string; isEntry?: boolean; facadeModuleId?: string | null; imports?: string[] }>) {
  if (!bundle) return {};
  const needs = (file: string, seen = new Set<string>()) => {
    if (!seen.has(file)) { seen.add(file); bundle[file]?.imports?.forEach((f) => needs(f, seen)); }
    return seen;
  };
  const chunks = Object.values(bundle).filter((f) => f.type === 'chunk');
  const start = needs(chunks.find((c) => c.isEntry)!.fileName);
  return Object.fromEntries(Object.entries(PAGE_FILES).flatMap(([key, name]) => {
    const c = chunks.find((x) => x.facadeModuleId?.endsWith(`/pages/${name}.tsx`));
    return c ? [[key, [...needs(c.fileName)].filter((f) => !start.has(f)).map((f) => `./${f}`)]] : [];
  }));
}

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __NEWS_DATE__: JSON.stringify(newsDate()) },
  plugins: [
    thinIcons(),
    react(),
    ...(mode === 'archivo' ? [viteSingleFile()] : []),
    // Logo que se ve mientras carga, archivos de cada página (para pedirlos sin esperar a que la app arranque) y versión de
    // esta compilación: Python la copia a data.js y la página se recarga sola si detecta que hay una más nueva.
    { name: 'portada-de-carga', transformIndexHtml: { order: 'post', handler: (html, { bundle }) => html.replace('<!--logo-->', logo)
      .replace('{/*paginas*/}', () => JSON.stringify(pageFiles(bundle)))
      .replace(/<!--(?!\[)[\s\S]*?-->/g, '').replace(/^\s*\/\/ .*\n/gm, '').replace(/\/\* [\s\S]*?\*\//g, '').replace(/\n\s+/g, '\n')  // sin comentarios ni sangría: baja antes
      .replace('</head>', `<meta name="app-build" content="${BUILD_ID}" /></head>`) } },
  ],
  publicDir: 'public',  // manifiesto, service worker e iconos de la app instalable
  build: {
    outDir: '../site',
    emptyOutDir: false,
    chunkSizeWarningLimit: 900,
    modulePreload: { polyfill: false },  // todos los navegadores que abren la app ya lo entienden
    rolldownOptions: mode === 'archivo' ? {} : {
      output: {
        // Lo que no cambia entre versiones (React y la base de MUI) va aparte: al publicar una versión nueva no se vuelve a bajar.
        codeSplitting: { groups: [
          // Piezas pequeñas que casi siempre bajan a la vez: cada archivo suelto cuesta casi 1 kB solo de cabeceras.
          { name: 'tarjetas', priority: 1, includeDependenciesRecursively: false, test: /src\/(cards|useful)\.tsx|icons-material\/(esm\/)?(AutoAwesomeOutlined|LocalFireDepartmentRounded|ThumbUpOutlined|ThumbDownOutlined)\./ },
          { name: 'iconos', priority: 1, includeDependenciesRecursively: false, test: /icons-material\/(esm\/)?(ChevronLeft|ChevronRight|ContentCopy|Bolt|Search|Replay|OpenInNew|Tune)Rounded\./ },
          { name: 'base', test: /node_modules\/(react|react-dom|scheduler|stylis|clsx|@emotion|@mui\/(system|utils|styled-engine|private-theming)|@mui\/material\/(esm\/)?(styles|colors|utils|internal|transitions|zero-styled|DefaultPropsProvider|InitColorSchemeScript|GlobalStyles|CssBaseline|useMediaQuery|useLazyRipple|SvgIcon|ButtonBase|Button|ButtonGroup|IconButton|Typography|Paper|Card|Stack|Box|Container|Toolbar|AppBar|CircularProgress|ToggleButton|ToggleButtonGroup)\/|@mui\/material\/[\w/]*(colors|styles))/ }] },
      },
    },
  },
}));
