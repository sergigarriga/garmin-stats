// Piezas pesadas que no hacen falta para ver la primera pantalla: se descargan después y se ponen solas cuando llegan.
import { cloneElement, startTransition, useEffect, useRef, useState, type ReactElement } from 'react';
import Box from '@mui/material/Box';
import type { TooltipProps } from '@mui/material/Tooltip';
import { opening, painted } from './early';

/** Algo que llega más tarde. `load()` lo pide (una vez; si falla, se puede repetir) y `use()` lo da cuando está, o undefined. */
export function later<T>(get: () => Promise<T>) {
  let value: T | undefined, asked: Promise<void> | undefined;
  const subs = new Set<() => void>();
  const load = () => (asked ??= get().then((v) => { value = v; subs.forEach((f) => f()); }, () => { asked = undefined; }));
  // Como transición: al llegar, cada pieza se pone a trocitos, sin parar lo que se esté haciendo.
  const use = () => {
    const [here, setHere] = useState(value !== undefined);
    useEffect(() => {
      if (here) return;
      const on = () => startTransition(() => setHere(true));
      if (value !== undefined) { on(); return; }
      subs.add(on);
      return () => { subs.delete(on); };
    }, [here]);
    return here ? value : undefined;
  };
  return { load, use };
}

const tooltip = later(() => import('@mui/material/Tooltip').then((m) => m.default));
/** Los textos de los «?». */
export const glossary = later(() => import('./glossary').then((m) => m.GLOSSARY));
/** Las ayudas: la burbuja y sus textos. */
export const loadHelp = () => { tooltip.load(); glossary.load(); };

/** `Tooltip` de MUI. Hasta que llega se ve solo el botón, con su nombre para lectores de pantalla. */
export function Tip(props: TooltipProps) {
  const T = tooltip.use();
  const { title, children, open } = props;
  useEffect(() => { if (open) tooltip.load(); }, [open]);  // tocado antes de tiempo: se abre en cuanto llega
  if (T) return <T {...props} />;
  const child = children as ReactElement<{ 'aria-label'?: string }>;
  return typeof title === 'string' && !child.props['aria-label'] ? cloneElement(child, { 'aria-label': title }) : child;
}

const parts = later(() => import('./chartParts'));
type Parts = typeof import('./chartParts');

// Al abrir la app, las gráficas se dibujan de una en una: juntas dejarían el móvil parado un momento.
let turn: Promise<unknown> = Promise.resolve();
const inTurn = (draw: () => void) => { if (opening()) turn = turn.then(painted).then(parts.load).then(draw); else { parts.load(); draw(); } };

// Hasta que se empieza a bajar por la página solo se dibuja lo que está casi a la vista; con el primer movimiento, se van adelantando.
let moved = false;
const onMove = new Set<() => void>();
if (typeof window !== 'undefined') window.addEventListener('scroll', () => { moved = true; onMove.forEach((f) => f()); onMove.clear(); }, { once: true, passive: true });

/** Una gráfica: su hueco (del mismo alto) desde el principio, y el dibujo cuando está a punto de verse en pantalla. */
function chart<K extends keyof Parts>(name: K): Parts[K] {
  function Late(props: { height?: number }) {
    const P = parts.use();
    const ref = useRef<HTMLDivElement>(null);
    const [near, setNear] = useState(false);
    useEffect(() => {
      if (near || !ref.current) return;
      const el = ref.current;
      let io: IntersectionObserver;
      const watch = () => {
        io?.disconnect();
        io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); onMove.delete(watch); inTurn(() => startTransition(() => setNear(true))); } },
          { rootMargin: moved ? '800px' : '80px' });
        io.observe(el);
      };
      watch();
      if (!moved) onMove.add(watch);
      return () => { io.disconnect(); onMove.delete(watch); };
    }, [near]);
    const C = P?.[name] as ((p: object) => ReactElement) | undefined;
    return near && C ? <C {...props} /> : <Box ref={ref} sx={{ width: '100%', height: props.height }} />;
  }
  return Late as unknown as Parts[K];
}
export const loadCharts = parts.load;
export const BarChart = chart('BarChart');
export const LineChart = chart('LineChart');
export const ScatterChart = chart('ScatterChart');
export const SparkLineChart = chart('SparkLineChart');

/** Línea de referencia: va dentro de una gráfica, así que para entonces ya ha llegado todo. */
export const ChartsReferenceLine = ((props: object) => {
  const C = parts.use()?.ChartsReferenceLine as ((p: object) => ReactElement) | undefined;
  return C ? <C {...props} /> : null;
}) as unknown as Parts['ChartsReferenceLine'];
