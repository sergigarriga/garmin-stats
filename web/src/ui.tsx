import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { glossary, loadHelp, Tip as Tooltip } from './later';
import type { HelpEntry, HelpKey } from './glossary';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { R, fs } from './theme';

export const CARD_SX = { p: { xs: 2, sm: 3 }, bgcolor: 'background.paper' } as const;

/** Tarjeta o fila que se pulsa entera: también con el teclado (Tab y luego Intro o espacio) y leída como botón. */
export const press = (fn: () => void, role: string | null = 'button') => ({
  role: role ?? undefined, tabIndex: 0, onClick: fn,
  onKeyDown: (e: KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } },
});

/** Cuadro tonal con icono, en el color de la categoría. */
export function IconBubble({ color, children, size = 40 }: { color: string; children: ReactNode; size?: number }) {
  return (
    <Box sx={{
      width: size, height: size, borderRadius: size > 36 ? R.box : R.control, display: 'grid', placeItems: 'center', flexShrink: 0,
      color, bgcolor: `color-mix(in srgb, ${color} 12%, transparent)`, '& svg': { fontSize: `${size * 0.55}px` },
    }}>
      {children}
    </Box>
  );
}

/** Título de página. `action`: el botón o selector (en el móvil, debajo); `corner`: iconos sueltos, siempre arriba a la derecha. */
export function PageHeader({ title, subtitle, action, corner }: { title: string; subtitle?: string; action?: ReactNode; corner?: ReactNode }) {
  const a = action ? 'a' : 't', c = corner ? 'c' : a;
  return (
    <Box sx={{ display: 'grid', columnGap: 2, rowGap: 1.5, alignItems: 'end', mb: { xs: 2, sm: 3 },
      gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 1fr) auto auto' },
      gridTemplateAreas: { xs: `"t ${corner ? 'c' : 't'}"${action ? ' "a a"' : ''}`, sm: `"t ${a} ${c}"` } }}>
      <Box sx={{ gridArea: 't', minWidth: 0 }}>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 28, sm: 32 } }}>{title}</Typography>
        {subtitle && <Typography color="textSecondary" sx={{ mt: 0.5, textWrap: 'pretty' }}>{subtitle}</Typography>}
      </Box>
      {action && <Box sx={{ gridArea: 'a', minWidth: 0 }}>{action}</Box>}
      {corner && <Stack direction="row" sx={{ gridArea: 'c', alignSelf: { xs: 'start', sm: 'end' }, mt: { xs: '-3px', sm: 0 }, mr: -1 }}>{corner}</Stack>}
    </Box>
  );
}

/** Título de sección. `aside`: lo que va a su derecha (quién lo ha escrito…); si no cabe, baja debajo. */
export function SectionTitle({ children, help, aside }: { children: ReactNode; help?: HelpKey; aside?: ReactNode }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mt: 4, mb: 1.5 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="h6" component="h2">{children}</Typography>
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
          <Typography sx={{ fontWeight: 600, fontSize: 14, mb: 1 }}>{e?.title}</Typography>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{e?.body}</Typography>
          {e?.good && (
            <Typography sx={{ fontSize: 13, mt: 1.5, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
              <Box component="span" sx={{ fontWeight: 600, color: 'primary.main' }}>Referencia · </Box>{e.good}
            </Typography>
          )}
        </Box>
      }
    >
      <Box component="button" type="button" ref={btn} aria-label={e ? `Qué es: ${e.title}` : 'Qué es esto'}
        data-t={`ayuda-${k}`} onPointerDown={(ev: React.PointerEvent) => { finger.current = ev.pointerType !== 'mouse'; }}
        onClick={(ev: React.MouseEvent) => { ev.stopPropagation(); if (open && Date.now() - openedAt.current > 500) setOpen(false); else show(); }}
        sx={{
          width: fs(18), height: fs(18), p: 0, borderRadius: '50%', border: '1.5px solid', borderColor: 'text.disabled',
          bgcolor: 'transparent', color: 'text.secondary', fontSize: 12, fontWeight: 600, lineHeight: 1, cursor: 'pointer',
          display: 'inline-grid', placeItems: 'center', flexShrink: 0, fontFamily: 'inherit', verticalAlign: 'middle',
          transition: 'all .15s', '&:hover, &:focus-visible': { borderColor: 'primary.main', color: 'primary.main' },
          position: 'relative', '&::after': { content: '""', position: 'absolute', inset: '-13px' },  // zona de toque de 44 px
        }}>?</Box>
    </Tooltip>
  );
}
