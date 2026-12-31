// La ventana con el detalle de una sesión del plan.
import { useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { toDate, type Refs, type PlanSession } from './data';
import { dateFmt, dec1, distText, speedText } from './format';
import { inkOf, R, useResolvedMode } from './theme';
import { Rich } from './rich';
import { BRAND_INK, brandTint } from './brand/colors';
import { SESSION_TYPE, WorkoutView } from './sessionDetail';

export const STATUS_TEXT: Record<string, string> = {
  done: 'Hecho', partial: 'A medias', missed: 'No hecho', today: 'Hoy', upcoming: 'Próximo', rest: 'Descanso', moved: 'Movido',
};

export function SessionDialog({ s, refs, onClose, onRedo, onUndo, go, todayIso, extra }: {
  s: PlanSession | null; refs: Refs; onClose: () => void; todayIso: string;
  onRedo: (s: PlanSession) => Promise<void>; onUndo: () => Promise<void>; go: (k: string) => void; extra?: ReactNode;
}) {
  const mode = useResolvedMode();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!s) return null;
  const color = SESSION_TYPE[s.type][mode];
  const canRedo = s.type !== 'rest' && s.date !== todayIso && !s.moved_to && s.status !== 'done';
  const canRepeat = s.type !== 'rest' && s.date < todayIso && s.status === 'done';
  const isRedo = !!s.redo_from && s.date === todayIso;
  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); setConfirm(false); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : 'Algo ha fallado.'); } finally { setBusy(false); }
  };
  const statusColor = s.status === 'done' ? 'success.main' : s.status === 'partial' ? 'warning.main' : s.status === 'today' ? BRAND_INK : 'text.secondary';
  return (
    <Dialog open={!!s} onClose={onClose} fullWidth maxWidth="sm" scroll="paper" aria-labelledby="session-title"
      slotProps={{ paper: { sx: { borderRadius: R.dialog, m: { xs: 1, sm: 2 }, width: { xs: 'calc(100% - 16px)', sm: undefined }, maxHeight: 'calc(100% - 24px)' } } }}>
      <Box sx={{ p: { xs: 2, sm: 3 }, overflowY: 'auto' }}>
        <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary">
              {dateFmt(toDate(s.date), { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^\w/, (c) => c.toUpperCase())}
              {' · '}<Box component="span" sx={{ color: statusColor, fontWeight: 600, textTransform: 'none' }}>
                {s.status === 'moved' && s.moved_to ? `Pasado al ${dateFmt(toDate(s.moved_to), { weekday: 'long', day: 'numeric' })}` : STATUS_TEXT[s.status]}
              </Box>
            </Typography>
            <Typography id="session-title" component="h2" sx={{ fontSize: 20, fontWeight: 600, lineHeight: 1.25, mt: 0.25 }}>{s.title}</Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 1, flexWrap: 'wrap', rowGap: 0.5 }}>
              <Box sx={{ px: 1, py: 0.25, borderRadius: R.tag, fontSize: 13, fontWeight: 600, color: inkOf(color, mode), bgcolor: alpha(color, 0.14) }}>{SESSION_TYPE[s.type].label}</Box>
              <Typography variant="body2" color="text.secondary">
                {[s.distance_km ? `${dec1(s.distance_km)} km` : null, s.duration_min ? `${s.duration_min} min` : null, s.target].filter(Boolean).join(' · ')}
              </Typography>
            </Stack>
            {isRedo && <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: BRAND_INK, fontWeight: 600 }}>
              Retomado del {dateFmt(toDate(s.redo_from!), { weekday: 'long', day: 'numeric' })}</Typography>}
          </Box>
          <IconButton onClick={onClose} aria-label="Cerrar" sx={{ mt: -0.5, mr: -0.5 }}><CloseRounded /></IconButton>
        </Stack>

        {s.description && <Typography variant="body2" sx={{ mt: 2, color: 'text.secondary', '& b': { color: 'text.primary' } }}><Rich>{s.description}</Rich></Typography>}
        <WorkoutView s={s} refs={refs} />
        {extra}

        {s.actual && (
          <Box sx={{ mt: 2, p: 2, borderRadius: R.box, bgcolor: alpha(mode === 'dark' ? '#6DD58C' : '#146C2E', 0.08) }}>
            <Typography variant="overline" sx={{ color: 'success.main' }}>Lo que hiciste</Typography>
            <Typography sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
              {[distText(s.actual.group ?? '', s.actual.km), `${s.actual.min} min`, s.actual.pace ? speedText({ group: s.actual.group ?? 'Correr', pace: s.actual.pace, km: s.actual.km }) : null, s.actual.hr ? `${s.actual.hr} lpm` : null].filter(Boolean).join(' · ')}
            </Typography>
            <Button size="small" endIcon={<OpenInNewRounded />} onClick={() => { onClose(); go(`act-${s.actual!.id}`); }} sx={{ mt: 0.5, ml: -1 }}>Ver la actividad</Button>
          </Box>
        )}

        {err && <Typography color="error" variant="body2" sx={{ mt: 2 }}>{err}</Typography>}
        {(canRedo || canRepeat) && (
          confirm ? (
            <Box sx={{ mt: 2.5, p: 2, borderRadius: R.box, bgcolor: brandTint(8, BRAND_INK) }}>
              <Typography variant="body2">Este entreno pasa a <b>hoy</b> y sustituye lo que tenías previsto hoy del mismo tipo. Si no lo haces, puedes deshacerlo.</Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                <Button onClick={() => setConfirm(false)} sx={{ flex: 1 }}>Cancelar</Button>
                <Button variant="contained" disableElevation disabled={busy} onClick={() => act(() => onRedo(s))}
                  sx={{ flex: 2 }}>{busy ? 'Guardando…' : 'Sí, lo hago hoy'}</Button>
              </Stack>
            </Box>
          ) : (
            <Button fullWidth variant="contained" disableElevation startIcon={<ReplayRounded />} onClick={() => setConfirm(true)}
              sx={{ mt: 2.5, py: 1.5 }}>
              {canRepeat ? 'Repetirlo hoy' : 'Hacerlo hoy'}
            </Button>
          )
        )}
        {isRedo && (
          <Button fullWidth variant="outlined" startIcon={<UndoRounded />} disabled={busy} onClick={() => act(onUndo)} sx={{ mt: 2, py: 1 }}>
            Deshacer: volver a lo previsto hoy
          </Button>
        )}
      </Box>
    </Dialog>
  );
}
