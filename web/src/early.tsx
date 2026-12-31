// Avisos («abre el chat», «abre tu plan») que llegan antes de que su pieza haya terminado de bajar: se guardan y se repiten.
import { lazy, startTransition, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import Box from '@mui/material/Box';

const held = new Map<string, CustomEvent>();
const keep = (e: Event) => { held.set(e.type, e as CustomEvent); };
export const hold = (...names: string[]) => names.forEach((n) => window.addEventListener(n, keep));

/** Va justo detrás de la pieza que escucha `name`: desde aquí ya se encarga ella. */
export function Replay({ name }: { name: string }) {
  useEffect(() => {
    window.removeEventListener(name, keep);
    const e = held.get(name);
    held.delete(name);
    if (e) window.dispatchEvent(new CustomEvent(name, { detail: e.detail }));
  }, [name]);
  return null;
}

/** Se cumple cuando ya se ha pintado algo: para pedir entonces lo que queda por debajo de la pantalla. */
export const painted = () => new Promise<void>((ok) => {
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 50)));
  setTimeout(ok, 1500);  // en segundo plano no hay fotogramas
});

let line: Promise<void> = Promise.resolve();
/** Como `painted`, pero de uno en uno: si varios trozos se pintaran a la vez, el móvil se quedaría parado un momento. */
const turn = () => (line = line.then(painted));

const waits = new Set<Promise<unknown>>();
/** Algo sin lo que la primera pantalla está vacía (la respuesta de la API en Comida o en la compra): lo demás le deja pasar. */
export const waitFor = (p: Promise<unknown>) => { const w = p.catch(() => {}).finally(() => waits.delete(w)); waits.add(w); };

/** Pasa a ser cierto con la primera pantalla ya pintada: es la señal para traer lo que no hacía falta para verla. */
export function useSettled(started: boolean) {
  const [settled, set] = useState(false);
  useEffect(() => {
    if (!started || settled) return;
    let alive = true;
    const show = () => { if (alive) startTransition(() => set(true)); };
    const done = () => {
      if (!waits.size) { show(); return; }
      Promise.race([Promise.all(waits), new Promise((ok) => setTimeout(ok, 3000))]).then(painted).then(show);
    };
    // Dos fotogramas (ya se ve) y el primer rato libre. Con la app en segundo plano no hay fotogramas: vale el temporizador.
    const late = window.setTimeout(done, 1500);
    let idle = 0;
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      idle = 'requestIdleCallback' in window ? requestIdleCallback(done, { timeout: 800 }) : (window as Window).setTimeout(done, 100);
    }));
    return () => { alive = false; window.clearTimeout(late); cancelAnimationFrame(frame); if ('cancelIdleCallback' in window) cancelIdleCallback(idle); else (window as Window).clearTimeout(idle); };
  }, [started, settled]);
  return settled;
}

/** Valor que ya está, con forma de promesa. */
const now = <T,>(v: T) => ({ then: (ok: (v: T) => unknown) => now(ok(v)), catch: () => now(v) }) as unknown as Promise<T>;
/** Como `import()`, pero lo que ya ha bajado se da al momento: React lo pinta a la primera, sin dejar antes un hueco. */
export function once<T>(get: () => Promise<T>) {
  let got: Promise<T> | undefined;
  return () => got ?? get().then((m) => { got = now(m); return m; });
}

/** Aún se está viendo la página con la que se ha abierto la app. */
export const opening = () => document.documentElement.dataset.settled !== '1';

/** Las piezas que `after` deja para luego, para ir bajándolas en ratos libres (`warmUp`, en App.tsx). */
export const pieces: (() => Promise<unknown>)[] = [];

/** Una pieza en su propio archivo que no hace falta para ver la primera pantalla (una ventana, la parte de abajo de una página):
 *  se pide cuando la pantalla ya se ve y mientras deja su hueco (`height`). Con `ready={false}` espera además a los datos. */
export function after<P extends object>(get: () => Promise<ComponentType<P>>, height = 0) {
  const load = once(get);
  pieces.push(load);
  const Late = lazy(() => (opening() ? (height ? turn() : painted()).then(load) : load()).then((c) => ({ default: c })));
  return function After({ ready = true, ...props }: P & { ready?: boolean }) {
    const gap = height ? <Box sx={{ minHeight: height }} /> : null;
    return ready ? <Suspense fallback={gap}><Late {...(props as unknown as P)} /></Suspense> : gap;
  };
}

/** Lo que queda por debajo de la primera pantalla: al abrir la app deja su hueco (`height`) y se pinta en cuanto lo de
 *  arriba ya se ve y `ready` (por ejemplo, cuando ha llegado todo el historial). Al cambiar de página dentro de la app sale directamente. */
export function Below({ ready = true, height = 900, children }: { ready?: boolean; height?: number; children: ReactNode }) {
  const [here, setHere] = useState(() => !opening());
  useEffect(() => {
    if (here) return;
    let alive = true;
    turn().then(() => { if (alive) startTransition(() => setHere(true)); });
    return () => { alive = false; };
  }, [here]);
  return here && ready ? children : <Box sx={{ minHeight: height }} />;
}

/** Una lista larga, a tandas: al abrir la app salen los primeros `size` y los demás se van añadiendo sin parar el móvil. Al cambiar de
 *  página dentro de la app sale entera. */
export function Steps({ size, children }: { size: number; children: ReactNode[] }) {
  const [n, setN] = useState(() => (opening() ? size : Infinity));
  const more = n < children.length;
  useEffect(() => {
    if (!more) return;
    let alive = true;
    turn().then(() => { if (alive) startTransition(() => setN(n + size)); });
    return () => { alive = false; };
  }, [more, n, size]);
  return <>{more ? children.slice(0, n) : children}</>;
}
