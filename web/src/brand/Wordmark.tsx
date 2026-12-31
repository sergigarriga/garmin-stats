import Box from '@mui/material/Box';
import { useResolvedMode } from '../theme';

// Logotipo «runch» (el de Instagram) pintado con el color de marca: --brand en modo claro, crema en oscuro.
// Se dibuja en línea (no como imagen) para que siga a las variables de index.html.
// El dibujo ya viene en la página (el logo de mientras carga, ver vite.config.ts): se copia de ahí en vez de bajarlo dos veces.
const svg = document.querySelector('.gs-splash')?.innerHTML ?? '';

export function Wordmark({ height = 26 }: { height?: number }) {
  const mode = useResolvedMode();
  return (
    <Box component="span" role="img" aria-label="runch" dangerouslySetInnerHTML={{ __html: svg }}
      sx={{ display: 'block', flexShrink: 0, lineHeight: 0, color: mode === 'dark' ? 'var(--brand-cream)' : 'var(--brand)',
        '& svg': { height, width: 'auto', display: 'block' } }} />
  );
}
