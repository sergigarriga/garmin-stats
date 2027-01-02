// Tirar hacia abajo para actualizar.
import { haptic } from './haptics';
import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { R } from './theme';

// Tirar para actualizar: hay que tirar bastante y a propósito, para que no salte al moverse por la página.
export const PULL_DEAD = 28;   // primeros px del dedo que no cuentan (un toque o un scroll corto)
export const PULL_READY = 100; // recorrido de la bolita a partir del cual, al soltar, se actualiza
export const PULL_MAX = 132;

/** Deslizar hacia abajo desde arriba del todo para actualizar (móvil). Solo actualiza si se suelta con «Suelta para actualizar». */
export function PullToRefresh({ onRefresh, busy }: { onRefresh: () => void; busy: boolean }) {
  const [pull, setPull] = useState(0);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let dist = 0;
    // No se activa con un diálogo o el chat abiertos (MUI bloquea el scroll del body), a media página ni con la pantalla
    // ampliada con dos dedos (ahí arrastrar es mover lo que se ve).
    const blocked = () => window.scrollY > 0 || document.body.style.overflow === 'hidden' || (window.visualViewport?.scale ?? 1) > 1.01;
    const set = (v: number) => { dist = v; setPull(v); };
    const onStart = (e: TouchEvent) => {
      start = e.touches.length === 1 && !blocked() ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dy = e.touches[0].clientY - start.y;
      const dx = Math.abs(e.touches[0].clientX - start.x);
      // Un gesto en diagonal es un scroll o un deslizamiento lateral, no un «tirar»: se cancela del todo.
      if (blocked() || dy <= 0 || dx > dy * 0.6) { if (dist) set(0); if (dx > dy * 0.6 && dx > 24) start = null; return; }
      const next = Math.min(PULL_MAX, Math.max(0, dy - PULL_DEAD) * 0.42);
      if (next >= PULL_READY && dist < PULL_READY) haptic('tap');
      set(next);
    };
    const finish = (fire: boolean) => {
      if (fire && dist >= PULL_READY) cb.current();
      start = null;
      if (dist) set(0);
    };
    const onEnd = () => finish(true);
    const onCancel = () => finish(false);
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
    };
  }, []);

  if (!pull && !busy) return null;
  const y = busy && !pull ? 70 : pull;
  const ready = pull >= PULL_READY;
  return (
    <Box aria-hidden sx={{ position: 'fixed', left: '50%', zIndex: 1200, pointerEvents: 'none',
      top: 'calc(env(safe-area-inset-top) + 8px)', transform: `translate(-50%, ${y}px)`,
      transition: pull ? 'none' : 'transform 200ms ease',
      height: 40, minWidth: 40, px: ready || (busy && !pull) ? 1.75 : 0, borderRadius: R.control, display: 'flex', gap: 1, alignItems: 'center', justifyContent: 'center',
      whiteSpace: 'nowrap', fontSize: 14, fontWeight: 400,
      bgcolor: 'background.paper', boxShadow: '0 2px 10px rgba(0,0,0,.18)', color: ready || busy ? 'primary.main' : 'text.secondary' }}>
      {busy && !pull
        ? <CircularProgress size={20} thickness={5} />
        : <RefreshRounded sx={{ fontSize: 20, transform: `rotate(${pull * 3}deg)`, opacity: Math.min(1, 0.3 + pull / PULL_READY) }} />}
      {ready && <span>Suelta para actualizar</span>}
      {busy && !pull && <span>Actualizando con Garmin…</span>}
    </Box>
  );
}
