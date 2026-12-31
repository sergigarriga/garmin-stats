import { request } from './api';
import { haptic } from './haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { isoLocal, type GarminData } from './data';
import { R } from './theme';

type Status = { status?: 'running' | 'done' | 'error'; at?: number; finished?: number; token?: string; recent?: boolean; already?: boolean; error?: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(method: 'GET' | 'POST', activity?: number): Promise<Status> {
  const r = await request('./api/sync', { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(activity ? { activity } : {}) : undefined });
  if (r.status === 401) { window.location.href = './auth/login'; throw new Error('login'); }
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Qué ha llegado de nuevo, en una frase. */
function summary(before: GarminData, after: GarminData): string {
  const known = new Set(before.activities.map((a) => a.id));
  const fresh = after.activities.filter((a) => !known.has(a.id));
  const today = isoLocal(new Date());
  const hadSleep = before.days.some((d) => d.d === today && d.sleepH != null);
  const hasSleep = after.days.find((d) => d.d === today && d.sleepH != null);
  const parts: string[] = [];
  if (fresh.length === 1) {
    const a = fresh[0];
    parts.push(`1 actividad nueva (${a.name ?? a.type}${a.km ? ` · ${a.km.toFixed(1).replace('.', ',')} km` : ''})`);
  } else if (fresh.length > 1) parts.push(`${fresh.length} actividades nuevas`);
  if (!hadSleep && hasSleep) parts.push('tu sueño de anoche');
  if (parts.length) return `Actualizado con Garmin: ${parts.join(' y ')}.`;
  return 'Al día con Garmin: no hay nada nuevo. Si acabas de entrenar, sincroniza antes el reloj con la app Garmin Connect.';
}

/** Botón "actualizar": pide a AWS que se conecte a Garmin ahora y espera a los datos nuevos (~30 s). */
export function useManualSync(data: GarminData | undefined, check: () => Promise<GarminData | undefined>, onDone: (msg: string, activity?: number) => void) {
  const [syncing, setSyncing] = useState(false);
  const busy = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  /** Sin argumento: actualiza todo. Con el id de un entreno: además lo vuelve a bajar entero de Garmin (cambios hechos después). */
  const run = useCallback(async (activity?: number) => {
    if (busy.current || !latest.current) return;
    busy.current = true;
    setSyncing(true);
    const before = latest.current;
    // Espera a que acabe la que está en marcha (hasta 3 min).
    const wait = async (from: Status): Promise<Status> => {
      let end = from;
      if (from.status === 'running') {
        const deadline = Date.now() + 3 * 60_000;
        for (;;) {
          await sleep(3000);
          end = await call('GET');
          if (end.status !== 'running' || Date.now() > deadline) break;
        }
      }
      return end;
    };
    try {
      let st = await call('POST', activity);
      let end = await wait(st);
      // Había otra sincronización en marcha que no incluía este entreno: cuando acaba, se pide la suya.
      if (activity && st.already && end.status === 'done') end = await wait(st = await call('POST', activity));
      if (end.status === 'error') { onDone('Garmin no ha respondido. Vuelve a probar en unos minutos.'); return; }
      if (end.status === 'running') { onDone('Garmin va lento: los datos llegarán en un momento.'); return; }
      const after = (await check()) ?? latest.current;
      // Con un entreno: se dice si Garmin tenía algo distinto (series, pesos, nombre…) o no.
      const mine = (d: GarminData) => JSON.stringify(d.activities.find((x) => x.id === activity));
      onDone(activity
        ? (mine(before) === mine(after) ? 'Garmin no tiene cambios nuevos en este entreno.' : 'Entreno actualizado con Garmin.')
        : summary(before, after), activity);
    } catch (e) {
      if ((e as Error).message !== 'login') onDone('No se ha podido conectar. Comprueba tu conexión.');
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, [check, onDone]);

  return { syncing, sync: run };
}

// Tirar para actualizar: hay que tirar bastante y a propósito, para que no salte al moverse por la página.
const PULL_DEAD = 28;   // primeros px del dedo que no cuentan (un toque o un scroll corto)
const PULL_READY = 100; // recorrido de la bolita a partir del cual, al soltar, se actualiza
const PULL_MAX = 132;

/** Deslizar hacia abajo desde arriba del todo para actualizar (móvil). Solo actualiza si se suelta con «Suelta para actualizar». */
export function PullToRefresh({ onRefresh, busy }: { onRefresh: () => void; busy: boolean }) {
  const [pull, setPull] = useState(0);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let dist = 0;
    // No se activa con un diálogo o el chat abiertos (MUI bloquea el scroll del body) ni a media página.
    const blocked = () => window.scrollY > 0 || document.body.style.overflow === 'hidden';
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
      whiteSpace: 'nowrap', fontSize: 14, fontWeight: 500,
      bgcolor: 'background.paper', boxShadow: '0 2px 10px rgba(0,0,0,.18)', color: ready || busy ? 'primary.main' : 'text.secondary' }}>
      {busy && !pull
        ? <CircularProgress size={20} thickness={5} />
        : <RefreshRounded sx={{ fontSize: 20, transform: `rotate(${pull * 3}deg)`, opacity: Math.min(1, 0.3 + pull / PULL_READY) }} />}
      {ready && <span>Suelta para actualizar</span>}
      {busy && !pull && <span>Actualizando con Garmin…</span>}
    </Box>
  );
}
