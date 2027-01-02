// Menú de la cuenta (arriba a la derecha). Va aparte: se descarga justo después de la primera pantalla.
import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { useColorScheme } from '@mui/material/styles';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import ChatBubbleOutlineRounded from '@mui/icons-material/ChatBubbleOutlineRounded';
import ContrastOutlined from '@mui/icons-material/ContrastOutlined';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import EditNotificationsOutlined from '@mui/icons-material/EditNotificationsOutlined';
import FavoriteBorderRounded from '@mui/icons-material/FavoriteBorderRounded';
import GroupAddOutlined from '@mui/icons-material/GroupAddOutlined';
import InstallMobileRounded from '@mui/icons-material/InstallMobileRounded';
import KeyOutlined from '@mui/icons-material/KeyOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import NewReleasesOutlined from '@mui/icons-material/NewReleasesOutlined';
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined';
import PersonRemoveOutlined from '@mui/icons-material/PersonRemoveOutlined';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined';
import { call, type Me } from './api';
import { BRAND, BRAND_INK, brandTint } from './brand/colors';
import type { DialogKey } from './extras';
import { haptic } from './haptics';
import { IosPushHelpDialog } from './morningPush';
import { canPromptInstall, disablePush, enablePushResult, isIos, isStandalone, onInstallChange, promptInstall } from './pwa';
import { R, fs, fsMax } from './theme';
import { press } from './ui';

/** El dibujo del interruptor: quien se pulsa es la fila entera, que ya dice si está encendida. */
const Toggle = ({ on }: { on: boolean }) => <Box aria-hidden inert sx={{ flexShrink: 0 }}><Switch size="small" checked={on} readOnly tabIndex={-1} /></Box>;

export const initialOf = (me: Me | null) => ((me?.name || me?.email || 'R').trim()[0] || 'R').toUpperCase();

export interface MenuProps {
  vapid?: string; pushActive: boolean; onPushActivated: () => void; onPushOff: () => void;
  /** Solo en el móvil: lo mismo que tirar hacia abajo, para quien no puede o no sabe hacer el gesto. */
  onSync?: () => void; status: string;
  onInfo: (t: string) => void; me: Me | null; onAccount: (d: DialogKey) => void;
}

export default function AccountMenu({ vapid, pushActive, onPushActivated, onPushOff, onSync, status, onInfo, me, onAccount, anchor, close }: MenuProps & { anchor: HTMLElement | null; close: () => void }) {
  const { mode, setMode } = useColorScheme();
  const [, force] = useState(0);
  const [iosHelp, setIosHelp] = useState(false);
  useEffect(() => onInstallChange(() => force((n) => n + 1)) as unknown as () => void, []);
  // Preguntas del coach: cambian al momento y, si no se guardan, vuelven a como estaban
  const [asks, setAsks] = useState(me?.checkin);
  useEffect(() => setAsks(me?.checkin), [me?.checkin?.off, me?.checkin?.push]);  // eslint-disable-line react-hooks/exhaustive-deps
  const setAsk = (v: { off?: boolean; push?: boolean }) => {
    haptic('tap');
    const was = asks;
    setAsks({ off: false, push: null, ...asks, ...v });
    call('./api/checkin/prefs', v).then(() => window.dispatchEvent(new Event('gs-me')))
      .catch(() => { setAsks(was); onInfo('No se ha podido cambiar. Inténtalo de nuevo.'); });
  };
  const remote = !['localhost', '127.0.0.1', ''].includes(window.location.hostname);
  const showInstall = remote && !isStandalone() && (canPromptInstall() || isIos());
  const opts = [
    { v: 'system', label: 'Auto', icon: <ContrastOutlined sx={{ fontSize: 16 }} /> },
    { v: 'light', label: 'Claro', icon: <LightModeOutlined sx={{ fontSize: 16 }} /> },
    { v: 'dark', label: 'Oscuro', icon: <DarkModeOutlined sx={{ fontSize: 16 }} /> },
  ] as const;
  const activeMode = opts.find((o) => o.v === mode)?.v ?? 'system';
  const initial = initialOf(me);
  const planBadge = me?.plan === 'comp' ? 'Cortesía' : me?.plan === 'founder' && me?.entitled ? 'Fundadores' : me?.entitled ? 'Plus' : 'Gratis';
  const itemSx = { whiteSpace: 'normal', minHeight: 44, mx: 0.5, px: 1.5, py: 1, borderRadius: R.box, gap: 0.5 } as const;
  const iconBoxSx = {
    width: 32, height: 32, display: 'grid', placeItems: 'center', flexShrink: 0, color: 'text.secondary',
  } as const;

  return (
    <>
      <Menu anchorEl={anchor} open={!!anchor} onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 1, width: 'calc(296px + (1rem - 16px) * 12)', maxWidth: 'calc(100vw - 24px)', borderRadius: R.card, p: 1,
          border: '1px solid color-mix(in srgb, var(--mui-palette-text-primary) 8%, transparent)',
          boxShadow: 'var(--glass-edge), 0 10px 36px rgba(0,0,0,.18)' } } }}>
        {me && (
          <Box {...press(() => { close(); window.dispatchEvent(new CustomEvent('open-plan')); })} role="menuitem" data-t="menu-tu-plan"
            sx={{ mx: 0.5, mt: 0.25, mb: 1, p: 1.5, borderRadius: R.box, cursor: 'pointer',
              border: '1px solid var(--hair)', bgcolor: 'var(--seg-chip)',
              display: 'flex', alignItems: 'center', gap: 1.5,
              transition: 'background-color .15s ease, transform .15s ease',
              '&:hover': { borderColor: brandTint(38) }, '&:active': { transform: 'scale(0.985)' } }}>
            <Box sx={{ width: fs(38), height: fs(38), borderRadius: '50%', display: 'grid', placeItems: 'center',
              bgcolor: BRAND, color: '#FFFFFF', fontWeight: 400, fontSize: 14, flexShrink: 0 }}>
              {initial}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography sx={{ fontWeight: 400, fontSize: 14, lineHeight: 1.2 }} noWrap>{me.name || 'Tu cuenta'}</Typography>
                <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: R.tag, fontSize: 12, fontWeight: 400,
                  bgcolor: me.entitled || me.plan === 'comp' ? BRAND : 'color-mix(in srgb, var(--mui-palette-text-primary) 10%, transparent)',
                  color: me.entitled || me.plan === 'comp' ? '#FFFFFF' : 'text.secondary', flexShrink: 0 }}>
                  {planBadge}
                </Box>
              </Stack>
              <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 0.25, overflowWrap: 'anywhere' }}>{me.email}</Typography>
            </Box>
          </Box>
        )}

        {/* Selector compacto de tema en una sola fila */}
        <Box sx={{ mx: 0.5, mb: 1, p: 0.5, borderRadius: R.seg, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0.5,
          bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)' }}>
          {opts.map((o) => {
            const sel = o.v === activeMode;
            return (
              <Box key={o.v} component="button" type="button" role="menuitemradio" aria-checked={sel} onClick={() => { haptic('tap'); setMode(o.v); }}
                sx={{ py: 0.75, px: 1, border: 0, borderRadius: R.chip, cursor: 'pointer', font: 'inherit',
                  fontSize: fsMax(13, 4.2), fontWeight: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5,
                  color: sel ? BRAND_INK : 'text.secondary', bgcolor: sel ? 'var(--seg-chip)' : 'transparent',
                  boxShadow: sel ? 'var(--chip-edge)' : 'none', transition: 'all .18s ease' }}>
                {o.icon}{o.label}
              </Box>
            );
          })}
        </Box>

        {onSync && (
          <MenuItem data-t="menu-actualizar" sx={itemSx} onClick={() => { close(); onSync(); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><RefreshRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Actualizar datos" secondary={status}
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
          </MenuItem>
        )}
        <MenuItem data-t="menu-resumen" sx={itemSx} onClick={() => { close(); window.dispatchEvent(new Event('open-brief')); }}>
          <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><AutoAwesomeOutlined fontSize="small" /></Box></ListItemIcon>
          <ListItemText primary="Resumen del día" secondary="Cómo vas hoy y lo que has hecho"
            slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
        </MenuItem>
        <MenuItem data-t="novedades" sx={itemSx} onClick={() => { close(); window.dispatchEvent(new Event('open-whatsnew')); }}>
          <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><NewReleasesOutlined fontSize="small" /></Box></ListItemIcon>
          <ListItemText primary="Novedades" secondary="Últimas mejoras añadidas"
            slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
        </MenuItem>
        {showInstall && (
          <MenuItem sx={itemSx} onClick={async () => { close(); if (canPromptInstall()) await promptInstall(); else setIosHelp(true); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><InstallMobileRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Instalar la app" secondary="Icono en tu pantalla de inicio"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
          </MenuItem>
        )}
        {remote && vapid && (
          <MenuItem role="menuitemcheckbox" aria-checked={pushActive} sx={itemSx} onClick={async () => {
            close();
            try {
              if (pushActive) { await disablePush(); onPushOff(); onInfo('Avisos apagados en este dispositivo. Puedes volver a encenderlos aquí.'); return; }
              const res = await enablePushResult(vapid);
              if (res.needsIosInstall) { setIosHelp(true); return; }
              if (res.ok) onPushActivated();
              onInfo(res.message);
            } catch {
              onInfo('No se ha podido cambiar. Inténtalo de nuevo.');
            }
          }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}>
              <Box sx={pushActive ? iconBoxSx : iconBoxSx}>
                <NotificationsActiveOutlined fontSize="small" />
              </Box>
            </ListItemIcon>
            <ListItemText primary="Avisos de la mañana"
              secondary="Resumen y sesión a las 7:30"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
            <Toggle on={pushActive} />
          </MenuItem>
        )}

        {asks && me?.entitled && (
          <MenuItem data-t="menu-preguntas" role="menuitemcheckbox" aria-checked={!asks.off} sx={itemSx} onClick={() => setAsk({ off: !asks.off })}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><ChatBubbleOutlineRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Preguntas de tu coach" secondary="Te escribe si nota algo, una al día como mucho"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
            <Toggle on={!asks.off} />
          </MenuItem>
        )}
        {asks && me?.entitled && !asks.off && pushActive && (
          <MenuItem data-t="menu-avisos-cuidado" role="menuitemcheckbox" aria-checked={asks.push === true} sx={itemSx} onClick={() => setAsk({ push: asks.push !== true })}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><EditNotificationsOutlined fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Y también en el móvil" secondary="Un aviso si has dormido mal o algo no va bien. Nunca de noche"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
            <Toggle on={asks.push === true} />
          </MenuItem>
        )}

        <Divider sx={{ my: 1, mx: 1 }} />

        <MenuItem data-t="menu-tu-plan" sx={itemSx} onClick={() => { close(); window.dispatchEvent(new CustomEvent('open-plan')); }}>
          <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><WorkspacePremiumOutlined fontSize="small" /></Box></ListItemIcon>
          <ListItemText primary="Tu plan y suscripción" secondary={me?.plan === 'comp' ? 'Invitación: todo incluido' : me?.entitled ? 'Gestionar Runch Plus' : 'Gratis · ver Runch Plus'}
            slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
        </MenuItem>
        {me && me.source === 'google' && (
          <MenuItem sx={itemSx} onClick={() => { close(); onAccount('google'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><FavoriteBorderRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Google Health" secondary="Conexión de tus datos"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
          </MenuItem>
        )}
        {me && me.source !== 'google' && (
          <MenuItem sx={itemSx} onClick={() => { close(); onAccount('key'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><KeyOutlined fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Clave de Garmin" secondary="Conectar o renovar clave"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
          </MenuItem>
        )}
        {me?.role === 'owner' && (
          <MenuItem sx={itemSx} onClick={() => { close(); onAccount('admin'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><GroupAddOutlined fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Administración" secondary="Invitaciones, espera y uso"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } }, secondary: { sx: { fontSize: 13 } } }} />
          </MenuItem>
        )}

        {(remote || me?.role === 'friend') && <Divider sx={{ my: 1, mx: 1 }} />}

        {remote && (
          <MenuItem component="a" href="/auth/logout" sx={itemSx}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}><Box sx={iconBoxSx}><LogoutRounded fontSize="small" /></Box></ListItemIcon>
            <ListItemText primary="Cerrar sesión" slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400 } } }} />
          </MenuItem>
        )}
        {me?.role === 'friend' && (
          <MenuItem sx={{ ...itemSx, color: 'error.main' }} onClick={() => { close(); onAccount('delete'); }}>
            <ListItemIcon sx={{ minWidth: 'auto !important', mr: 1 }}>
              <Box sx={{ ...iconBoxSx, color: 'error.main' }}>
                <PersonRemoveOutlined fontSize="small" />
              </Box>
            </ListItemIcon>
            <ListItemText primary="Borrar mi cuenta" secondary="Elimina cuenta y datos"
              slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 400, color: 'error.main' } }, secondary: { sx: { fontSize: 13 } } }} />
          </MenuItem>
        )}
      </Menu>
      <IosPushHelpDialog open={iosHelp} onClose={() => setIosHelp(false)} />
    </>
  );
}
