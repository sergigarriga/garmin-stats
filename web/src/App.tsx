import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { PullToRefresh, useManualSync } from './sync';
import { startTracking, track } from './track';
import { DailyBrief } from './brief';
import { PlanDialog, readBillingReturn } from './plan';
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import GroupAddOutlined from '@mui/icons-material/GroupAddOutlined';
import FavoriteBorderRounded from '@mui/icons-material/FavoriteBorderRounded';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import PersonRemoveOutlined from '@mui/icons-material/PersonRemoveOutlined';
import { OwnerCtx } from './owner';
import { AdminDialog, DeleteAccountDialog, GarminKeyDialog, useMe, type Me } from './account';
import Onboarding from './pages/Onboarding';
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
import Sleep from './pages/Sleep';
import Heart from './pages/Heart';
import Activity from './pages/Activity';
import Training from './pages/Training';
import Insights from './pages/Insights';
import PlanPage from './pages/PlanPage';
import Paces from './pages/Paces';
import Gym from './pages/Gym';
import Food, { prefetchFood } from './pages/Food';
import Shopping from './pages/Shopping';
import SpeedRounded from '@mui/icons-material/SpeedRounded';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import ActivityDetail from './pages/ActivityDetail';
import Chat from './Chat';
import { GoogleHealthAlert, GoogleHealthDialog, useGoogleReturn } from './googleHealth';
import { LATEST, WhatsNew } from './whatsnew';
import { Spotlight } from './spotlight';
import { WelcomeTour } from './tour';
import NewReleasesOutlined from '@mui/icons-material/NewReleasesOutlined';
import LockRounded from '@mui/icons-material/LockRounded';
import { BRAND, BRAND_INK, brandTint, sectionInk } from './brand/colors';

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
  const go = (k: string) => {
    window.location.hash = k;
    // Página nueva: arriba al instante (con animación se ve la página nueva "bajando").
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  return [page, go] as const;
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
  const itemSx = { minHeight: 44, mx: 0.5, px: 1.25, py: 0.75, borderRadius: '12px', gap: 0.5 } as const;
  const iconBoxSx = {
    width: 32, height: 32, borderRadius: '10px', display: 'grid', placeItems: 'center', flexShrink: 0,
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
            bgcolor: BRAND, color: '#FFFFFF', fontSize: 13, fontWeight: 700, lineHeight: 1 }}>
            {initial}
          </Box>
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 1, width: 296, maxWidth: 'calc(100vw - 24px)', borderRadius: '22px', p: 0.75,
          border: '1px solid color-mix(in srgb, var(--mui-palette-text-primary) 8%, transparent)',
          boxShadow: '0 10px 36px rgba(0,0,0,.14), 0 2px 8px rgba(0,0,0,.06)' } } }}>
        {me && (
          <Box onClick={() => { setAnchor(null); window.dispatchEvent(new CustomEvent('open-plan')); }}
            sx={{ mx: 0.5, mt: 0.25, mb: 1, p: 1.5, borderRadius: '16px', cursor: 'pointer',
              background: `linear-gradient(135deg, ${brandTint(14)} 0%, ${brandTint(5)} 100%)`,
              border: '1px solid', borderColor: brandTint(20),
              display: 'flex', alignItems: 'center', gap: 1.25,
              transition: 'background-color .15s ease, transform .15s ease',
              '&:hover': { borderColor: brandTint(38) }, '&:active': { transform: 'scale(0.985)' } }}>
            <Box sx={{ width: 38, height: 38, borderRadius: '50%', display: 'grid', placeItems: 'center',
              bgcolor: BRAND, color: '#FFFFFF', fontWeight: 700, fontSize: 15, flexShrink: 0 }}>
              {initial}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography sx={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.2 }} noWrap>{me.name || 'Tu cuenta'}</Typography>
                <Box component="span" sx={{ px: 1, py: 0.2, borderRadius: 999, fontSize: 11, fontWeight: 700,
                  bgcolor: me.entitled || me.plan === 'comp' ? BRAND : 'color-mix(in srgb, var(--mui-palette-text-primary) 10%, transparent)',
                  color: me.entitled || me.plan === 'comp' ? '#FFFFFF' : 'text.secondary', flexShrink: 0 }}>
                  {planBadge}
                </Box>
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.2 }} noWrap>{me.email}</Typography>
            </Box>
          </Box>
        )}

        {/* Selector compacto de tema en una sola fila */}
        <Box sx={{ mx: 0.5, mb: 1, p: 0.5, borderRadius: 999, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.5,
          bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)' }}>
          {opts.map((o) => {
            const sel = o.v === activeMode;
            return (
              <Box key={o.v} component="button" type="button" onClick={() => { haptic('tap'); setMode(o.v); }}
                sx={{ py: 0.65, px: 1, border: 0, borderRadius: 999, cursor: 'pointer', font: 'inherit',
                  fontSize: 12.5, fontWeight: sel ? 600 : 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.6,
                  color: sel ? BRAND_INK : 'text.secondary', bgcolor: sel ? 'background.paper' : 'transparent',
                  boxShadow: sel ? '0 1px 3px rgba(0,0,0,.12)' : 'none', transition: 'all .18s ease' }}>
                {o.icon}{o.label}
              </Box>
            );
          })}
        </Box>

        <MenuItem sx={itemSx} onClick={() => { setAnchor(null); window.dispatchEvent(new Event('open-brief')); }}>
          <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={{ ...iconBoxSx, color: BRAND_INK, bgcolor: brandTint(12) }}><AutoAwesomeOutlined fontSize="small" /></Box></ListItemIcon>
          <ListItemText primary="Resumen del día" secondary="Cómo vas hoy y lo que has hecho"
            slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } }, secondary: { sx: { fontSize: 12 } } }} />
        </MenuItem>
        <MenuItem sx={itemSx} onClick={() => { setAnchor(null); window.dispatchEvent(new Event('open-whatsnew')); }}>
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
              px: 0.9, py: 0.2, borderRadius: 999, fontSize: 11, fontWeight: 600, flexShrink: 0,
              bgcolor: pushActive ? brandTint(14) : 'color-mix(in srgb, var(--mui-palette-text-primary) 8%, transparent)',
              color: pushActive ? BRAND_INK : 'text.secondary',
            }}>
              {pushActive ? 'Activo' : '7:30'}
            </Box>
          </MenuItem>
        )}

        <Divider sx={{ my: 0.75, mx: 1 }} />

        <MenuItem sx={itemSx} onClick={() => { setAnchor(null); window.dispatchEvent(new CustomEvent('open-plan')); }}>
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

        {(remote || me?.role === 'friend') && <Divider sx={{ my: 0.75, mx: 1 }} />}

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
              slotProps={{ primary: { sx: { fontSize: 13.5, fontWeight: 500, color: 'error.main' } }, secondary: { sx: { fontSize: 11.5 } } }} />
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
  if (tabs.length < 2) return null;
  const many = tabs.length > 3;  // 4 pestañas en el móvil: letra y márgenes algo menores
  const activeIdx = Math.max(0, tabs.indexOf(SUB_PARENT[page] ?? page));
  return (
    <Box sx={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
      p: 0.5, borderRadius: 999, mb: { xs: 2.5, sm: 3 }, width: { xs: '100%', sm: 'fit-content' }, minWidth: { sm: tabs.length * 108 },
      bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)' }}>
      <Box aria-hidden sx={{
        position: 'absolute', top: 4, bottom: 4, borderRadius: 999, bgcolor: 'background.paper',
        boxShadow: '0 1px 4px rgba(0,0,0,.10), 0 0 0 0.5px rgba(0,0,0,.04)',
        width: `calc((100% - 8px) / ${tabs.length})`,
        left: `calc(4px + (100% - 8px) / ${tabs.length} * ${activeIdx})`,
        transition: 'left 320ms cubic-bezier(.22, 1, .36, 1), width 320ms cubic-bezier(.22, 1, .36, 1)',
      }} />
      {tabs.map((k) => {
        const on = k === (SUB_PARENT[page] ?? page);
        return (
          <Box key={k} component="button" onClick={() => { haptic('tap'); go(k); }}
            sx={{ position: 'relative', zIndex: 1, px: { xs: many ? 0.5 : 1, sm: 2.25 }, py: 1, border: 0, borderRadius: 999, cursor: 'pointer',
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
  // Barra de cristal (a juego con la cabecera): iconos grises y la sección activa en el terracota del logo.
  // El botón del chat va en terracota sólido para que destaque.
  const glass = {
    bgcolor: 'color-mix(in srgb, var(--mui-palette-background-paper) 72%, transparent)',
    backdropFilter: 'blur(24px) saturate(180%)', WebkitBackdropFilter: 'blur(24px) saturate(180%)',
    border: '0.5px solid color-mix(in srgb, var(--mui-palette-text-primary) 10%, transparent)',
    boxShadow: '0 8px 32px rgba(0,0,0,.12), inset 0 1px 0 rgba(255,255,255,.5)',
  } as const;
  const chatBtn = { background: 'linear-gradient(135deg, var(--brand) 0%, color-mix(in srgb, var(--brand) 55%, var(--pistacho)) 100%)', border: 0, boxShadow: `0 8px 24px ${brandTint(35)}, inset 0 1px 0 rgba(255,255,255,.3)` } as const;
  return (
    <Box component="nav" sx={{ position: 'fixed', zIndex: 20, left: 12, right: 12, bottom: 'max(10px, calc(env(safe-area-inset-bottom) - 12px))',
      display: 'flex', gap: 1, alignItems: 'center', maxWidth: 520, mx: 'auto', transform: 'translateZ(0)',
      // Con el teclado abierto se esconde: si no, se queda flotando encima del teclado o a media pantalla.
      'html[data-kb="1"] &': { display: 'none' } }}>
      <Box sx={{ ...glass, flex: 1, height: 64, borderRadius: 999, display: 'flex', p: 0.5, position: 'relative' }}>
        {/* Burbuja que se desliza hasta la sección activa (efecto líquido, con rebote suave) */}
        <Box aria-hidden sx={{ position: 'absolute', top: 4, bottom: 4, borderRadius: 999, bgcolor: brandTint(15, sectionInk(current.key)),
          width: `calc((100% - 8px) / ${SECTIONS.length})`,
          left: `calc(4px + (100% - 8px) / ${SECTIONS.length} * ${Math.max(0, SECTIONS.findIndex((x) => x.key === current.key))})`,
          transition: 'left 560ms cubic-bezier(.34,1.4,.64,1), width 560ms cubic-bezier(.34,1.4,.64,1), background-color .4s ease',
          boxShadow: 'none' }} />
        {SECTIONS.map((sec) => {
          const on = sec.key === current.key;
          return (
            <Box key={sec.key} component="button" onClick={() => { haptic('tap'); go(last[sec.key] ?? sec.pages[0]); }} aria-label={sec.label}
              sx={{ flex: 1, border: 0, borderRadius: 999, cursor: 'pointer', font: 'inherit', display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 0.25, color: on ? sectionInk(sec.key) : 'text.secondary',
                position: 'relative', zIndex: 1, background: 'transparent',
                transition: 'color .3s ease, transform .45s cubic-bezier(.34,1.4,.64,1)',
                transform: on ? 'scale(1.04)' : 'scale(1)',
                '&:active': { transform: 'scale(0.94)' },
                '& svg': { fontSize: 23, transition: 'transform .5s cubic-bezier(.34,1.4,.64,1)' },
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
      <Box component="button" data-chat-btn aria-label="Pregúntale a la IA" onClick={() => { haptic('tap'); window.dispatchEvent(new Event('open-chat')); }}
        sx={{ ...chatBtn, width: 64, height: 64, borderRadius: '50%', cursor: 'pointer', display: 'grid', placeItems: 'center',
          transition: 'transform .3s cubic-bezier(.34,1.4,.64,1)', '&:active': { transform: 'scale(0.9)' },
          color: '#FFFFFF', '& svg': { fontSize: 26 } }}>
        <AutoAwesomeRounded />
      </Box>
    </Box>
  );
}

/** Cuánto sobresale el desenfoque por debajo de la cabecera (px): empieza DEBAJO del logo y la barra, nunca encima. */
const HEADER_FADE = 34;

/** Arriba del todo (y con un diálogo abierto) es `false`: no hay faldón de desenfoque debajo. */
function useScrolled(threshold = 4) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let raf = 0;
    const read = () => { raf = 0; setScrolled(window.scrollY > threshold && document.documentElement.dataset.modal !== '1'); };
    const on = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('pageshow', on);
    const mo = new MutationObserver(on);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-modal'] });
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('pageshow', on); mo.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [threshold]);
  return scrolled;
}

/** Faldón de desenfoque progresivo ESTRICTAMENTE DEBAJO del AppBar (`top: 100%`).
 *  Detrás y encima del logo el AppBar es 100 % color sólido (`background.default`), sin blur; justo por debajo del
 *  borde inferior del logo y la barra se extiende este faldón de 34 px donde el contenido se desenfoca y funde. */
function HeaderBlur({ on }: { on: boolean }) {
  const veil = (pct: number) => `color-mix(in srgb, var(--mui-palette-background-default) ${pct}%, transparent)`;
  const layers: [number, string][] = [
    [14, 'linear-gradient(to bottom, #000 0%, #000 18%, transparent 62%)'],
    [6, 'linear-gradient(to bottom, #000 0%, #000 36%, transparent 88%)'],
    [2, 'linear-gradient(to bottom, #000 0%, #000 55%, transparent 100%)'],
  ];
  const base = { position: 'absolute', inset: 0, pointerEvents: 'none' } as const;
  return (
    <Box aria-hidden data-header-blur sx={{
      position: 'absolute', left: 0, right: 0, top: '100%', height: HEADER_FADE, pointerEvents: 'none',
      opacity: on ? 1 : 0, visibility: on ? 'visible' : 'hidden',
      transition: on ? 'opacity .22s ease' : 'opacity .22s ease, visibility 0s linear .22s',
    }}>
      {layers.map(([blur, mask]) => {
        const filter = on ? `blur(${blur}px)` : 'none';
        return <Box key={blur} sx={{ ...base, backdropFilter: filter, WebkitBackdropFilter: filter, maskImage: mask, WebkitMaskImage: mask }} />;
      })}
      <Box sx={{ ...base, background: `linear-gradient(to bottom, var(--mui-palette-background-default) 0%, ${veil(74)} 30%, ${veil(32)} 68%, transparent 100%)` }} />
    </Box>
  );
}

export default function App() {
  const { data, checking, fresh, clearFresh, check } = useGarminData(60_000);
  const [info, setInfo] = useState<string | null>(null);
  const now = useNow();
  const [page, go] = usePageFromHash();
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
  const [dialog, setDialog] = useState<null | 'admin' | 'key' | 'delete' | 'google'>(null);
  const scrolled = useScrolled(4);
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
  // Tras guardar algo (marca, test, cómo estás…) la API ya ha reescrito data.js: se vuelve a leer
  useEffect(() => { const on = () => { check(); }; window.addEventListener('gs-refresh', on); return () => window.removeEventListener('gs-refresh', on); }, [check]);

  const actId = page.startsWith('act-') ? Number(page.slice(4)) : null;
  // Invitadas: las páginas solo de la dueña llevan a Hoy.
  const blocked = OWNER_ONLY.has(page) && !!me && !isOwner;
  const pageKey = actId != null ? 'entreno' : blocked ? 'hoy' : (PAGES.some((p) => p.key === page) ? page : 'hoy');
  const section = sectionOf(pageKey);
  const sections = SECTIONS.filter((x) => !x.owner || isOwner);
  // El logo lleva al inicio: Hoy → Resumen, arriba del todo.
  const goHome = () => {
    haptic('tap');
    if (pageKey === 'hoy') window.scrollTo({ top: 0, behavior: 'smooth' });
    else go('hoy');
  };
  useEffect(() => { if (actId == null) setLast((l) => ({ ...l, [section.key]: pageKey })); }, [pageKey, section.key, actId]);

  if (!viewData) {
    if (me && !me.hasData) return <Onboarding me={me} refresh={refreshMe} onData={() => { check(); }} onSkip={enterWithoutData} />;
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 3, textAlign: 'center' }}>
        {meError
          ? <Stack spacing={2} sx={{ alignItems: 'center' }}><Typography color="text.secondary">{meError}</Typography>
              <Button href="./" variant="outlined" sx={{ borderRadius: 999 }}>Reintentar</Button></Stack>
          : me?.hasData && !checking
            ? <Stack spacing={2} sx={{ alignItems: 'center' }}><Typography color="text.secondary">No hemos podido cargar tus datos.</Typography>
                <Button onClick={() => { check(); }} variant="outlined" sx={{ borderRadius: 999 }}>Reintentar</Button></Stack>
            : <Typography color="text.secondary">Cargando tus datos…</Typography>}
      </Box>
    );
  }

  const current = PAGES.find((p) => p.key === pageKey) ?? PAGES[0];
  const generated = new Date(viewData.generatedAt);
  const srcName = me?.source === 'google' ? 'Google Health' : 'Garmin';
  const statusLabel = syncing ? `Conectando con ${srcName}…` : hasData ? `Actualizado ${relative(generated, now)}` : 'Sin datos aún';

  return (
    <OwnerCtx.Provider value={isOwner}>
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', pb: mobile ? 'calc(92px + env(safe-area-inset-bottom))' : 6 }}>
      {/* Cabecera fija (no "sticky"): no se mueve con el scroll, el rebote ni los diálogos. Con el teclado
          abierto iOS desplaza la vista: la cabecera la sigue (--vv-top) para no irse por arriba. */}
      {/* Sin fondo propio ni línea: el desenfoque progresivo de detrás (HeaderBlur) hace de cabecera. */}
      {/* iOS 26 difumina por su cuenta (efecto de borde) cualquier elemento `fixed` pegado arriba: logo e iconos salían
          borrosos. Arriba del todo la cabecera va como parte de la página (`absolute`, nada fijo que difuminar) y solo
          pasa a fija, con el desenfoque propio, al bajar. */}
      <AppBar position="fixed" sx={{ pt: { xs: 'calc(env(safe-area-inset-top) + 10px)', sm: 'env(safe-area-inset-top)' }, bgcolor: 'background.default',
        backgroundImage: 'none', boxShadow: 'none',
        'html[data-kb="1"] &': { transform: 'translateY(var(--vv-top, 0px))' },
        // Con un diálogo a pantalla completa (novedades, comida…) la cabecera se quita de en medio para que no asome.
        'html:has(.MuiDialog-paperFullScreen) &': { visibility: 'hidden' } }}>
        <Container maxWidth="lg" sx={{ position: 'relative', zIndex: 2 }}>
          <Toolbar disableGutters sx={{ gap: { xs: 0.75, sm: 1.5 }, minHeight: { xs: 56, sm: 68 } }}>
            {mobile ? (
              <Box sx={{ flex: 1, minWidth: 0, lineHeight: 1 }}>
                <Box component="button" aria-label="Ir al inicio" onClick={goHome}
                  sx={{ p: 0, border: 0, background: 'none', cursor: 'pointer', display: 'inline-flex', '&:active': { transform: 'scale(0.96)' } }}>
                  <Wordmark height={26} />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }} noWrap>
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
                sx={{ flex: 1, minWidth: 0, ml: 3, '& .MuiTabs-indicator': { height: 3, borderRadius: '3px 3px 0 0' } }}>
                {sections.map((sec) => <Tab key={sec.key} value={sec.key} label={sec.label} icon={sec.owner ? <LockRounded sx={{ fontSize: 14, color: BRAND_INK }} /> : undefined} iconPosition="end" sx={{ minHeight: 48 }} />)}
              </Tabs>
            )}
            {!mobile && (
              <Tooltip title={syncing ? `Conectando con ${srcName}…` : hasData ? `Datos de las ${time(generated)}. Se actualizan solos cada hora; pulsa para traerlos ahora.` : 'Aún no hay datos sincronizados.'}>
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
                <IconButton data-new="news-button" aria-label="Novedades" onClick={() => window.dispatchEvent(new Event('open-whatsnew'))} sx={{ color: 'primary.main', p: { xs: 0.75, sm: 1 } }}>
                  <NewReleasesOutlined />
                </IconButton>
              </Tooltip>
            )}
            <ModeMenu vapid={vapid} pushActive={pushState === 'active'} onPushActivated={onPushActivated}
              onInfo={setInfo} me={me} onAccount={setDialog} />
          </Toolbar>
        </Container>
        <HeaderBlur on={scrolled} />
      </AppBar>
      {/* Hueco del mismo alto que la cabecera fija */}
      <Box aria-hidden sx={{ pt: { xs: 'calc(env(safe-area-inset-top) + 10px)', sm: 'env(safe-area-inset-top)' } }}><Toolbar sx={{ minHeight: { xs: 56, sm: 68 } }} /></Box>

      <Container maxWidth="lg" sx={{ pt: { xs: 2, sm: 4 }, px: { xs: 2, sm: 3 } }}>
        {me?.status === 'key_invalid' && (
          <Alert severity="warning" sx={{ borderRadius: '16px', mb: 2 }}
            action={<Button color="inherit" size="small" onClick={() => setDialog('key')}>Poner clave nueva</Button>}>
            Garmin ya no acepta tu clave (puede haber caducado): tus datos no se actualizan.
          </Alert>
        )}
        {me && <GoogleHealthAlert me={me} onSynced={setInfo} />}
        {!hasData && me && (
          <Alert severity="info" sx={{ borderRadius: '16px', mb: 2 }}
            action={<Button color="inherit" size="small" onClick={openOnboarding}>{me.status === 'active' ? 'Ver estado' : 'Conectar datos'}</Button>}>
            {me.status === 'active' && me.sync?.empty
              ? `${srcName} todavía no tiene datos tuyos. Cuando sincronice pasos o entrenos aparecerán aquí solos; mientras tanto puedes usar Comida, Tu plan y ajustes.`
              : me.status === 'active'
                ? `Seguimos preparando tus datos de ${srcName}. Mientras tanto puedes usar la app con normalidad.`
                : 'Aún no has conectado Garmin ni Google Health. Puedes usar Comida, Tu plan y ajustes o conectar tus datos cuando quieras.'}
          </Alert>
        )}
        {me?.sync?.status === 'running' && me.sync.backfill && (
          <Alert severity="info" sx={{ borderRadius: '16px', mb: 2 }}>
            Seguimos bajando tu historial de {srcName}: algunas gráficas se completarán en unos minutos.
          </Alert>
        )}
        {me && me.budgetUsd > 0 && me.monthSpendUsd >= me.budgetUsd && (
          <Alert severity="info" sx={{ borderRadius: '16px', mb: 2 }}>
            Has usado el tope de IA de este mes{isOwner ? ` (${me.budgetUsd} $)` : ''}. Los textos del coach y el chat vuelven el día 1; tus datos se siguen actualizando.
          </Alert>
        )}
        {actId == null && <SubTabs section={section} page={pageKey} go={go} owner={isOwner} />}
        {actId == null && pageKey === 'hoy' && remote && vapid && me && pushState === 'inactive' && (mobile || !me.pushEnabled) && (
          <MorningPushCard vapid={vapid} onActivated={onPushActivated} onInfo={setInfo} />
        )}
        {actId != null
          ? <ErrorBoundary key={actId}><Box className="gs-page-enter"><ActivityDetail data={viewData} id={actId} reload={actReload} refreshing={syncing}
            onRefresh={me?.source === 'google' ? undefined : () => { haptic('tap'); track('act', 'activity-refresh'); sync(actId); }}
            back={() => (window.history.length > 1 ? window.history.back() : go('entreno'))} /></Box></ErrorBoundary>
          : <ErrorBoundary key={pageKey}><Box className="gs-page-enter">{current.render(viewData, go)}</Box></ErrorBoundary>}
        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', textAlign: 'center', mt: 6 }}>
          {me?.source === 'google' ? 'Datos de Google Health' : 'Datos de Garmin Connect'} · No es consejo médico · {hasData ? `actualizado ${relative(generated, now)}` : 'sin datos todavía'}
        </Typography>
      </Container>

      {mobile && <GlassNav current={section} go={go} last={last} sections={sections} />}
      <AdminDialog open={dialog === 'admin'} onClose={() => setDialog(null)} />
      <GarminKeyDialog open={dialog === 'key'} onClose={() => setDialog(null)} onDone={() => { refreshMe(); setInfo('Clave guardada: actualizando tus datos de Garmin…'); }} />
      <DeleteAccountDialog open={dialog === 'delete'} onClose={() => setDialog(null)} />
      <GoogleHealthDialog open={dialog === 'google'} onClose={() => setDialog(null)} me={me} onChanged={setInfo} />
      {mobile && <PullToRefresh onRefresh={() => { sync(); }} busy={syncing} />}

      <Chat showFab={!mobile} />
      <WhatsNew me={me} go={go} ready={!!me} />
      <WelcomeTour me={me} />
      <PlanDialog />
      <DailyBrief name={me?.name} ready={hasData && me?.status === 'active'} hasData={hasData} entitled={me?.entitled ?? true} data={viewData} go={go} />
      <Spotlight />
      {/* Avisos abajo, por encima de la barra de navegación del móvil: arriba quedaban tapados por la cabecera y la hora. */}
      <Snackbar open={!!info} autoHideDuration={9000} onClose={() => setInfo(null)} message={info}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ ...(mobile ? { bottom: 'calc(max(10px, env(safe-area-inset-bottom) - 12px) + 76px) !important' } : {}),
          '& .MuiSnackbarContent-root': { maxWidth: 520, fontSize: 15, lineHeight: 1.4, borderRadius: '16px' } }} />
      <Snackbar open={fresh} autoHideDuration={4000} onClose={clearFresh} message="Datos actualizados"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={mobile ? { bottom: 'calc(max(10px, env(safe-area-inset-bottom) - 12px) + 76px) !important' } : undefined} />
    </Box>
    </OwnerCtx.Provider>
  );
}
