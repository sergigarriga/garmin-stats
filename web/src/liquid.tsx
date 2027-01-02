// Movimiento «de agua»: la ficha elegida se estira hacia donde va (el borde de delante corre, el de detrás llega después
// con un pequeño rebote) y las barras son de cristal. Todo es CSS: el móvil no hace cuentas en cada fotograma.
import { useLayoutEffect, useRef } from 'react';
import ToggleButtonGroup, { type ToggleButtonGroupProps } from '@mui/material/ToggleButtonGroup';
import { SEG_SX } from './theme';

const LEAD = '260ms cubic-bezier(.2, .9, .3, 1)';
const TRAIL = '500ms cubic-bezier(.3, 1.3, .5, 1)';
/** Transición de una ficha colocada con `left` y `right`. `dir`: 1 va a la derecha, -1 a la izquierda. */
export const slide = (dir: number) => (dir > 0 ? `left ${TRAIL}, right ${LEAD}` : `left ${LEAD}, right ${TRAIL}`);

/** Hacia dónde se ha movido el elegido desde la última vez. */
export function useDir(index: number): number {
  const ref = useRef({ index, dir: 1 });
  if (ref.current.index !== index) ref.current = { index, dir: index > ref.current.index ? 1 : -1 };
  return ref.current.dir;
}

/** `left` y `right` de la ficha en un carril de `count` huecos iguales con 4 px de margen. */
export const slot = (index: number, count: number) => ({
  left: `calc(4px + (100% - 8px) / ${count} * ${index})`, right: `calc(4px + (100% - 8px) / ${count} * ${count - 1 - index})`,
});

/** Barra flotante de cristal: deja ver el color de lo que pasa por detrás, con el borde iluminado. */
export const GLASS = {
  bgcolor: 'color-mix(in srgb, var(--mui-palette-background-paper) 72%, transparent)',
  backdropFilter: 'blur(22px) saturate(190%)', WebkitBackdropFilter: 'blur(22px) saturate(190%)',
  boxShadow: 'var(--glass-edge), 0 10px 36px rgba(0,0,0,.12)',
  '@media (prefers-reduced-transparency: reduce)': { bgcolor: 'background.paper', backdropFilter: 'none', WebkitBackdropFilter: 'none' },
} as const;

/** Selector con carril (SEG_SX) cuya ficha se desliza de una opción a otra, aunque midan distinto. */
export function Seg({ sx, ...props }: ToggleButtonGroupProps) {
  const ref = useRef<HTMLDivElement>(null);
  const place = (animate: boolean) => {
    const g = ref.current, on = g?.querySelector<HTMLElement>('.Mui-selected');
    if (!g) return;
    if (!on) { g.style.setProperty('--seg-o', '0'); return; }
    const l = on.offsetLeft, was = parseFloat(g.style.getPropertyValue('--seg-l'));
    if (!animate || Number.isNaN(was)) g.dataset.dir = '';
    else if (l !== was) g.dataset.dir = l > was ? 'r' : 'l';
    g.style.setProperty('--seg-l', `${l}px`);
    g.style.setProperty('--seg-r', `${g.clientWidth - l - on.offsetWidth}px`);
    g.style.setProperty('--seg-o', '1');
  };
  const first = useRef(true);
  // Medir obliga a recolocar la página. Al aparecer no hace falta: el ResizeObserver avisa en cuanto el navegador la ha colocado,
  // antes de pintarla. Después, solo al cambiar la elección.
  useLayoutEffect(() => {
    const g = ref.current;
    if (!g || typeof ResizeObserver === 'undefined') { place(false); return; }
    let w = -1;
    const ro = new ResizeObserver(() => { if (g.clientWidth !== w) { w = g.clientWidth; place(false); } });
    ro.observe(g);
    // Con la letra puesta cambian los anchos. Por evento: leer `document.fonts.ready` obliga a recalcular la página entera ahí mismo.
    const again = () => place(false);
    document.fonts?.addEventListener('loadingdone', again);
    window.addEventListener('letter-size', again);  // index.html: ha cambiado el tamaño de letra del iPhone
    return () => { ro.disconnect(); document.fonts?.removeEventListener('loadingdone', again); window.removeEventListener('letter-size', again); };
  }, []);
  useLayoutEffect(() => { if (first.current) first.current = false; else place(true); }, [props.value]);
  return <ToggleButtonGroup ref={ref} exclusive size="small" {...props} sx={{ ...SEG_SX, ...(sx as object) }} />;
}
