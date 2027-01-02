import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { glossary, loadHelp, Tip as Tooltip } from './later';
import type { HelpEntry, HelpKey } from './glossary';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { R, fs } from './theme';

/** Ritmo de la app: 24 al borde, 24 entre tarjetas y 24 por dentro; 12 entre casillas pequeñas; 48 entre secciones. */
export const CARD_SX = { p: { xs: 'var(--edge)', sm: 3 } } as const;

/** Tarjeta o fila que se pulsa entera: también con el teclado (Tab y luego Intro o espacio) y leída como botón. */
export const press = (fn: () => void, role: string | null = 'button') => ({
  role: role ?? undefined, tabIndex: 0, onClick: fn,
  onKeyDown: (e: KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } },
});

/** Icono suelto de línea fina, en el color de la categoría. `size`: el hueco que ocupa (el dibujo mide dos tercios). */
export function IconBubble({ color, children, size = 40 }: { color: string; children: ReactNode; size?: number }) {
  return (
    <Box sx={{
      width: size * 0.68, height: size * 0.68, display: 'grid', placeItems: 'center', flexShrink: 0,
      color, '& svg': { fontSize: `${Math.max(20, size * 0.64)}px` },
    }}>
      {children}
    </Box>
  );
}

/** Cabecera de página: `label` dice dónde estás (rótulo pequeño) y `title` la conclusión, en una frase corta con punto final.
 *  `action`: el botón o selector (en el móvil, debajo); `corner`: iconos sueltos, siempre arriba a la derecha. */
export function PageHeader({ label, title, subtitle, action, corner }: { label?: string; title: string; subtitle?: ReactNode; action?: ReactNode; corner?: ReactNode }) {
  const a = action ? 'a' : 't', c = corner ? 'c' : a;
  return (
    <Box sx={{ display: 'grid', columnGap: 2, rowGap: 2.5, alignItems: 'end', mb: { xs: 3, sm: 4 },
      gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 1fr) auto auto' },
      gridTemplateAreas: { xs: `"t ${corner ? 'c' : 't'}"${action ? ' "a a"' : ''}`, sm: `"t ${a} ${c}"` } }}>
      <Box sx={{ gridArea: 't', minWidth: 0 }}>
        {label && <Typography variant="overline" color="textSecondary" component="p" sx={{ display: 'block', mb: 1 }}>{label}</Typography>}
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 32, sm: 40 }, maxWidth: '18em', textWrap: 'balance' }}>{title}</Typography>
        {subtitle && <Typography color="textSecondary" component="div" sx={{ mt: 1, maxWidth: 620, textWrap: 'pretty' }}>{subtitle}</Typography>}
      </Box>
      {action && <Box sx={{ gridArea: 'a', minWidth: 0 }}>{action}</Box>}
      {corner && <Stack direction="row" spacing={1} sx={{ gridArea: 'c', alignSelf: { xs: 'start', sm: 'end' }, mt: { xs: '-12px', sm: 0 },
        '& .MuiIconButton-root': { width: 44, height: 44, border: '1px solid var(--hair)', bgcolor: 'var(--seg-chip)' } }}>{corner}</Stack>}
    </Box>
  );
}

/** Rótulo de sección. `aside`: lo que va a su derecha (quién lo ha escrito…); si no cabe, baja debajo. */
export function SectionTitle({ children, help, aside }: { children: ReactNode; help?: HelpKey; aside?: ReactNode }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mt: 6, mb: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="overline" component="h2" color="textSecondary">{children}</Typography>
        {help && <InfoTip k={help} />}
      </Stack>
      {aside}
    </Stack>
  );
}

/** Botón redondo "?" con una explicación sencilla. Hover en ordenador, toque en móvil. */
export function InfoTip({ k }: { k: HelpKey }) {
  const e: HelpEntry | undefined = glossary.use()?.[k];
  const [open, setOpen] = useState(false);
  const openedAt = useRef(0);
  const finger = useRef(false); // abierta con el dedo: solo la cierra tocar fuera o el propio «?», no un «mouseleave» simulado
  const btn = useRef<HTMLButtonElement>(null);
  const show = () => { if (!open) openedAt.current = Date.now(); setOpen(true); loadHelp(); };
  useEffect(() => {
    if (!open) return;
    const away = (ev: PointerEvent) => { if (!btn.current?.contains(ev.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  return (
    // El toque lo lleva onClick (disableTouchListener): si no, el navegador abre la ayuda y el mismo toque la cierra.
    <Tooltip
      open={open && !!e} onOpen={show} onClose={(ev) => { if (!(finger.current && ev.type === 'mouseleave')) setOpen(false); }}
      enterDelay={120} leaveDelay={80} disableTouchListener placement="bottom-start"
      slotProps={{
        tooltip: {
          sx: (t) => ({
            bgcolor: 'background.paper', color: 'text.primary', p: 2, maxWidth: 320, borderRadius: R.box,
            boxShadow: '0 1px 2px rgba(60,64,67,.25), 0 4px 12px 3px rgba(60,64,67,.15)',
            border: '1px solid', borderColor: 'divider', fontSize: 14, lineHeight: 1.5,
            ...t.applyStyles('dark', { bgcolor: '#2B2C2E', color: '#E3E3E3', boxShadow: '0 4px 16px rgba(0,0,0,.5)' }),
          }),
        },
      }}
      title={
        <Box>
          <Typography sx={{ fontSize: 16, mb: 0.5 }}>{e?.title}</Typography>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{e?.body}</Typography>
          {e?.good && (
            <Typography sx={{ fontSize: 13, mt: 1.5, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
              <Box component="span" sx={{ color: 'primary.main' }}>Referencia · </Box>{e.good}
            </Typography>
          )}
        </Box>
      }
    >
      <Box component="button" type="button" ref={btn} aria-label={e ? `Qué es: ${e.title}` : 'Qué es esto'}
        data-t={`ayuda-${k}`} onPointerDown={(ev: React.PointerEvent) => { finger.current = ev.pointerType !== 'mouse'; }}
        onClick={(ev: React.MouseEvent) => { ev.stopPropagation(); if (open && Date.now() - openedAt.current > 500) setOpen(false); else show(); }}
        sx={{
          width: fs(18), height: fs(18), p: 0, my: '-3px', borderRadius: '50%', border: '1px solid', borderColor: 'text.disabled', letterSpacing: 0,
          bgcolor: 'transparent', color: 'text.secondary', fontSize: 12, fontWeight: 400, lineHeight: 1, cursor: 'pointer',
          display: 'inline-grid', placeItems: 'center', flexShrink: 0, fontFamily: 'inherit', verticalAlign: 'middle',
          transition: 'all .15s', '&:hover, &:focus-visible': { borderColor: 'primary.main', color: 'primary.main' },
          position: 'relative', '&::after': { content: '""', position: 'absolute', inset: '-13px' },  // zona de toque de 44 px
        }}>?</Box>
    </Tooltip>
  );
}
