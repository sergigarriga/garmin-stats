import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CloseRounded from '@mui/icons-material/CloseRounded';
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined';
import { enablePushResult, isIos, isStandalone, pushSupported } from './pwa';
import { BRAND, BRAND_DARK, BRAND_INK, brandTint } from './brand/colors';
import { haptic } from './haptics';

const NUDGE_KEY = 'gs-push-nudge';
const DAY_MS = 86_400_000;

interface NudgeState {
  until: number;
  count: number;
}

function readNudge(): NudgeState {
  try {
    const raw = localStorage.getItem(NUDGE_KEY);
    if (!raw) return { until: 0, count: 0 };
    const parsed = JSON.parse(raw) as Partial<NudgeState>;
    return { until: Number(parsed.until ?? 0), count: Number(parsed.count ?? 0) };
  } catch {
    return { until: 0, count: 0 };
  }
}

function snoozeNudge(): void {
  const prev = readNudge();
  const count = prev.count + 1;
  // Sale de vez en cuando sin resultar pesado: 4 días, luego 10 y después cada 21 días.
  const days = count === 1 ? 4 : count === 2 ? 10 : 21;
  try {
    localStorage.setItem(NUDGE_KEY, JSON.stringify({ until: Date.now() + days * DAY_MS, count }));
  } catch { /* sin almacenamiento */ }
}

export function IosPushHelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} slotProps={{ paper: { sx: { borderRadius: '28px', p: 1, maxWidth: 420 } } }}>
      <DialogTitle sx={{ fontWeight: 600 }}>Recibir avisos en iPhone</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          En iPhone, Apple solo permite avisos matutinos cuando la app está añadida a la pantalla de inicio:
        </Typography>
        <Typography component="ol" variant="body2" sx={{ pl: 2.5, m: 0, '& li': { mb: 1, lineHeight: 1.45 } }}>
          <li>Abre esta web en <b>Safari</b>.</li>
          <li>Pulsa el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba).</li>
          <li>Elige <b>Añadir a pantalla de inicio</b> y pulsa <b>Añadir</b>.</li>
          <li>Abre <b>Runch</b> desde su icono y pulsa <b>Activar avisos</b>.</li>
        </Typography>
        <Button onClick={onClose} fullWidth sx={{ mt: 2.5, borderRadius: 999 }} variant="contained" disableElevation>
          Entendido
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function MorningPushCard({
  vapid,
  onActivated,
  onInfo,
}: {
  vapid: string;
  onActivated: () => void;
  onInfo: (msg: string) => void;
}) {
  const [dismissed, setDismissed] = useState(() => Date.now() < readNudge().until);
  const [busy, setBusy] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);

  const denied = typeof Notification !== 'undefined' && Notification.permission === 'denied';
  const iosNeedsInstall = isIos() && !isStandalone();
  const canOffer = pushSupported() || iosNeedsInstall;

  if (dismissed || denied || !canOffer) {
    return <IosPushHelpDialog open={iosHelp} onClose={() => setIosHelp(false)} />;
  }

  const dismiss = () => {
    haptic('tap');
    snoozeNudge();
    setDismissed(true);
  };

  const activate = async () => {
    haptic('tap');
    if (iosNeedsInstall) {
      setIosHelp(true);
      return;
    }
    setBusy(true);
    try {
      const res = await enablePushResult(vapid);
      if (res.needsIosInstall) {
        setIosHelp(true);
      } else if (res.ok) {
        haptic('success');
        onActivated();
        onInfo(res.message);
      } else {
        onInfo(res.message);
        if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
          setDismissed(true);
        }
      }
    } catch {
      onInfo('No se pudo activar ahora. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Box sx={{
        mb: 2.5, p: { xs: 1.75, sm: 2 }, borderRadius: '22px',
        background: `linear-gradient(135deg, ${brandTint(12)} 0%, ${brandTint(4)} 100%)`,
        border: '1px solid', borderColor: brandTint(22),
        display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 1.5,
        animation: 'gsFadeSlide .32s cubic-bezier(.22,1,.36,1)',
        '@keyframes gsFadeSlide': { from: { opacity: 0, transform: 'translateY(-6px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      }}>
        <Box sx={{
          width: 40, height: 40, borderRadius: '14px', display: 'grid', placeItems: 'center', flexShrink: 0,
          bgcolor: brandTint(18), color: BRAND_INK, mt: { xs: 0.25, sm: 0 },
        }}>
          <NotificationsActiveOutlined sx={{ fontSize: 21 }} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.25 }}>
            ¿Te mandamos el resumen a las 7:30?
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: 13, lineHeight: 1.4, mt: 0.35 }}>
            Un aviso breve cada mañana con tu preparación y la sesión del día, sin ruido el resto del día.
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button size="small" variant="contained" disableElevation disabled={busy} onClick={activate}
              sx={{ borderRadius: 999, px: 2, py: 0.55, fontSize: 13, fontWeight: 600, textTransform: 'none',
                bgcolor: BRAND, color: '#FFFFFF', '&:hover': { bgcolor: BRAND_DARK } }}>
              {busy ? 'Activando…' : iosNeedsInstall ? 'Ver cómo en iPhone' : 'Activar avisos'}
            </Button>
            <Button size="small" color="inherit" onClick={dismiss}
              sx={{ borderRadius: 999, px: 1.5, py: 0.55, fontSize: 12.5, color: 'text.secondary', textTransform: 'none' }}>
              Ahora no
            </Button>
          </Stack>
        </Box>
        <IconButton size="small" aria-label="Cerrar recordatorio" onClick={dismiss}
          sx={{ color: 'text.secondary', mt: -0.5, mr: -0.5 }}>
          <CloseRounded fontSize="small" />
        </IconButton>
      </Box>
      <IosPushHelpDialog open={iosHelp} onClose={() => { setIosHelp(false); snoozeNudge(); setDismissed(true); }} />
    </>
  );
}
