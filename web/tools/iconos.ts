import { existsSync, readFileSync } from 'node:fs';

// Iconos de línea fina. El código sigue pidiendo `@mui/icons-material/Nombre` (así hay tipos y nombres conocidos) y aquí se
// cambia el dibujo por el mismo icono de Material Symbols con trazo fino, que es el que pega con la letra de la app.
// Para otro grosor: cambiar el paquete (`svg-200`, `svg-300`, `svg-400`).
const DIR = new URL('../node_modules/@material-symbols/svg-300/rounded/', import.meta.url);

/** Los que en Material Symbols se llaman de otra forma. */
const NAME: Record<string, string> = {
  AddCircleOutline: 'add_circle', ChatBubbleOutline: 'chat_bubble', CardGiftcard: 'featured_seasonal_and_gifts', DeleteOutline: 'delete', EmojiEvents: 'trophy',
  ErrorOutline: 'error', ExpandMore: 'keyboard_arrow_down', FavoriteBorder: 'favorite', Insights: 'monitoring',
  InstallMobile: 'mobile_arrow_down', NewReleases: 'release_alert', RemoveCircleOutline: 'do_not_disturb_on', Star: 'star-fill', StarBorder: 'star',
  TipsAndUpdates: 'lightbulb', WarningAmber: 'warning', WbCloudy: 'partly_cloudy_day', CheckCircle: 'check_circle',
};
/** Dibujados aquí: trazo de 1,4 en una caja de 24. La chispa de la IA, y el sol en el horizonte de «Hoy». */
const OWN: Record<string, string> = {
  AutoAwesome: 'M10.5 4.5c.8 4.4 2.3 5.900 6.700 6.700-4.400.8-5.900 2.300-6.700 6.700-.8-4.400-2.300-5.900-6.700-6.700 4.400-.8 5.900-2.300 6.700-6.700ZM18.500 3.200v4M16.500 5.200h4M18.800 16.600v3.200M17.200 18.200h3.200',
  Home: 'M3.500 17.800h17M7 17.800a5.400 5.400 0 1 1 10 0',
};

const ID = /^@mui\/icons-material\/(\w+)$/;

export function thinIcons() {
  return {
    name: 'iconos-finos',
    enforce: 'pre' as const,
    resolveId: (id: string) => { const m = ID.exec(id); return m ? `\0icons-material/${m[1]}.js` : undefined; },
    load(id: string) {
      const m = /^\0icons-material\/(\w+)\.js$/.exec(id);
      if (!m) return undefined;
      const base = m[1].replace(/(Outlined|Rounded|Filled|Sharp|TwoTone)$/, '');
      const own = OWN[base];
      const file = new URL(`${NAME[base] ?? base.replace(/(?<!^)([A-Z])/g, '_$1').toLowerCase()}.svg`, DIR);
      if (!own && !existsSync(file)) throw new Error(`Sin icono fino para ${m[1]}: añádelo a NAME en tools/iconos.ts`);
      const path = own
        ? `{ d: ${JSON.stringify(own.replace(/(\.\d)00?/g, '$1'))}, fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }`
        : `{ d: ${JSON.stringify(/ d="([^"]+)"/.exec(readFileSync(file, 'utf8'))![1])}, transform: 'matrix(.025 0 0 .025 0 24)' }`;
      return `import { createSvgIcon } from '@mui/material/utils';\nimport { jsx } from 'react/jsx-runtime';\nexport default createSvgIcon(jsx('path', ${path}), '${m[1]}');`;
    },
  };
}
