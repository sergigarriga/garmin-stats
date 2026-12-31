// Las ventanas de Plan: calendario, pasar los entrenos al reloj y confirmar.
import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { Tip as Tooltip } from '../later';
import Typography from '@mui/material/Typography';
import WatchRounded from '@mui/icons-material/WatchRounded';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';
import { type CoachView, type Refs, type PlanSession } from '../data';
import { call } from '../api';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import EventRepeatRounded from '@mui/icons-material/EventRepeatRounded';
import { R } from '../theme';
import { online, api } from './PlanPage';

/** Ventana "Calendario": enlace privado para ver el plan en Google Calendar, el iPhone u Outlook. */
export function CalendarDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [path, setPath] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!open || !online) return;
    setErr(null); setCopied(false);
    call<{ path: string | null }>('./api/calendar').then((r) => setPath(r.path)).catch((e) => setErr(e.message));
  }, [open]);
  const act = async (action: string) => {
    setBusy(true); setErr(null); setCopied(false);
    try { setPath((await call<{ path: string | null }>('./api/calendar', { action })).path); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const url = path ? `${window.location.origin}${path}` : null;
  const webcal = url?.replace(/^https?:/, 'webcal:');
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)' } } }}>
      <DialogTitle sx={{ pb: 1 }}>Tu plan en el calendario</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          Suscríbete una vez y cada sesión aparecerá en tu calendario con sus ritmos. Se actualiza sola cuando el coach reajusta el plan (los calendarios lo revisan cada pocas horas).
        </Typography>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        {path === undefined && !err && <CircularProgress size={22} />}
        {path === null && (
          <Button variant="contained" disableElevation disabled={busy} onClick={() => act('enable')} startIcon={<CalendarMonthOutlined />}>
            {busy ? 'Creando…' : 'Crear mi enlace'}
          </Button>
        )}
        {url && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField size="small" fullWidth value={url} slotProps={{ htmlInput: { readOnly: true, onFocus: (e: React.FocusEvent<HTMLInputElement>) => e.target.select() } }} />
              <Tooltip title={copied ? 'Copiado' : 'Copiar'}>
                <IconButton onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* sin portapapeles */ } }}><ContentCopyRounded /></IconButton>
              </Tooltip>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Button variant="contained" disableElevation href={webcal!}>Añadir en el iPhone o Mac</Button>
              <Button variant="outlined" target="_blank" rel="noopener"
                href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal!)}`}>Añadir a Google Calendar</Button>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Outlook: Agregar calendario → Suscribirse desde la web → pega el enlace. El enlace es privado: quien lo tenga ve tu plan con las notas del coach. Si lo compartes sin querer, cámbialo.
            </Typography>
            <Stack direction="row" spacing={1}>
              <Button size="small" disabled={busy} onClick={() => act('rotate')} startIcon={<EventRepeatRounded />}>Cambiar el enlace</Button>
              <Button size="small" color="error" disabled={busy} onClick={() => act('disable')}>Desactivar</Button>
            </Stack>
          </Stack>
        )}
        <Box sx={{ textAlign: 'right', mt: 1 }}><Button onClick={onClose}>Cerrar</Button></Box>
      </DialogContent>
    </Dialog>
  );
}

/** Ventana "Pasar al reloj": prepara los entrenos de la semana y explica cómo copiarlos. */
export function WatchDialog({ open, onClose, weekStart, sessions, onView, refs, tri }: {
  open: boolean; onClose: () => void; weekStart: string; sessions: PlanSession[]; onView: (v: CoachView) => void; refs: Refs; tri: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // La prueba de un triatlón lleva varios deportes: no se puede mandar como un entreno
  const runs = sessions.filter((x) => ['easy', 'long', 'tempo', 'intervals'].includes(x.type) || (x.type === 'race' && !tri));
  const bikes = sessions.filter((x) => x.type === 'bike');
  const other = sessions.filter((x) => x.type === 'swim' || x.type === 'brick').length;
  const gym = sessions.filter((x) => x.type === 'strength');
  const go = async () => {
    setBusy(true); setMsg(null);
    try {
      let list = sessions;
      if ([...runs, ...bikes].some((x) => !x.workout) || gym.some((x) => !x.strength)) {
        const v = await api('./api/plan/structure', { week: weekStart });
        onView(v);
        list = v.plan?.weeks.find((w) => w.start === weekStart)?.sessions ?? sessions;
      }
      const { downloadWeek } = await import('../workouts');  // pesa bastante: solo baja al pedir los archivos
      const n = downloadWeek(list, weekStart, refs);
      setMsg(n ? `Descargados ${n} entrenos. Ahora cópialos al reloj (pasos de abajo).` : 'Esta semana no tiene sesiones para el reloj.');
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2 } } }}>
      <DialogTitle sx={{ pb: 1 }}>Pasar los entrenos al reloj</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          {[runs.length || !(bikes.length || gym.length) ? `${runs.length} de carrera (calentamiento, series y ritmo o pulso objetivo)` : null,
            bikes.length ? `${bikes.length} de bici (bloques con vatios${refs?.ftp ? ` según tu FTP de ${refs.ftp} W` : ' o pulso'})` : null,
            gym.length ? `${gym.length} de gimnasio (ejercicios del catálogo de Garmin con series, repeticiones, peso y descansos)` : null].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1')}. El reloj te guiará paso a paso.
          {other > 0 && ' La natación y las transiciones van explicadas en cada sesión del plan, sin archivo.'}
        </Typography>
        <Button variant="contained" disableElevation onClick={go} disabled={busy || !online || runs.length + bikes.length + gym.length === 0}
          startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <WatchRounded />} sx={{ mb: 2 }}>
          {busy ? 'Preparando entrenos…' : 'Descargar entrenos de la semana'}
        </Button>
        {msg && <Alert severity="info" sx={{ mb: 2 }}>{msg}</Alert>}
        <Typography variant="subtitle2" sx={{ mb: 1 }}>Cómo pasarlos (desde el ordenador)</Typography>
        <Typography component="ol" sx={{ pl: 2.5, m: 0, '& li': { mb: 1 } }}>
          <li>Conecta el reloj al ordenador con su cable USB.</li>
          <li>Ábrelo como una unidad (aparece en el Explorador de archivos) y entra en <b>GARMIN → NewFiles</b>.</li>
          <li>Descomprime el .zip descargado y copia los archivos <b>.fit</b> en esa carpeta.</li>
          <li>Desconecta el reloj: los verás en <b>Entrenamiento → Entrenamientos</b>. Elige el del día y pulsa Iniciar.</li>
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          En el gimnasio, al acabar cada serie el reloj te pide confirmar repeticiones y peso: así el coach sabe cuánto subir. Puedes descargar desde el móvil, pero para copiarlos hace falta el ordenador.
        </Typography>
        <Box sx={{ textAlign: 'right', mt: 1 }}><Button onClick={onClose}>Cerrar</Button></Box>
      </DialogContent>
    </Dialog>
  );
}

export interface Ask { title: string; text: string; action: () => void; danger?: string }
/** «¿Seguro?» antes de reajustar o borrar el plan. */
export function ConfirmDialog({ ask, close }: { ask: Ask | null; close: () => void }) {
  return (
    <Dialog open={!!ask} onClose={() => close()} slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2, maxWidth: 420 } } }}>
      <DialogTitle sx={{ pb: 1 }}>{ask?.title}</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary">{ask?.text}</Typography>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', mt: 3 }}>
          <Button onClick={() => close()}>Cancelar</Button>
          <Button variant="contained" color={ask?.danger ? 'error' : 'primary'} disableElevation onClick={() => { const a = ask?.action; close(); a?.(); }}>{ask?.danger ?? 'Sí, reajustar'}</Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
