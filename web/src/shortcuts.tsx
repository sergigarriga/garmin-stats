// Atajos de la portada: de Hoy a apuntar algo con un toque (comida, ánimo, molestia, compra). El entreno del día tiene su botón.
// Cada atajo lleva el color de la sección a la que va. Solo hay atajos a cosas que existen de verdad.
//
// Cómo abre cada cosa (mismo mecanismo que ya usaba la tarjeta de comida de Hoy):
//   - comida:   deja la marca `food-add` y va a Comida, que abre "Añadir comida" al montarse (Food.tsx)
//   - entreno:  (botón de Hoy) deja la marca `plan-today` y va al Plan, que abre la sesión de hoy (PlanPage.tsx)
//   - molestia: evento `injury-add`, que escucha la tarjeta "¿Cómo te encuentras hoy?" (Wellness.tsx)
import type { ReactElement } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import RestaurantRounded from '@mui/icons-material/RestaurantRounded';
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded';
import SentimentSatisfiedRounded from '@mui/icons-material/SentimentSatisfiedRounded';
import HealingRounded from '@mui/icons-material/HealingRounded';
import { haptic } from './haptics';
import { sectionInk } from './brand/colors';
import { R } from './theme';

const mark = (key: string) => { try { sessionStorage.setItem(key, '1'); } catch { /* sin almacenamiento: se abre la página sin el diálogo */ } };

/** Deja dicho al Plan que abra la sesión de hoy. */
export const markPlanToday = () => mark('plan-today');

/** Baja hasta un elemento de la página dejando sitio para la cabecera fija. */
function scrollToEl(selector: string) {
  const el = document.querySelector(selector);
  if (!el) return;
  const header = document.querySelector('header')?.getBoundingClientRect().height ?? 64;
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: Math.max(0, window.scrollY + el.getBoundingClientRect().top - header - 16), behavior: smooth ? 'smooth' : 'instant' });
}

interface Shortcut { key: string; label: string; hint: string; section: string; icon: ReactElement; run: () => void }

export function Shortcuts({ go }: { go: (k: string) => void }) {
  const items: Shortcut[] = [
    { key: 'comida', label: 'Comida', hint: 'Apuntar una comida', section: 'salud', icon: <RestaurantRounded />,
      run: () => { mark('food-add'); go('comida'); } },
    { key: 'animo', label: 'Ánimo', hint: 'Apuntar cómo te encuentras hoy', section: 'hoy', icon: <SentimentSatisfiedRounded />,
      run: () => scrollToEl('[data-new="checkin"]') },
    { key: 'molestia', label: 'Molestia', hint: 'Apuntar una molestia o lesión', section: 'hoy', icon: <HealingRounded />,
      run: () => window.dispatchEvent(new Event('injury-add')) },
    { key: 'compra', label: 'Compra', hint: 'Ir al menú y la lista de la compra', section: 'salud', icon: <ShoppingCartRounded />,
      run: () => go('compra') },
  ];
  return (
    <Box component="nav" aria-label="Atajos para apuntar" data-new="shortcuts"
      sx={{ mb: 3, mx: { xs: -1, sm: -1.5 }, width: { sm: 'fit-content' }, maxWidth: { sm: '100%' },
        display: 'grid', gridTemplateColumns: { xs: `repeat(auto-fill, minmax(max(${Math.floor(1e5 / items.length) / 1e3}%, min(33.333%, (1rem - 16px) * 50)), 1fr))`, sm: `repeat(${items.length}, 92px)` } }}>
      {items.map((s) => (
        <ButtonBase key={s.key} data-shortcut={s.key} data-t={`atajo-${s.key}`} aria-label={`${s.label}: ${s.hint}`} title={s.hint} onClick={() => { haptic('tap'); s.run(); }}
          sx={{ minWidth: 0, minHeight: 68, py: 1, borderRadius: R.card, display: 'flex', flexDirection: 'column', gap: 0.75,
            alignItems: 'center', justifyContent: 'center', font: 'inherit', color: 'text.primary',
            transition: 'transform .25s cubic-bezier(.34,1.4,.64,1), background-color .15s',
            '&:active': { transform: 'scale(0.92)' },
            '@media (hover: hover)': { '&:hover': { bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 5%, transparent)' } },
            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: sectionInk(s.section), outlineOffset: -2 } }}>
          <Box aria-hidden sx={{ width: 56, height: 56, borderRadius: '16px', border: '1px solid var(--hair)', backgroundImage: 'var(--card)', display: 'grid', placeItems: 'center',
            color: sectionInk(s.section), '& svg': { fontSize: '23px' } }}>{s.icon}</Box>
          <Box component="span" sx={{ fontSize: 'clamp(12px, calc(13px + (1rem - 16px)), 7vw)', fontWeight: 400, lineHeight: 1.35, color: 'text.secondary',
            maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.label}</Box>
        </ButtonBase>
      ))}
    </Box>
  );
}
