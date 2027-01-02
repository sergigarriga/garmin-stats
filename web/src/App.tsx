import { lazy, startTransition, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useManualSync } from './sync';
import { startTracking, track } from './track';
import { OwnerCtx } from './owner';
import { readBillingReturn, useGoogleReturn, useMe } from './api';
import { after, hold, once, pieces, Replay, useSettled } from './early';
import type { DialogKey } from './extras';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Toolbar from '@mui/material/Toolbar';
import { loadCharts, loadHelp, Tip as Tooltip } from './later';
import type { MenuProps } from './menu';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { PAGE_FILES } from './pageFiles';
import HomeRounded from '@mui/icons-material/HomeRounded';
import BedtimeRounded from '@mui/icons-material/BedtimeRounded';
import FavoriteRounded from '@mui/icons-material/FavoriteRounded';
import { Wordmark } from './brand/Wordmark';
import { haptic } from './haptics';
import DirectionsWalkRounded from '@mui/icons-material/DirectionsWalkRounded';
import DirectionsRunRounded from '@mui/icons-material/DirectionsRunRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import EventNoteRounded from '@mui/icons-material/EventNoteRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import Button from '@mui/material/Button';
import ErrorBoundary from './ErrorBoundary';
import { pushOff, syncPushStatus } from './pwa';
import { emptyGarminData, useGarminData, useNow, type GarminData } from './data';
import { relative, time } from './format';
import Today from './pages/Today';
import SpeedRounded from '@mui/icons-material/SpeedRounded';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import { GLASS, slide, slot, useDir } from './liquid';
import NewReleasesOutlined from '@mui/icons-material/NewReleasesOutlined';
import LockRounded from '@mui/icons-material/LockRounded';
import { BRAND, BRAND_INK, sectionInk } from './brand/colors';
import { R, SEG_CHIP, TRACK, fsMax, fs } from './theme';

// Cada pantalla es un archivo aparte: al abrir la app solo baja «Hoy». El resto se descarga solo, por detrás, en cuanto
// la primera pantalla está puesta (`warmUp`), así que al cambiar de pestaña ya está ahí y también sin conexión.
const LOAD = {
  TodayMore: once(() => import('./pages/TodayMore')),
  Sleep: once(() => import('./pages/Sleep')),
  Heart: once(() => import('./pages/Heart')),
  Activity: once(() => import('./pages/Activity')),
  Food: once(() => import('./pages/Food')),
  Shopping: once(() => import('./pages/Shopping')),
  Training: once(() => import('./pages/Training')),
  PlanPage: once(() => import('./pages/PlanPage')),
  Paces: once(() => import('./pages/Paces')),
  Gym: once(() => import('./pages/Gym')),
  Insights: once(() => import('./pages/Insights')),
  ActivityDetail: once(() => import('./pages/ActivityDetail')),
  Chat: once(() => import('./Chat')),
};
/** Baja la página con la que se abre la app, para pintarla a la primera (main.tsx la espera). */
export const openPage = () => {
  const k = window.location.hash.slice(1), file = PAGE_FILES[(k.startsWith('act-') ? 'act' : k) as keyof typeof PAGE_FILES];
  return file ? LOAD[file]().then(() => {}, () => { /* sin red: lo dirá la propia página */ }) : undefined;
};
const TodayDetail = lazy(() => LOAD.TodayMore().then((m) => ({ default: m.TodayDetail }))), TodayWeek = lazy(() => LOAD.TodayMore().then((m) => ({ default: m.TodayWeek })));
const Sleep = lazy(LOAD.Sleep), Heart = lazy(LOAD.Heart), Activity = lazy(LOAD.Activity), Food = lazy(LOAD.Food);
const Shopping = lazy(LOAD.Shopping), Training = lazy(LOAD.Training), PlanPage = lazy(LOAD.PlanPage), Paces = lazy(LOAD.Paces);
const Gym = lazy(LOAD.Gym), Insights = lazy(LOAD.Insights), ActivityDetail = lazy(LOAD.ActivityDetail), Chat = lazy(LOAD.Chat);
const Onboarding = lazy(() => import('./pages/Onboarding'));
/** Descarga las demás pantallas de una en una, en ratos libres, para no estorbar a la que se está viendo. */
async function warmUp() {
  if ((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData) return;  // ahorro de datos: solo lo que se abra
  const idle = () => new Promise<void>((ok) => { if ('requestIdleCallback' in window) requestIdleCallback(() => ok(), { timeout: 4000 }); else setTimeout(ok, 300); });
  const get = async (load: () => Promise<unknown>) => {
    await idle();
    await load().catch(() => { /* sin red: se pedirá al entrar */ });
  };
  for (const load of [...Object.values(LOAD), loadCharts]) await get(load);
  for (const load of pieces) await get(load);  // las partes de abajo y las ventanas de las páginas que acaban de bajar
}

// El chat, el menú, los avisos y las ventanas también llegan un instante después de la primera pantalla.
hold('open-chat', 'open-plan', 'open-brief', 'open-whatsnew');
const Alert = lazy(() => import('@mui/material/Alert'));
const DeskTabs = lazy(() => import('./deskTabs'));
const AccountMenu = lazy(() => import('./menu'));
const MorningPushCard = lazy(() => import('./morningPush').then((m) => ({ default: m.MorningPushCard })));
const Extras = lazy(() => import('./extras'));
const PullToRefresh = after(() => import('./pull').then((m) => m.PullToRefresh));
const GoogleHealthAlert = lazy(() => import('./googleHealth').then((m) => ({ default: m.GoogleHealthAlert })));

type Page = { key: string; label: string; icon: ReactElement; render: (d: GarminData, go: (k: string) => void) => ReactElement };

const PAGES: Page[] = [
  { key: 'hoy', label: 'Hoy', icon: <HomeRounded />, render: (d, go) => <Today data={d} go={go} /> },
  { key: 'dia', label: 'Tu día', icon: <HomeRounded />, render: (d, go) => <TodayDetail data={d} go={go} /> },
  { key: 'semana', label: 'Semana', icon: <HomeRounded />, render: (d, go) => <TodayWeek data={d} go={go} /> },
  { key: 'sueno', label: 'Sueño', icon: <BedtimeRounded />, render: (d) => <Sleep data={d} /> },
  { key: 'corazon', label: 'Corazón', icon: <FavoriteRounded />, render: (d) => <Heart data={d} /> },
  { key: 'actividad', label: 'Actividad', icon: <DirectionsWalkRounded />, render: (d, go) => <Activity data={d} go={go} /> },
  { key: 'comida', label: 'Comida', icon: <FavoriteRounded />, render: (d, go) => <Food data={d} go={go} /> },
  { key: 'compra', label: 'Menú y compra', icon: <FavoriteRounded />, render: (_d, go) => <Shopping go={go} /> },
  { key: 'entreno', label: 'Entreno', icon: <DirectionsRunRounded />, render: (d, go) => <Training data={d} go={go} /> },
  { key: 'plan', label: 'Plan', icon: <EventNoteRounded />, render: (d, go) => <PlanPage data={d} go={go} /> },
  { key: 'ritmos', label: 'Ritmos', icon: <SpeedRounded />, render: (d, go) => <Paces data={d} go={go} /> },
  { key: 'gimnasio', label: 'Gimnasio', icon: <FitnessCenterRounded />, render: (d, go) => <Gym data={d} go={go} /> },
  { key: 'analisis', label: 'Análisis', icon: <InsightsRounded />, render: (d) => <Insights data={d} /> },
];

function usePageFromHash() {
  const read = () => (window.location.hash.startsWith('#act-') ? window.location.hash.slice(1)
    : window.location.hash === '#progreso' ? 'entreno'  // la antigua pestaña Progreso: sus récords están en Entreno
      : PAGES.find((p) => `#${p.key}` === window.location.hash)?.key ?? 'hoy');
  const [page, setPage] = useState(read);
  useEffect(() => {
    const on = () => setPage(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // La barra y las pestañas cambian al momento (`page`); la pantalla nueva se prepara por detrás sin cortar la animación (`shown`).
  const shown = useDeferredValue(page);
  const toTop = useRef(false);
  const now = useRef(page);
  now.current = page;
  const go = useCallback((k: string) => {
    if (k === now.current) window.scrollTo({ top: 0, behavior: 'instant' });
    else toTop.current = true;
    window.location.hash = k;
  }, []);
  // Página nueva: arriba al instante, justo cuando aparece (con animación se ve "bajando"). Al volver atrás manda el navegador.
  useLayoutEffect(() => {
    if (toTop.current) window.scrollTo({ top: 0, behavior: 'instant' });
    toTop.current = false;
  }, [shown]);
  return [page, shown, go] as const;
}

/** Botón redondo de la cabecera: borde de un pelo sobre la superficie de las tarjetas. */
const ROUND = { width: 44, height: 44, p: 0, border: '1px solid var(--hair)', backgroundImage: 'var(--card)', color: 'text.primary', flexShrink: 0 } as const;

/** Botón de la cuenta. El menú en sí (menu.tsx) llega con lo demás; si se toca antes, se abre en cuanto baja. */
function AccountButton({ settled, ...props }: MenuProps & { settled: boolean }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { me } = props;
  return (
    <>
      <Tooltip title="Cuenta y ajustes">
        <IconButton onClick={(e) => { haptic('tap'); setAnchor(e.currentTarget); }} aria-label="Cuenta y ajustes"
          aria-haspopup="menu" aria-expanded={!!anchor}
          sx={{ ...ROUND, fontSize: '16px', fontFamily: 'inherit', lineHeight: 1, ...(anchor ? { borderColor: BRAND_INK } : {}) }}>
          <span>{((me?.name || me?.email || 'R').trim()[0] || 'R').toUpperCase()}</span>
        </IconButton>
      </Tooltip>
      {(settled || anchor) && <ErrorBoundary silent><Suspense fallback={null}><AccountMenu {...props} anchor={anchor} close={() => setAnchor(null)} /></Suspense></ErrorBoundary>}
    </>
  );
}

export type Section = { key: string; label: string; icon: ReactElement; pages: string[]; owner?: boolean };
const SECTIONS: Section[] = [
  { key: 'hoy', label: 'Hoy', icon: <HomeRounded />, pages: ['hoy', 'dia', 'semana'] },
  { key: 'salud', label: 'Salud', icon: <FavoriteRounded />, pages: ['sueno', 'corazon', 'actividad', 'comida', 'compra'] },
  { key: 'entreno', label: 'Entreno', icon: <DirectionsRunRounded />, pages: ['plan', 'entreno', 'ritmos', 'gimnasio'] },
  // Solo la dueña: sus análisis a fondo. Las invitadas ven 3 secciones.
  { key: 'analisis', label: 'Análisis', icon: <InsightsRounded />, pages: ['analisis'], owner: true },
];
const SUB_LABEL: Record<string, string> = {
  hoy: 'Resumen', dia: 'Tu día', semana: 'Semana',
  sueno: 'Sueño', corazon: 'Corazón', actividad: 'Actividad', comida: 'Comida', plan: 'Plan', entreno: 'Actividades', ritmos: 'Ritmos', gimnasio: 'Gimnasio',
  analisis: 'Análisis',
};
const sectionOf = (page: string) => SECTIONS.find((s) => s.pages.includes(page)) ?? SECTIONS[0];
/** Subpáginas sin pestaña propia: se ven bajo la pestaña de su página "madre" (Menú y compra cuelga de Comida). */
const SUB_PARENT: Record<string, string> = { compra: 'comida' };
/** Páginas solo para la dueña: las invitadas no las ven (ni la pestaña ni por enlace). */
const OWNER_ONLY = new Set(['analisis']);
/** Páginas que necesitan todo el historial (index.html pide para ellas data.js desde el principio). */

/** Selector de subpágina tipo "segmented control" con pastilla deslizante suave. */
function SubTabs({ section, page, go, owner }: { section: Section; page: string; go: (k: string) => void; owner: boolean }) {
  const tabs = section.pages.filter((k) => !SUB_PARENT[k] && (owner || !OWNER_ONLY.has(k)));
  const activeIdx = Math.max(0, tabs.indexOf(SUB_PARENT[page] ?? page));
  const dir = useDir(activeIdx);
  if (tabs.length < 2) return null;
  const many = tabs.length > 3;  // 4 pestañas en el móvil: letra y márgenes algo menores
  return (
    <Box sx={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
      p: 0.5, borderRadius: R.seg, mb: { xs: 4, sm: 5 }, width: { xs: '100%', sm: 'fit-content' }, minWidth: { sm: tabs.length * 116 },
      bgcolor: TRACK, boxShadow: 'inset 0 0 0 1px var(--hair)' }}>
      <Box aria-hidden sx={{
        position: 'absolute', top: 4, bottom: 4, borderRadius: R.chip, bgcolor: SEG_CHIP,
        boxShadow: 'var(--chip-edge)',
        ...slot(activeIdx, tabs.length), transition: slide(dir),
      }} />
      {tabs.map((k) => {
        const on = k === (SUB_PARENT[page] ?? page);
        return (
          <Box key={k} component="button" onClick={() => { haptic('tap'); go(k); }}
            sx={{ position: 'relative', zIndex: 1, px: { xs: many ? 0.5 : 1, sm: 2 }, py: { xs: 1.25, sm: 1 }, border: 0,
              '&::after': { content: '""', position: 'absolute', inset: '-4px 0' }, borderRadius: R.chip, cursor: 'pointer',
              font: 'inherit', fontSize: { xs: many ? `min(${fs(13)}, max(12px, 3.65vw))` : fsMax(14, 4.8), sm: 14 }, fontWeight: 400, whiteSpace: 'nowrap', minWidth: 0,
              color: on ? sectionInk(section.key) : 'text.secondary', background: 'transparent',
              transition: 'color .2s ease, transform .18s ease', '&:active': { transform: 'scale(0.96)' } }}>
            {OWNER_ONLY.has(k) ? (
              <Box component="span" title="Solo la ves tú" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <LockRounded sx={{ fontSize: 14, color: BRAND_INK }} />{SUB_LABEL[k]}
              </Box>
            ) : SUB_LABEL[k]}
          </Box>
        );
      })}
    </Box>
  );
}

/** Barra inferior flotante tipo "cristal" (móvil): 4 secciones + botón del chat aparte. */
function GlassNav({ current, go, last, sections: SECTIONS }: { current: Section; go: (k: string) => void; last: Record<string, string>; sections: Section[] }) {
  // Barra de cristal: iconos grises y la sección activa en su color, dentro de una burbuja que se estira al moverse.
  // También se puede arrastrar el dedo por la barra: la burbuja lo sigue y al soltar abre la sección de debajo.
  const n = SECTIONS.length;
  const active = Math.max(0, SECTIONS.findIndex((x) => x.key === current.key));
  const dir = useDir(active);
  const bar = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const [drag, setDrag] = useState<number | null>(null);  // posición del dedo en la barra, de 0 a 1
  const under = drag == null ? active : Math.min(n - 1, Math.floor(drag * n));
  const at = (x: number) => { const b = bar.current!.getBoundingClientRect(); return Math.min(1, Math.max(0, (x - b.left - 4) / (b.width - 8))); };
  const move = (e: React.PointerEvent) => {
    const s = down.current;
    if (!s || (!s.moved && Math.abs(e.clientX - s.x) < 12)) return;
    if (!s.moved) { s.moved = true; bar.current?.setPointerCapture(e.pointerId); }
    const to = at(e.clientX);
    if (Math.min(n - 1, Math.floor(to * n)) !== under) haptic('tap');
    setDrag(to);
  };
  const release = (e: React.PointerEvent) => {
    const moved = down.current?.moved;
    down.current = null; setDrag(null);
    if (!moved) return;
    skipClick.current = true; window.setTimeout(() => { skipClick.current = false; }, 60);
    const sec = SECTIONS[Math.min(n - 1, Math.floor(at(e.clientX) * n))];
    if (sec.key !== current.key) { track('tap', 'barra-arrastrar'); go(last[sec.key] ?? sec.pages[0]); }
  };
  return (
    <Box component="nav" sx={{ position: 'fixed', zIndex: 20, left: 12, right: 12, bottom: 'max(10px, calc(env(safe-area-inset-bottom) - 12px))',
      display: 'flex', gap: 1, alignItems: 'center', maxWidth: 520, mx: 'auto', transform: 'translateZ(0)',
      // Con el teclado abierto se esconde: si no, se queda flotando encima del teclado o a media pantalla.
      'html[data-kb="1"] &': { display: 'none' } }}>
      <Box ref={bar} onPointerDown={(e: React.PointerEvent) => { down.current = { x: e.clientX, moved: false }; }} onPointerMove={move} onPointerUp={release}
        onPointerCancel={() => { down.current = null; setDrag(null); }}
        onClickCapture={(e: React.MouseEvent) => { if (skipClick.current) { e.stopPropagation(); e.preventDefault(); } }}
        sx={{ ...GLASS, flex: 1, height: 64, borderRadius: R.dialog, display: 'flex', p: 0.5, position: 'relative', touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }}>
        <Box aria-hidden data-bubble sx={{ position: 'absolute', top: 4, bottom: 4, borderRadius: R.card, bgcolor: 'var(--nav-on)',
          ...(drag == null ? slot(active, n) : slot(Math.min(n - 1, Math.max(0, drag * n - 0.5)), n)),
          transition: `${drag == null ? slide(dir) : 'left 90ms linear, right 90ms linear'}, background-color .4s ease, transform .35s cubic-bezier(.3, 1.5, .5, 1)`,
          transform: drag == null ? 'none' : 'scale(1.05, 1.1)', 'div:active > &': { transform: drag == null ? 'scale(1.03, 1.06)' : 'scale(1.05, 1.1)' },
          boxShadow: 'var(--chip-edge)' }} />
        {SECTIONS.map((sec, i) => {
          const on = i === under;
          return (
            <Box key={sec.key} component="button" onClick={() => { haptic('tap'); go(last[sec.key] ?? sec.pages[0]); }} aria-label={sec.label} aria-current={i === active ? 'page' : undefined}
              sx={{ flex: 1, border: 0, borderRadius: R.card, cursor: 'pointer', font: 'inherit', display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 0.25, color: on ? sectionInk(sec.key) : 'text.secondary',
                position: 'relative', zIndex: 1, background: 'transparent',
                transition: 'color .3s ease, transform .45s cubic-bezier(.34,1.4,.64,1)',
                transform: on ? 'scale(1.04)' : 'scale(1)',
                '&:active': { transform: 'scale(0.94)' },
                '& svg': { fontSize: '24px', transition: 'transform .5s cubic-bezier(.34,1.4,.64,1)' },
                '&:hover svg': { transform: 'translateY(-1px)' } }}>
              <Box sx={{ position: 'relative', display: 'flex' }}>
                {sec.icon}
                {sec.owner && <LockRounded aria-label="solo para ti" sx={{ position: 'absolute', right: -7, top: -4, fontSize: '12px !important', p: '1px',
                  borderRadius: '50%', bgcolor: BRAND, color: '#FFFFFF' }} />}
              </Box>
              <Box component="span" sx={{ fontSize: '12px', fontWeight: 400, lineHeight: 1 }}>{sec.label}</Box>
            </Box>
          );
        })}
      </Box>
      <Box component="button" data-chat-btn data-t="chat" aria-label="Pregúntale a la IA" onClick={() => { haptic('tap'); window.dispatchEvent(new Event('open-chat')); }}
        sx={{ width: 64, height: 64, borderRadius: R.dialog, border: 0, bgcolor: 'primary.main', boxShadow: '0 10px 28px rgba(0,0,0,.16)', cursor: 'pointer', display: 'grid', placeItems: 'center',
          transition: 'transform .3s cubic-bezier(.34,1.4,.64,1)', '&:active': { transform: 'scale(0.9)' },
          color: 'primary.contrastText', '& svg': { fontSize: '26px' } }}>
        <AutoAwesomeRounded />
      </Box>
    </Box>
  );
}

/** Cuánto sobresale el cristal por debajo de la cabecera (px): ahí se deshace hasta desaparecer. */
const HEADER_FADE = 32;

/** Cristal de la cabecera: el contenido pasa por detrás, cada vez más borroso y más tapado cuanto más arriba, sin
 *  borde, línea ni escalón. Las distancias se miden desde el borde de abajo, así valen con cualquier alto.
 *  - Velo: casi opaco arriba (se une a la barra de estado) y translúcido detrás del logo; cae en curva suave.
 *  - Desenfoque: capas de menos a más fuerza que se relevan; con una sola se veía el texto doble (nítido y borroso).
 *  - Con la página arriba del todo queda recogido tras la cabecera y sale al mismo ritmo que el scroll: nada se
 *    enciende de golpe. No se anima la opacidad: mientras es menor que 1 el navegador apaga `backdrop-filter`.
 *  El logo y los botones van en una capa superior y nunca se desenfocan. No recibe toques. */
const GLASS_VEIL = `linear-gradient(to top, ${([[0, 0], [4, 5], [8, 15], [13, 31], [18, 48], [23, 61], [29, 70], [38, 77], [54, 82]] as const)
  .map(([y, a]) => `rgba(0,0,0,${a / 100}) ${y}px`).join(', ')}, rgba(0,0,0,.96) 100%)`;
/** [desenfoque px, empieza a verse a, entero a] en px desde abajo. */
const GLASS_BLUR = [[1.5, 0, 7], [4, 3, 13], [9, 7, 20], [18, 13, 30]] as const;

function HeaderGlass() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0, last = 0;  // al abrir se empieza arriba: preguntar por el scroll obligaría a recolocar la página
    const read = () => {
      raf = 0;
      const out = Math.min(Math.max(window.scrollY, 0), HEADER_FADE);
      if (out !== last && ref.current) { last = out; ref.current.style.transform = `translateY(${out - HEADER_FADE}px)`; }
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(read); };
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('pageshow', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('pageshow', on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const layer = { position: 'absolute', inset: 0 } as const;
  return (
    <Box ref={ref} aria-hidden data-header-glass style={{ transform: `translateY(${-HEADER_FADE}px)` }} sx={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: -HEADER_FADE, pointerEvents: 'none' }}>
      {GLASS_BLUR.map(([blur, from, full]) => {
        const filter = `blur(${blur}px)`; // sin `saturate`: teñía de rosa el fondo beige
        const mask = `linear-gradient(to top, transparent ${from}px, #000 ${full}px)`;
        return <Box key={blur} sx={{ ...layer, backdropFilter: filter, WebkitBackdropFilter: filter, maskImage: mask, WebkitMaskImage: mask,
          '@media (prefers-reduced-transparency: reduce)': { display: 'none' } }} />;
      })}
      {/* El velo es el mismo fondo de la página (color y luz de arriba) recortado con la curva: con la página arriba del todo no se nota. */}
      <Box sx={{ ...layer, maskImage: GLASS_VEIL, WebkitMaskImage: GLASS_VEIL, overflow: 'hidden',
        '@media (prefers-reduced-transparency: reduce)': { maskImage: `linear-gradient(to top, transparent, #000 ${HEADER_FADE}px)`, WebkitMaskImage: `linear-gradient(to top, transparent, #000 ${HEADER_FADE}px)` } }}>
        <Box sx={{ position: 'absolute', left: 0, right: 0, top: HEADER_FADE, height: 560, bgcolor: 'background.default', backgroundImage: 'var(--glow)', backgroundRepeat: 'no-repeat' }} />
        <Box sx={{ position: 'absolute', left: 0, right: 0, top: 0, height: HEADER_FADE, bgcolor: 'background.default' }} />
      </Box>
      {/* Al rebotar arriba (iOS) o recogido, tapa también lo que queda por encima. */}
      <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: '100%', height: 200, bgcolor: 'background.default' }} />
    </Box>
  );
}

export default function App() {
  const { data, checking, fresh, clearFresh, check } = useGarminData(60_000);
  const [info, setInfo] = useState<string | null>(null);
  const now = useNow();
  const [page, shown, go] = usePageFromHash();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const [last, setLast] = useState<Record<string, string>>(() => { const k = window.location.hash.slice(1), s = SECTIONS.find((x) => x.pages.includes(k)); return s ? { [s.key]: k } : { hoy: 'hoy' }; });
  // Contador de «este entreno se ha vuelto a bajar de Garmin»: su página lo usa para releer el detalle.
  const [actReload, setActReload] = useState(0);
  const onSynced = useCallback((msg: string, activity?: number) => { clearFresh(); setInfo(msg); haptic('success'); if (activity) setActReload((n) => n + 1); }, [clearFresh]);
  const { me, error: meError, refresh: refreshMe } = useMe(120_000);
  const isOwner = me?.role === 'owner';
  // Uso de la app para el administrador (solo recuentos): aperturas, páginas vistas y tiempo con la app a la vista.
  const signedIn = !!me;
  useEffect(() => { if (signedIn) startTracking(); }, [signedIn]);
  useEffect(() => { if (signedIn) track('view', page.startsWith('act-') ? 'entreno-detalle' : page); }, [signedIn, page]);
  const [dialog, setDialog] = useState<DialogKey | null>(null);
  // Vuelta de Google Health (reconectar desde la app): se avisa una vez.
  const googleReturn = useGoogleReturn();
  const hasData = !!data;
  const [skipOnboarding, setSkipOnboarding] = useState(() => {
    try { return sessionStorage.getItem('gs-skip-onboarding') === '1'; } catch { return false; }
  });
  const enterWithoutData = useCallback(() => {
    try { sessionStorage.setItem('gs-skip-onboarding', '1'); } catch { /* sin almacenamiento */ }
    setSkipOnboarding(true);
  }, []);
  const openOnboarding = useCallback(() => {
    try { sessionStorage.removeItem('gs-skip-onboarding'); } catch { /* sin almacenamiento */ }
    setSkipOnboarding(false);
  }, []);
  const emptyData = useMemo(() => emptyGarminData(), []);
  const viewData = data ?? (skipOnboarding && me && !me.hasData ? emptyData : undefined);
  const remote = !['localhost', '127.0.0.1', ''].includes(window.location.hostname);
  const vapid = viewData?.push?.vapidPublicKey ?? me?.vapidPublicKey ?? undefined;
  const [pushState, setPushState] = useState<'checking' | 'active' | 'inactive'>('checking');
  useEffect(() => {
    if (!remote || !vapid) return;
    let alive = true;
    syncPushStatus(vapid, me?.pushEnabled === false).then((ok) => {
      if (alive) startTransition(() => setPushState(ok ? 'active' : 'inactive'));
    });
    return () => { alive = false; };
  }, [remote, vapid, me?.pushEnabled]);
  const onPushActivated = useCallback(() => { setPushState('active'); refreshMe(); }, [refreshMe]);
  const onPushOff = useCallback(() => { setPushState('inactive'); refreshMe(); }, [refreshMe]);
  useEffect(() => { if (hasData) { try { sessionStorage.removeItem('gs-skip-onboarding'); } catch { /* nada */ } } }, [hasData]);
  useEffect(() => { if (googleReturn && hasData) setInfo(googleReturn.message); }, [googleReturn, hasData]);
  // Vuelta del pago de Stripe: el aviso de Stripe puede tardar unos segundos en llegar, se vuelve a mirar la cuenta.
  useEffect(() => {
    const r = readBillingReturn();
    if (r === 'ok') { setInfo('Pago recibido. Ya tienes Runch Plus: gracias por apoyar Runch.'); [1500, 5000, 12000].forEach((ms) => setTimeout(refreshMe, ms)); }
    else if (r === 'cancel') setInfo('No se ha hecho ningún cargo. Puedes pasarte a Plus cuando quieras desde el menú → Tu plan.');
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  // Ya hay datos en el servidor pero esta página se cargó antes: traerlos
  useEffect(() => { if (me?.hasData && !data) check(); }, [me?.hasData, data, check]);
  const { syncing, sync } = useManualSync(viewData, check, onSynced);
  // Con la primera pantalla puesta, se van trayendo las demás.
  const started = !!viewData;
  const settled = useSettled(started);
  useEffect(() => { if (settled) loadHelp(); }, [settled]);
  // Comida se pide al abrir la app (si la tiene activada): al entrar en su página sale pintada al instante.
  useEffect(() => { if (settled) import('./pages/foodToday').then((m) => m.prefetchFood()).catch(() => { /* sin red */ }); }, [settled]);
  // Cada pantalla con su nombre en la pestaña y en el historial del navegador
  useEffect(() => { document.title = `${shown.startsWith('act-') ? 'Entreno' : shown === 'compra' ? 'Menú y compra' : shown === 'hoy' ? 'Hoy' : SUB_LABEL[shown] ?? 'Hoy'} · Runch`; }, [shown]);
  // Desde el primer cambio de página, las tarjetas entran con fundido (index.html)
  const firstPage = useRef(shown);
  useEffect(() => { if (shown !== firstPage.current) document.documentElement.dataset.settled = '1'; }, [shown]);
  // Al abrir solo han bajado los últimos meses: ahora, el resto del historial.
  const partial = !!data?.partial;
  useEffect(() => { if (settled && partial) check(); }, [settled, partial, check]);
  useEffect(() => { if (!started) return; const t = window.setTimeout(warmUp, 2500); return () => window.clearTimeout(t); }, [started]);
  // Tras guardar algo (marca, test, cómo estás…) la API ya ha reescrito data.js: se vuelve a leer
  useEffect(() => { const on = () => { check(); }; window.addEventListener('gs-refresh', on); return () => window.removeEventListener('gs-refresh', on); }, [check]);

  const actOf = (p: string) => (p.startsWith('act-') ? Number(p.slice(4)) : null);
  // Invitadas: las páginas solo de la dueña llevan a Hoy.
  const keyOf = (p: string) => (actOf(p) != null ? 'entreno' : OWNER_ONLY.has(p) && !!me && !isOwner ? 'hoy' : PAGES.some((x) => x.key === p) ? p : 'hoy');
  const actId = actOf(page), pageKey = keyOf(page);
  const section = sectionOf(pageKey);
  // Lo que se ve en pantalla: va un instante por detrás de la barra (ver usePageFromHash)
  const shownAct = actOf(shown), shownKey = keyOf(shown), shownSection = sectionOf(shownKey);
  const googleSource = me?.source === 'google';
  // El detalle de un entreno lo compara con todos los anteriores: no se pinta con solo los últimos meses (saldrían números que
  // cambian solos). Las demás páginas esperan solo en la parte que mira todo el historial (`Below ready`).
  const waiting = partial && shownAct != null;
  useEffect(() => { if (waiting) check(); }, [waiting, check]);
  // Al abrir, primero la cabecera y la barra y, en la tarea siguiente, la página: así el móvil no se queda parado de golpe.
  const framed = useDeferredValue(true, false);
  const content = useMemo(() => {
    if (!viewData) return null;
    if (waiting || !framed) return <Box sx={{ minHeight: '100vh' }} />;
    if (shownAct == null) return <ErrorBoundary key={shownKey}><Box className="gs-page-enter">{(PAGES.find((p) => p.key === shownKey) ?? PAGES[0]).render(viewData, go)}</Box></ErrorBoundary>;
    return (
      <ErrorBoundary key={shownAct}><Box className="gs-page-enter"><ActivityDetail data={viewData} id={shownAct} reload={actReload} refreshing={syncing}
        onRefresh={googleSource ? undefined : () => { haptic('tap'); track('act', 'activity-refresh'); sync(shownAct); }}
        back={() => (window.history.length > 1 ? window.history.back() : go('entreno'))} /></Box></ErrorBoundary>
    );
    // `now` cambia cada minuto: así los «hace 5 min» de las pantallas siguen al día
  }, [viewData, waiting, framed, shownAct, shownKey, go, actReload, syncing, googleSource, sync, now]);  // eslint-disable-line react-hooks/exhaustive-deps
  const sections = SECTIONS.filter((x) => !x.owner || isOwner);
  // El logo lleva al inicio: Hoy → Resumen, arriba del todo.
  const goHome = () => {
    haptic('tap');
    if (pageKey === 'hoy') window.scrollTo({ top: 0, behavior: 'smooth' });
    else go('hoy');
  };
  useEffect(() => { if (actId == null) setLast((l) => (l[section.key] === pageKey ? l : { ...l, [section.key]: pageKey })); }, [pageKey, section.key, actId]);

  if (!viewData) {
    if (me && !me.hasData) return <Suspense fallback={null}><Onboarding me={me} refresh={refreshMe} onData={() => { check(); }} onSkip={enterWithoutData} /></Suspense>;
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 3, textAlign: 'center' }}>
        {meError
          ? <Stack spacing={2} sx={{ alignItems: 'center' }}><Typography color="textSecondary">{meError}</Typography>
              <Button href="./" variant="outlined">Reintentar</Button></Stack>
          : me?.hasData && !checking
            ? <Stack spacing={2} sx={{ alignItems: 'center' }}><Typography color="textSecondary">No hemos podido cargar tus datos.</Typography>
                <Button onClick={() => { check(); }} variant="outlined">Reintentar</Button></Stack>
            : <Typography role="status" color="textSecondary">Cargando tus datos…</Typography>}
      </Box>
    );
  }

  const generated = new Date(viewData.generatedAt);
  const srcName = me?.source === 'google' ? 'Google Health' : 'Garmin';
  const news = Date.now() - new Date(`${__NEWS_DATE__}T00:00:00`).getTime() < 30 * 864e5;
  const statusLabel = syncing ? `Conectando con ${srcName}…` : hasData ? `Actualizado ${relative(generated, now)}` : 'Sin datos aún';

  const account = <AccountButton settled={settled} vapid={vapid} pushActive={pushState === 'active'} onPushActivated={onPushActivated}
    onPushOff={onPushOff} onInfo={setInfo} me={me} onAccount={setDialog} status={statusLabel} onSync={mobile && !syncing ? () => { sync(); } : undefined} />;

  return (
    <OwnerCtx.Provider value={isOwner}>
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', backgroundImage: 'var(--glow)', backgroundRepeat: 'no-repeat', pb: mobile ? 'calc(92px + env(safe-area-inset-bottom))' : 6 }}>
      {/* Cabecera fija (no "sticky"): no se mueve con el scroll, el rebote ni los diálogos. Con el teclado
          abierto iOS desplaza la vista: la cabecera la sigue (--vv-top) para no irse por arriba. */}
      {/* Sin fondo propio ni línea: el cristal de detrás (HeaderGlass) hace de cabecera. La barra de estado del iPhone
          es de color sólido (index.html), así iOS no pinta su propio desenfoque encima del logo. */}
      <AppBar position="fixed" sx={{ pt: { xs: 'calc(env(safe-area-inset-top) + 10px)', sm: 'env(safe-area-inset-top)' }, bgcolor: 'transparent',
        backgroundImage: 'none', boxShadow: 'none',
        'html[data-kb="1"] &': { transform: 'translateY(var(--vv-top, 0px))' },
        // Con un diálogo a pantalla completa (novedades, comida…) la cabecera se quita de en medio para que no asome.
        'html:has(.MuiDialog-paperFullScreen) &': { visibility: 'hidden' } }}>
        <HeaderGlass />
        <Container maxWidth="lg" sx={{ position: 'relative', px: { xs: 'var(--edge)', sm: 3 } }}>
          <Toolbar disableGutters sx={{ gap: { xs: 1, sm: 1.5 }, minHeight: { xs: 56, sm: 68 } }}>
            {mobile ? (
              // Como en una app de un vistazo: un círculo a cada lado y el logo en medio, con la hora de los datos debajo.
              <>
                {account}
                <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                  <Box component="button" aria-label="Ir al inicio" onClick={goHome}
                    sx={{ p: 0, border: 0, background: 'none', cursor: 'pointer', display: 'flex', '&:active': { transform: 'scale(0.96)' },
                      position: 'relative', '&::after': { content: '""', position: 'absolute', inset: '-10px -14px' } }}>
                    <Wordmark height={22} />
                  </Box>
                  <Typography variant="caption" color="textSecondary" sx={{ display: 'block', lineHeight: 1.2, maxWidth: '100%', fontSize: `min(${fs(12)}, 14px)` }} noWrap aria-live={syncing ? 'polite' : 'off'}>
                    {statusLabel}
                  </Typography>
                </Box>
              </>
            ) : (
              <Box component="button" aria-label="Ir al inicio" onClick={goHome}
                  sx={{ p: 0, border: 0, background: 'none', cursor: 'pointer', display: 'inline-flex', '&:active': { transform: 'scale(0.96)' } }}>
                  <Wordmark height={32} />
                </Box>
            )}
            {!mobile && (
              <Suspense fallback={<Box sx={{ flex: 1 }} />}>
                <DeskTabs value={section.key} sections={sections} onChange={(sec) => go(last[sec.key] ?? sec.pages[0])} />
              </Suspense>
            )}
            {!mobile && (
              <Tooltip title={syncing ? `Conectando con ${srcName}…` : hasData ? `Datos de las ${time(generated)}. Se actualizan solos cada dos horas, de 7 a 23 h; pulsa para traerlos ahora.` : 'Aún no hay datos sincronizados.'}>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
                  <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>{statusLabel}</Typography>
                  <IconButton size="small" onClick={() => { sync(); }} disabled={syncing} aria-label="Actualizar datos ahora"
                    sx={{ animation: syncing || checking ? 'spin 0.8s linear infinite' : 'none', '@keyframes spin': { to: { transform: 'rotate(360deg)' } } }}>
                    <RefreshRounded fontSize="small" />
                  </IconButton>
                </Stack>
              </Tooltip>
            )}
            {news ? (
              <Tooltip title="Novedades">
                <IconButton data-new="news-button" data-t="novedades" aria-label="Novedades" onClick={() => window.dispatchEvent(new Event('open-whatsnew'))} sx={ROUND}>
                  <NewReleasesOutlined sx={{ fontSize: 20 }} />
                </IconButton>
              </Tooltip>
            ) : mobile && <Box aria-hidden sx={{ width: 44 }} />}
            {!mobile && account}
          </Toolbar>
        </Container>
      </AppBar>
      {/* Hueco del mismo alto que la cabecera fija */}
      <Box aria-hidden sx={{ pt: { xs: 'calc(env(safe-area-inset-top) + 10px)', sm: 'env(safe-area-inset-top)' } }}><Toolbar sx={{ minHeight: { xs: 56, sm: 68 } }} /></Box>

      <Container component="main" maxWidth="lg" sx={{ pt: { xs: 2, sm: 4 }, px: { xs: 'var(--edge)', sm: 3 } }}>
        <Suspense fallback={null}>
        {me?.status === 'key_invalid' && (
          <Alert severity="warning" sx={{ mb: 2 }}
            action={<Button color="inherit" size="small" onClick={() => setDialog('key')}>Poner clave nueva</Button>}>
            Garmin ya no acepta tu clave (puede haber caducado): tus datos no se actualizan.
          </Alert>
        )}
        {me && (me.source === 'google' || me.status.startsWith('google')) && <GoogleHealthAlert me={me} onSynced={setInfo} />}
        {!hasData && me && (
          <Alert severity="info" sx={{ mb: 2 }}
            action={<Button color="inherit" size="small" onClick={openOnboarding}>{me.status === 'active' ? 'Ver estado' : 'Conectar datos'}</Button>}>
            {me.status === 'active' && me.sync?.empty
              ? `${srcName} todavía no tiene datos tuyos. Cuando sincronice pasos o entrenos aparecerán aquí solos; mientras tanto puedes usar Comida, Tu plan y ajustes.`
              : me.status === 'active'
                ? `Seguimos preparando tus datos de ${srcName}. Mientras tanto puedes usar la app con normalidad.`
                : 'Aún no has conectado Garmin ni Google Health. Puedes usar Comida, Tu plan y ajustes o conectar tus datos cuando quieras.'}
          </Alert>
        )}
        {me?.sync?.status === 'running' && me.sync.backfill && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Seguimos bajando tu historial de {srcName}: algunas gráficas se completarán en unos minutos.
          </Alert>
        )}
        {me && me.budgetUsd > 0 && me.monthSpendUsd >= me.budgetUsd && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Has usado el tope de IA de este mes{isOwner ? ` (${me.budgetUsd} $)` : ''}. Los textos del coach y el chat vuelven el día 1; tus datos se siguen actualizando.
          </Alert>
        )}
        </Suspense>
        {shownAct == null && <SubTabs section={shownSection} page={section === shownSection ? pageKey : shownKey} go={go} owner={isOwner} />}
        {shownAct == null && shownKey === 'hoy' && remote && vapid && me && pushState === 'inactive' && !pushOff() && (mobile || !me.pushEnabled) && (
          <Suspense fallback={null}><MorningPushCard vapid={vapid} onActivated={onPushActivated} onInfo={setInfo} /></Suspense>
        )}
        {/* Fuera de la clave de cada página: al cambiar de pestaña se sigue viendo la anterior hasta que la nueva está lista. */}
        <Suspense fallback={<Box sx={{ minHeight: '100vh' }} />}>{content}</Suspense>
        <Typography variant="caption" color="textSecondary" sx={{ display: 'block', textAlign: 'center', textWrap: 'balance', mt: 7 }}>
          {me?.source === 'google' ? 'Datos de Google Health' : 'Datos de Garmin Connect'} · No es consejo médico
        </Typography>
      </Container>

      {mobile && <GlassNav current={section} go={go} last={last} sections={sections} />}
      {mobile && <PullToRefresh onRefresh={() => { sync(); }} busy={syncing} />}

      {settled && <ErrorBoundary silent><Suspense fallback={null}><Chat showFab={!mobile} showCost={isOwner} /><Replay name="open-chat" /></Suspense></ErrorBoundary>}
      {settled && <ErrorBoundary silent><Suspense fallback={null}><Extras dialog={dialog} close={() => setDialog(null)} me={me} refreshMe={refreshMe} go={go}
        data={viewData} hasData={hasData} mobile={mobile} info={info} onInfo={setInfo} fresh={fresh} clearFresh={clearFresh} /></Suspense></ErrorBoundary>}
    </Box>
    </OwnerCtx.Provider>
  );
}
