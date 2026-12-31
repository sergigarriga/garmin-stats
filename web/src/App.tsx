import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { PullToRefresh, useManualSync } from './sync';
import { startTracking, track } from './track';
import { DailyBrief } from './brief';
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import GroupAddOutlined from '@mui/icons-material/GroupAddOutlined';
import FavoriteBorderRounded from '@mui/icons-material/FavoriteBorderRounded';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import PersonRemoveOutlined from '@mui/icons-material/PersonRemoveOutlined';
import { OwnerCtx } from './owner';
import { readBillingReturn, useGoogleReturn, useMe, type Me } from './api';
import { hold, Replay } from './early';
import type { DialogKey } from './extras';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useColorScheme, useTheme } from '@mui/material/styles';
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
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import ContrastOutlined from '@mui/icons-material/ContrastOutlined';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import InstallMobileRounded from '@mui/icons-material/InstallMobileRounded';
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined';
import Button from '@mui/material/Button';
import ErrorBoundary from './ErrorBoundary';
import { canPromptInstall, enablePushResult, isIos, isStandalone, onInstallChange, promptInstall, syncPushStatus } from './pwa';
import { IosPushHelpDialog, MorningPushCard } from './morningPush';
import { emptyGarminData, useGarminData, useNow, type GarminData } from './data';
import { relative, time } from './format';
import Today, { TodayDetail, TodayWeek } from './pages/Today';
import { prefetchFood } from './pages/foodToday';
import SpeedRounded from '@mui/icons-material/SpeedRounded';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import { press } from './ui';
import { GLASS, slide, slot, useDir } from './liquid';
import { LATEST, WhatsNew } from './whatsnew';
import { Spotlight } from './spotlight';
import NewReleasesOutlined from '@mui/icons-material/NewReleasesOutlined';
import LockRounded from '@mui/icons-material/LockRounded';
import { BRAND, BRAND_INK, brandTint, sectionInk } from './brand/colors';
import { R, SEG_CHIP } from './theme';

// Cada pantalla es un archivo aparte: al abrir la app solo baja «Hoy». El resto se descarga solo, por detrás, en cuanto
// la primera pantalla está puesta (`warmUp`), así que al cambiar de pestaña ya está ahí y también sin conexión.
const LOAD = {
  Sleep: () => import('./pages/Sleep'),
  Heart: () => import('./pages/Heart'),
  Activity: () => import('./pages/Activity'),
  Food: () => import('./pages/Food'),
  Shopping: () => import('./pages/Shopping'),
  Training: () => import('./pages/Training'),
  PlanPage: () => import('./pages/PlanPage'),
  Paces: () => import('./pages/Paces'),
  Gym: () => import('./pages/Gym'),
  Insights: () => import('./pages/Insights'),
  ActivityDetail: () => import('./pages/ActivityDetail'),
  Chat: () => import('./Chat'),
};
const Sleep = lazy(LOAD.Sleep), Heart = lazy(LOAD.Heart), Activity = lazy(LOAD.Activity), Food = lazy(LOAD.Food);
const Shopping = lazy(LOAD.Shopping), Training = lazy(LOAD.Training), PlanPage = lazy(LOAD.PlanPage), Paces = lazy(LOAD.Paces);
const Gym = lazy(LOAD.Gym), Insights = lazy(LOAD.Insights), ActivityDetail = lazy(LOAD.ActivityDetail), Chat = lazy(LOAD.Chat);
const Onboarding = lazy(() => import('./pages/Onboarding'));
/** Descarga las demás pantallas de una en una, en ratos libres, para no estorbar a la que se está viendo. */
async function warmUp() {
  if ((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData) return;  // ahorro de datos: solo lo que se abra
  const idle = () => new Promise<void>((ok) => { if ('requestIdleCallback' in window) requestIdleCallback(() => ok(), { timeout: 4000 }); else setTimeout(ok, 300); });
  for (const load of Object.values(LOAD)) {
    await idle();
    await load().catch(() => { /* sin red: se pedirá al entrar */ });
  }
}

// El chat y las ventanas de la cuenta también llegan un instante después de la primera pantalla.
hold('open-chat', 'open-plan');
const Extras = lazy(() => import('./extras'));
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

function ModeMenu({
  vapid, pushActive, onPushActivated, onInfo, me, onAccount,
}: {
  vapid?: string; pushActive: boolean; onPushActivated: () => void;
  onInfo: (t: string) => void; me: Me | null; onAccount: (d: 'admin' | 'key' | 'delete' | 'google') => void;
}) {
  const { mode, setMode } = useColorScheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [, force] = useState(0);
  const [iosHelp, setIosHelp] = useState(false);
  useEffect(() => onInstallChange(() => force((n) => n + 1)) as unknown as () => void, []);
  const remote = !['localhost', '127.0.0.1', ''].includes(window.location.hostname);
  const showInstall = remote && !isStandalone() && (canPromptInstall() || isIos());
  const opts = [
    { v: 'system', label: 'Auto', icon: <ContrastOutlined sx={{ fontSize: 16 }} /> },
    { v: 'light', label: 'Claro', icon: <LightModeOutlined sx={{ fontSize: 16 }} /> },
    { v: 'dark', label: 'Oscuro', icon: <DarkModeOutlined sx={{ fontSize: 16 }} /> },
  ] as const;
  const activeMode = opts.find((o) => o.v === mode)?.v ?? 'system';
  const initial = ((me?.name || me?.email || 'R').trim()[0] || 'R').toUpperCase();
  const planBadge = me?.plan === 'comp' ? 'Cortesía' : me?.plan === 'founder' && me?.entitled ? 'Fundadores' : me?.entitled ? 'Plus' : 'Gratis';
  const itemSx = { minHeight: 44, mx: 0.5, px: 1.5, py: 1, borderRadius: R.box, gap: 0.5 } as const;
  const iconBoxSx = {
    width: 32, height: 32, borderRadius: R.control, display: 'grid', placeItems: 'center', flexShrink: 0,
    bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)', color: 'text.secondary',
  } as const;

  return (
    <>
      <Tooltip title="Cuenta y ajustes">
        <IconButton onClick={(e) => { haptic('tap'); setAnchor(e.currentTarget); }} aria-label="Cuenta y ajustes"
          aria-haspopup="menu" aria-expanded={!!anchor}
          sx={{ p: 0.5, border: '1.5px solid', borderColor: anchor ? BRAND : brandTint(28),
            bgcolor: anchor ? brandTint(16) : brandTint(10),
            '&:hover': { bgcolor: brandTint(18), borderColor: BRAND } }}>
          <Box sx={{ width: 28, height: 28, borderRadius: '50%', display: 'grid', placeItems: 'center',
            bgcolor: BRAND, color: '#FFFFFF', fontSize: 13, fontWeight: 600, lineHeight: 1 }}>
            {initial}
          </Box>
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 1, width: 296, maxWidth: 'calc(100vw - 24px)', borderRadius: R.card, p: 1,
          border: '1px solid color-mix(in srgb, var(--mui-palette-text-primary) 8%, transparent)',
          boxShadow: 'var(--glass-edge), 0 10px 36px rgba(0,0,0,.18)' } } }}>
        {me && (
          <Box {...press(() => { setAnchor(null); window.dispatchEvent(new CustomEvent('open-plan')); })} aria-label="Tu plan y suscripción" data-t="menu-tu-plan"
            sx={{ mx: 0.5, mt: 0.25, mb: 1, p: 1.5, borderRadius: R.box, cursor: 'pointer',
              background: `linear-gradient(135deg, ${brandTint(14)} 0%, ${brandTint(5)} 100%)`,
              border: '1px solid', borderColor: brandTint(20),
              display: 'flex', alignItems: 'center', gap: 1.5,
              transition: 'background-color .15s ease, transform .15s ease',
              '&:hover': { borderColor: brandTint(38) }, '&:active': { transform: 'scale(0.985)' } }}>
            <Box sx={{ width: 38, height: 38, borderRadius: '50%', display: 'grid', placeItems: 'center',
              bgcolor: BRAND, color: '#FFFFFF', fontWeight: 600, fontSize: 14, flexShrink: 0 }}>
              {initial}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography sx={{ fontWeight: 600, fontSize: 14, lineHeight: 1.2 }} noWrap>{me.name || 'Tu cuenta'}</Typography>
                <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: R.tag, fontSize: 11, fontWeight: 600,
                  bgcolor: me.entitled || me.plan === 'comp' ? BRAND : 'color-mix(in srgb, var(--mui-palette-text-primary) 10%, transparent)',
                  color: me.entitled || me.plan === 'comp' ? '#FFFFFF' : 'text.secondary', flexShrink: 0 }}>
                  {planBadge}
                </Box>
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }} noWrap>{me.email}</Typography>
            </Box>
          </Box>
        )}

        {/* Selector compacto de tema en una sola fila */}
        <Box sx={{ mx: 0.5, mb: 1, p: 0.5, borderRadius: R.seg, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.5,
          bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)' }}>
          {opts.map((o) => {
            const sel = o.v === activeMode;
            return (
              <Box key={o.v} component="button" type="button" onClick={() => { haptic('tap'); setMode(o.v); }}
                sx={{ py: 0.75, px: 1, border: 0, borderRadius: R.control, cursor: 'pointer', font: 'inherit',
                  fontSize: 12, fontWeight: sel ? 600 : 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5,
                  color: sel ? BRAND_INK : 'text.secondary', bgcolor: sel ? 'background.paper' : 'transparent',
                  boxShadow: sel ? '0 1px 3px rgba(0,0,0,.12)' : 'none', transition: 'all .18s ease' }}>
                {o.icon}{o.label}
              </Box>
            );
          })}
        </Box>

        <MenuItem data-t="menu-resumen" sx={itemSx} onClick={() => { setAnchor(null); window.dispatchEvent(new Event('open-brief')); }}>
          <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={{ ...iconBoxSx, color: BRAND_INK, bgcolor: brandTint(12) }}><AutoAwesomeOutlined fontSize="small" /></Box></ListItemIcon>
          <ListItemText primary="Resumen del día" secondary="Cómo vas hoy y lo que has hecho"
            slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
        </MenuItem>
        <MenuItem data-t="novedades" sx={itemSx} onClick={() => { setAnchor(null); window.dispatchEvent(new Event('open-whatsnew')); }}>
          <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><NewReleasesOutlined fontSize="small" /></Box></ListItemIcon>
          <ListItemText primary="Novedades" secondary="Últimas mejoras añadidas"
            slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
        </MenuItem>
        {showInstall && (
          <MenuItem sx={itemSx} onClick={async () => { setAnchor(null); if (canPromptInstall()) await promptInstall(); else setIosHelp(true); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><InstallMobileRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Instalar la app" secondary="Icono en tu pantalla de inicio"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
          </MenuItem>
        )}
        {remote && vapid && (
          <MenuItem sx={itemSx} onClick={async () => {
            setAnchor(null);
            try {
              const res = await enablePushResult(vapid);
              if (res.needsIosInstall) { setIosHelp(true); return; }
              if (res.ok) onPushActivated();
              onInfo(res.message);
            } catch {
              onInfo('No se pudo activar. Inténtalo de nuevo.');
            }
          }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}>
              <Box sx={pushActive ? { ...iconBoxSx, color: BRAND_INK, bgcolor: brandTint(12) } : iconBoxSx}>
                <NotificationsActiveOutlined fontSize="small" />
              </Box>
            </ListItemIcon>
            <ListItemText primary="Avisos de la mañana"
              secondary={pushActive ? 'Activos (7:30) · pulsa para probar' : 'Resumen y sesión a las 7:30'}
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
            <Box component="span" sx={{
              px: 1, py: 0.25, borderRadius: R.tag, fontSize: 11, fontWeight: 600, flexShrink: 0,
              bgcolor: pushActive ? brandTint(14) : 'color-mix(in srgb, var(--mui-palette-text-primary) 8%, transparent)',
              color: pushActive ? BRAND_INK : 'text.secondary',
            }}>
              {pushActive ? 'Activo' : '7:30'}
            </Box>
          </MenuItem>
        )}

        <Divider sx={{ my: 1, mx: 1 }} />

        <MenuItem data-t="menu-tu-plan" sx={itemSx} onClick={() => { setAnchor(null); window.dispatchEvent(new CustomEvent('open-plan')); }}>
          <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={{ ...iconBoxSx, color: BRAND_INK, bgcolor: brandTint(12) }}><WorkspacePremiumOutlined fontSize="small" /></Box></ListItemIcon>
          <ListItemText primary="Tu plan y suscripción" secondary={me?.plan === 'comp' ? 'Invitación: todo incluido' : me?.entitled ? 'Gestionar Runch Plus' : 'Gratis · ver Runch Plus'}
            slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
        </MenuItem>
        {me && me.source === 'google' && (
          <MenuItem sx={itemSx} onClick={() => { setAnchor(null); onAccount('google'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><FavoriteBorderRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Google Health" secondary="Conexión de tus datos"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
          </MenuItem>
        )}
        {me && me.source !== 'google' && (
          <MenuItem sx={itemSx} onClick={() => { setAnchor(null); onAccount('key'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><KeyOutlined fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Clave de Garmin" secondary="Conectar o renovar clave"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
          </MenuItem>
        )}
        {me?.role === 'owner' && (
          <MenuItem sx={itemSx} onClick={() => { setAnchor(null); onAccount('admin'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><GroupAddOutlined fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Administración" secondary="Invitaciones, espera y uso"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
          </MenuItem>
        )}

        {(remote || me?.role === 'friend') && <Divider sx={{ my: 1, mx: 1 }} />}

        {remote && (
          <MenuItem component="a" href="/auth/logout" sx={itemSx}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><LogoutRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Cerrar sesión" slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } } }} />
          </MenuItem>
        )}
        {me?.role === 'friend' && (
          <MenuItem sx={{ ...itemSx, color: 'error.main' }} onClick={() => { setAnchor(null); onAccount('delete'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}>
              <Box sx={{ ...iconBoxSx, color: 'error.main', bgcolor: 'color-mix(in srgb, var(--mui-palette-error-main) 10%, transparent)' }}>
                <PersonRemoveOutlined fontSize="small" />
              </Box>
            </ListItemIcon>
            <ListItemText primary="Borrar mi cuenta" secondary="Elimina cuenta y datos"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500, color: 'error.main' } }, secondary: { sx: { fontSize: 12 } } }} />
          </MenuItem>
        )}
      </Menu>
      <IosPushHelpDialog open={iosHelp} onClose={() => setIosHelp(false)} />
    </>
  );
}

type Section = { key: string; label: string; icon: ReactElement; pages: string[]; owner?: boolean };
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

/** Selector de subpágina tipo "segmented control" con pastilla deslizante suave. */
function SubTabs({ section, page, go, owner }: { section: Section; page: string; go: (k: string) => void; owner: boolean }) {
  const tabs = section.pages.filter((k) => !SUB_PARENT[k] && (owner || !OWNER_ONLY.has(k)));
  const activeIdx = Math.max(0, tabs.indexOf(SUB_PARENT[page] ?? page));
  const dir = useDir(activeIdx);
  if (tabs.length < 2) return null;
  const many = tabs.length > 3;  // 4 pestañas en el móvil: letra y márgenes algo menores
  return (
    <Box sx={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
      p: 0.5, borderRadius: R.seg, mb: 3, width: { xs: '100%', sm: 'fit-content' }, minWidth: { sm: tabs.length * 108 },
      bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)' }}>
      <Box aria-hidden sx={{
        position: 'absolute', top: 4, bottom: 4, borderRadius: R.control, bgcolor: SEG_CHIP,
        boxShadow: '0 1px 4px rgba(0,0,0,.10), 0 0 0 0.5px rgba(0,0,0,.04)',
        ...slot(activeIdx, tabs.length), transition: slide(dir),
      }} />
      {tabs.map((k) => {
        const on = k === (SUB_PARENT[page] ?? page);
        return (
          <Box key={k} component="button" onClick={() => { haptic('tap'); go(k); }}
            sx={{ position: 'relative', zIndex: 1, px: { xs: many ? 0.5 : 1, sm: 2 }, py: 1, border: 0, borderRadius: R.control, cursor: 'pointer',
              font: 'inherit', fontSize: { xs: many ? 13 : 14, sm: 14 }, fontWeight: on ? 600 : 500, whiteSpace: 'nowrap', minWidth: 0,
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
  const chatBtn = { background: 'linear-gradient(135deg, var(--brand) 0%, color-mix(in srgb, var(--brand) 55%, var(--pistacho)) 100%)', border: 0, boxShadow: `0 8px 24px ${brandTint(35)}, inset 0 1px 0 rgba(255,255,255,.5), inset 0 0 0 1px rgba(255,255,255,.14), inset 0 -10px 16px -12px rgba(255,255,255,.55)` } as const;
  return (
    <Box component="nav" sx={{ position: 'fixed', zIndex: 20, left: 12, right: 12, bottom: 'max(10px, calc(env(safe-area-inset-bottom) - 12px))',
      display: 'flex', gap: 1, alignItems: 'center', maxWidth: 520, mx: 'auto', transform: 'translateZ(0)',
      // Con el teclado abierto se esconde: si no, se queda flotando encima del teclado o a media pantalla.
      'html[data-kb="1"] &': { display: 'none' } }}>
      <Box ref={bar} onPointerDown={(e: React.PointerEvent) => { down.current = { x: e.clientX, moved: false }; }} onPointerMove={move} onPointerUp={release}
        onPointerCancel={() => { down.current = null; setDrag(null); }}
        onClickCapture={(e: React.MouseEvent) => { if (skipClick.current) { e.stopPropagation(); e.preventDefault(); } }}
        sx={{ ...GLASS, flex: 1, height: 64, borderRadius: R.dialog, display: 'flex', p: 0.5, position: 'relative', touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }}>
        <Box aria-hidden data-bubble sx={{ position: 'absolute', top: 4, bottom: 4, borderRadius: R.card, bgcolor: brandTint(15, sectionInk(SECTIONS[under].key)),
          ...(drag == null ? slot(active, n) : slot(Math.min(n - 1, Math.max(0, drag * n - 0.5)), n)),
          transition: `${drag == null ? slide(dir) : 'left 90ms linear, right 90ms linear'}, background-color .4s ease, transform .35s cubic-bezier(.3, 1.5, .5, 1)`,
          transform: drag == null ? 'none' : 'scale(1.05, 1.1)', 'div:active > &': { transform: drag == null ? 'scale(1.03, 1.06)' : 'scale(1.05, 1.1)' },
          boxShadow: 'inset 0 1px 0 color-mix(in srgb, #fff 45%, transparent), inset 0 -6px 10px -8px color-mix(in srgb, #fff 60%, transparent)',
          '[data-mui-color-scheme="dark"] &': { boxShadow: 'inset 0 1px 0 rgba(255,255,255,.16), inset 0 -6px 10px -8px rgba(255,255,255,.14)' } }} />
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
                '& svg': { fontSize: 24, transition: 'transform .5s cubic-bezier(.34,1.4,.64,1)' },
                '&:hover svg': { transform: 'translateY(-1px)' } }}>
              <Box sx={{ position: 'relative', display: 'flex' }}>
                {sec.icon}
                {sec.owner && <LockRounded aria-label="solo para ti" sx={{ position: 'absolute', right: -7, top: -4, fontSize: '12px !important', p: '1px',
                  borderRadius: '50%', bgcolor: BRAND, color: '#FFFFFF' }} />}
              </Box>
              <Box component="span" sx={{ fontSize: 11, fontWeight: on ? 600 : 500, lineHeight: 1 }}>{sec.label}</Box>
            </Box>
          );
        })}
      </Box>
      <Box component="button" data-chat-btn data-t="chat" aria-label="Pregúntale a la IA" onClick={() => { haptic('tap'); window.dispatchEvent(new Event('open-chat')); }}
        sx={{ ...chatBtn, width: 64, height: 64, borderRadius: R.dialog, cursor: 'pointer', display: 'grid', placeItems: 'center',
          transition: 'transform .3s cubic-bezier(.34,1.4,.64,1)', '&:active': { transform: 'scale(0.9)' },
          color: '#FFFFFF', '& svg': { fontSize: 24 } }}>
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
  .map(([y, a]) => `color-mix(in srgb, var(--mui-palette-background-default) ${a}%, transparent) ${y}px`).join(', ')}, color-mix(in srgb, var(--mui-palette-background-default) 96%, transparent) 100%)`;
/** [desenfoque px, empieza a verse a, entero a] en px desde abajo. */
const GLASS_BLUR = [[1.5, 0, 7], [4, 3, 13], [9, 7, 20], [18, 13, 30]] as const;

function HeaderGlass() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0, last = -1;
    const read = () => {
      raf = 0;
      const out = Math.min(Math.max(window.scrollY, 0), HEADER_FADE);
      if (out !== last && ref.current) { last = out; ref.current.style.transform = `translateY(${out - HEADER_FADE}px)`; }
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('pageshow', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('pageshow', on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const layer = { position: 'absolute', inset: 0 } as const;
  return (
    <Box ref={ref} aria-hidden data-header-glass sx={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: -HEADER_FADE, pointerEvents: 'none' }}>
      {GLASS_BLUR.map(([blur, from, full]) => {
        const filter = `blur(${blur}px)`; // sin `saturate`: teñía de rosa el fondo beige
        const mask = `linear-gradient(to top, transparent ${from}px, #000 ${full}px)`;
        return <Box key={blur} sx={{ ...layer, backdropFilter: filter, WebkitBackdropFilter: filter, maskImage: mask, WebkitMaskImage: mask,
          '@media (prefers-reduced-transparency: reduce)': { display: 'none' } }} />;
      })}
      <Box sx={{ ...layer, background: GLASS_VEIL,
        // Al rebotar arriba (iOS) o recogido, tapa también lo que queda por encima.
        '&::before': { content: '""', position: 'absolute', left: 0, right: 0, bottom: '100%', height: 200, bgcolor: 'background.default' },
        '@media (prefers-reduced-transparency: reduce)': { background: `linear-gradient(to top, transparent, var(--mui-palette-background-default) ${HEADER_FADE}px)` } }} />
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
  const [last, setLast] = useState<Record<string, string>>({});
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
      if (alive) setPushState(ok ? 'active' : 'inactive');
    });
    return () => { alive = false; };
  }, [remote, vapid, me?.pushEnabled]);
  const onPushActivated = useCallback(() => { setPushState('active'); refreshMe(); }, [refreshMe]);
  useEffect(() => { if (hasData) { try { sessionStorage.removeItem('gs-skip-onboarding'); } catch { /* nada */ } } }, [hasData]);
  useEffect(() => { if (googleReturn && hasData) setInfo(googleReturn.message); }, [googleReturn, hasData]);
  // Vuelta del pago de Stripe: el aviso de Stripe puede tardar unos segundos en llegar, se vuelve a mirar la cuenta.
  useEffect(() => {
    const r = readBillingReturn();
    if (r === 'ok') { setInfo('Pago recibido. Ya tienes Runch Plus: gracias por apoyar Runch.'); [1500, 5000, 12000].forEach((ms) => setTimeout(refreshMe, ms)); }
    else if (r === 'cancel') setInfo('No se ha hecho ningún cargo. Puedes pasarte a Plus cuando quieras desde el menú → Tu plan.');
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  // Comida se pide ya al abrir la app (si la tiene activada): al entrar en su página sale pintada al instante.
  useEffect(() => { if (hasData || (signedIn && skipOnboarding)) prefetchFood(); }, [hasData, signedIn, skipOnboarding]);
  // Ya hay datos en el servidor pero esta página se cargó antes: traerlos
  useEffect(() => { if (me?.hasData && !data) check(); }, [me?.hasData, data, check]);
  const { syncing, sync } = useManualSync(viewData, check, onSynced);
  // Con la primera pantalla puesta, se van trayendo las demás.
  const started = !!viewData;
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
  const content = useMemo(() => {
    if (!viewData) return null;
    if (shownAct == null) return <ErrorBoundary key={shownKey}><Box className="gs-page-enter">{(PAGES.find((p) => p.key === shownKey) ?? PAGES[0]).render(viewData, go)}</Box></ErrorBoundary>;
    return (
      <ErrorBoundary key={shownAct}><Box className="gs-page-enter"><ActivityDetail data={viewData} id={shownAct} reload={actReload} refreshing={syncing}
        onRefresh={googleSource ? undefined : () => { haptic('tap'); track('act', 'activity-refresh'); sync(shownAct); }}
        back={() => (window.history.length > 1 ? window.history.back() : go('entreno'))} /></Box></ErrorBoundary>
    );
    // `now` cambia cada minuto: así los «hace 5 min» de las pantallas siguen al día
  }, [viewData, shownAct, shownKey, go, actReload, syncing, googleSource, sync, now]);  // eslint-disable-line react-hooks/exhaustive-deps
  const sections = SECTIONS.filter((x) => !x.owner || isOwner);
  // El logo lleva al inicio: Hoy → Resumen, arriba del todo.
  const goHome = () => {
    haptic('tap');
    if (pageKey === 'hoy') window.scrollTo({ top: 0, behavior: 'smooth' });
    else go('hoy');
  };
  useEffect(() => { if (actId == null) setLast((l) => ({ ...l, [section.key]: pageKey })); }, [pageKey, section.key, actId]);

  if (!viewData) {
    if (me && !me.hasData) return <Suspense fallback={null}><Onboarding me={me} refresh={refreshMe} onData={() => { check(); }} onSkip={enterWithoutData} /></Suspense>;
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 3, textAlign: 'center' }}>
        {meError
          ? <Stack spacing={2} sx={{ alignItems: 'center' }}><Typography color="text.secondary">{meError}</Typography>
              <Button href="./" variant="outlined">Reintentar</Button></Stack>
          : me?.hasData && !checking
            ? <Stack spacing={2} sx={{ alignItems: 'center' }}><Typography color="text.secondary">No hemos podido cargar tus datos.</Typography>
                <Button onClick={() => { check(); }} variant="outlined">Reintentar</Button></Stack>
            : <Typography color="text.secondary">Cargando tus datos…</Typography>}
      </Box>
    );
  }

  const generated = new Date(viewData.generatedAt);
  const srcName = me?.source === 'google' ? 'Google Health' : 'Garmin';
  const statusLabel = syncing ? `Conectando con ${srcName}…` : hasData ? `Actualizado ${relative(generated, now)}` : 'Sin datos aún';

  return (
    <OwnerCtx.Provider value={isOwner}>
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', pb: mobile ? 'calc(92px + env(safe-area-inset-bottom))' : 6 }}>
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
        <Container maxWidth="lg" sx={{ position: 'relative' }}>
          <Toolbar disableGutters sx={{ gap: { xs: 1, sm: 1.5 }, minHeight: { xs: 56, sm: 68 } }}>
            {mobile ? (
              <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                <Box component="button" aria-label="Ir al inicio" onClick={goHome}
                  sx={{ p: 0, border: 0, background: 'none', cursor: 'pointer', display: 'flex', '&:active': { transform: 'scale(0.96)' } }}>
                  <Wordmark height={26} />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2, maxWidth: '100%' }} noWrap>
                  {statusLabel}
                </Typography>
              </Box>
            ) : (
              <Box component="button" aria-label="Ir al inicio" onClick={goHome}
                  sx={{ p: 0, border: 0, background: 'none', cursor: 'pointer', display: 'inline-flex', '&:active': { transform: 'scale(0.96)' } }}>
                  <Wordmark height={32} />
                </Box>
            )}
            {!mobile && (
              <Tabs value={section.key} onChange={(_, v) => { const sec = SECTIONS.find((x) => x.key === v)!; go(last[sec.key] ?? sec.pages[0]); }}
                sx={{ flex: 1, minWidth: 0, ml: 3, '& .MuiTabs-indicator': { height: 36, bottom: 6, borderRadius: R.control, bgcolor: brandTint(15, sectionInk(section.key)), transition: 'left 420ms cubic-bezier(.3, 1.2, .5, 1), width 320ms cubic-bezier(.22, 1, .36, 1)' }, '& .MuiTab-root': { zIndex: 1 } }}>
                {sections.map((sec) => <Tab key={sec.key} value={sec.key} label={sec.label} icon={sec.owner ? <LockRounded sx={{ fontSize: 14, color: BRAND_INK }} /> : undefined} iconPosition="end" sx={{ minHeight: 48 }} />)}
              </Tabs>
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
            {Date.now() - new Date(`${LATEST.date}T00:00:00`).getTime() < 30 * 864e5 && (
              <Tooltip title="Novedades">
                <IconButton data-new="news-button" data-t="novedades" aria-label="Novedades" onClick={() => window.dispatchEvent(new Event('open-whatsnew'))} sx={{ color: 'primary.main', p: { xs: 1, sm: 1 } }}>
                  <NewReleasesOutlined />
                </IconButton>
              </Tooltip>
            )}
            <ModeMenu vapid={vapid} pushActive={pushState === 'active'} onPushActivated={onPushActivated}
              onInfo={setInfo} me={me} onAccount={setDialog} />
          </Toolbar>
        </Container>
      </AppBar>
      {/* Hueco del mismo alto que la cabecera fija */}
      <Box aria-hidden sx={{ pt: { xs: 'calc(env(safe-area-inset-top) + 10px)', sm: 'env(safe-area-inset-top)' } }}><Toolbar sx={{ minHeight: { xs: 56, sm: 68 } }} /></Box>

      <Container component="main" maxWidth="lg" sx={{ pt: { xs: 2, sm: 4 }, px: { xs: 2, sm: 3 } }}>
        {me?.status === 'key_invalid' && (
          <Alert severity="warning" sx={{ mb: 2 }}
            action={<Button color="inherit" size="small" onClick={() => setDialog('key')}>Poner clave nueva</Button>}>
            Garmin ya no acepta tu clave (puede haber caducado): tus datos no se actualizan.
          </Alert>
        )}
        {me && (me.source === 'google' || me.status.startsWith('google')) && <Suspense fallback={null}><GoogleHealthAlert me={me} onSynced={setInfo} /></Suspense>}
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
        {shownAct == null && <SubTabs section={shownSection} page={section === shownSection ? pageKey : shownKey} go={go} owner={isOwner} />}
        {shownAct == null && shownKey === 'hoy' && remote && vapid && me && pushState === 'inactive' && (mobile || !me.pushEnabled) && (
          <MorningPushCard vapid={vapid} onActivated={onPushActivated} onInfo={setInfo} />
        )}
        {/* Fuera de la clave de cada página: al cambiar de pestaña se sigue viendo la anterior hasta que la nueva está lista. */}
        <Suspense fallback={<Box sx={{ minHeight: '100vh' }} />}>{content}</Suspense>
        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', textAlign: 'center', textWrap: 'balance', mt: 6 }}>
          {me?.source === 'google' ? 'Datos de Google Health' : 'Datos de Garmin Connect'} · No es consejo médico · {hasData ? `actualizado ${relative(generated, now)}` : 'sin datos todavía'}
        </Typography>
      </Container>

      {mobile && <GlassNav current={section} go={go} last={last} sections={sections} />}
      {mobile && <PullToRefresh onRefresh={() => { sync(); }} busy={syncing} />}

      <ErrorBoundary silent><Suspense fallback={null}><Chat showFab={!mobile} showCost={isOwner} /><Replay name="open-chat" /></Suspense></ErrorBoundary>
      <WhatsNew me={me} go={go} ready={!!me} />
      <ErrorBoundary silent><Suspense fallback={null}><Extras dialog={dialog} close={() => setDialog(null)} me={me} refreshMe={refreshMe} onInfo={setInfo} /></Suspense></ErrorBoundary>
      <DailyBrief name={me?.name} ready={hasData && me?.status === 'active'} hasData={hasData} entitled={me?.entitled ?? true} data={viewData} go={go} />
      <Spotlight />
      {/* Avisos abajo, por encima de la barra de navegación del móvil: arriba quedaban tapados por la cabecera y la hora. */}
      <Snackbar open={!!info} autoHideDuration={9000} onClose={() => setInfo(null)} message={info}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ ...(mobile ? { bottom: 'calc(max(10px, env(safe-area-inset-bottom) - 12px) + 76px) !important' } : {}),
          '& .MuiSnackbarContent-root': { maxWidth: 520, fontSize: 14, lineHeight: 1.4, borderRadius: R.box } }} />
      <Snackbar open={fresh} autoHideDuration={4000} onClose={clearFresh} message="Datos actualizados"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={mobile ? { bottom: 'calc(max(10px, env(safe-area-inset-bottom) - 12px) + 76px) !important' } : undefined} />
    </Box>
    </OwnerCtx.Provider>
  );
}
