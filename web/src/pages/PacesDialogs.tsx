// Las ventanas de Ritmos: tu marca reciente y el test de natación.
import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { call } from '../api';
import { isoLocal, refreshData } from '../data';
import { DIALOG, online } from './pacesParts';

/** "1:35:40", "45:10" o "7:05" → segundos (null si no se entiende). */
export function parseTime(t: string): number | null {
  const p = t.trim().replace(/[.,']/g, ':').split(':').filter(Boolean).map(Number);
  if (!p.length || p.some((x) => !Number.isFinite(x) || x < 0)) return null;
  if (p.length === 1) return p[0] * 60;
  if (p.length === 2) return p[1] < 60 ? p[0] * 60 + p[1] : null;
  if (p.length === 3) return p[1] < 60 && p[2] < 60 ? p[0] * 3600 + p[1] * 60 + p[2] : null;
  return null;
}

// ------------------------------------------------------------------ marca para los ritmos
export const DISTANCES = [
  { label: '5 km', m: 5000 }, { label: '10 km', m: 10000 }, { label: 'Media maratón', m: 21097.5 }, { label: 'Maratón', m: 42195 },
  { label: 'Otra (km)', m: 0 },
];

export function RaceDialog({ open, onClose, hasTest }: { open: boolean; onClose: () => void; hasTest: boolean }) {
  const [dist, setDist] = useState(10000);
  const [other, setOther] = useState('');
  const [time, setTime] = useState('');
  const [date, setDate] = useState(isoLocal(new Date()));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) setErr(null); }, [open]);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    try { await call('./api/settings/race', body); refreshData(); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const save = () => {
    const meters = dist || Number(other.replace(',', '.')) * 1000;
    const secs = parseTime(time);
    if (!meters) { setErr('Indica la distancia.'); return; }
    if (!secs) { setErr('Escribe el tiempo como 45:10 o 1:35:40.'); return; }
    send({ distance_m: meters, time_s: secs, date });
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth slotProps={DIALOG}>
      <DialogTitle sx={{ pb: 1 }}>Tu marca reciente</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          Una carrera o un test a tope de los últimos meses. Con ella se calculan tus ritmos de entreno, y el plan los usa al momento.
        </Typography>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5}>
            <TextField select label="Distancia" value={dist} onChange={(e) => setDist(Number(e.target.value))} sx={{ flex: 1 }}>
              {DISTANCES.map((d) => <MenuItem key={d.label} value={d.m}>{d.label}</MenuItem>)}
            </TextField>
            {dist === 0 && <TextField label="Km" value={other} onChange={(e) => setOther(e.target.value)} sx={{ width: 96 }} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />}
          </Stack>
          <TextField label="Tiempo" placeholder="45:10 o 1:35:40" value={time} onChange={(e) => setTime(e.target.value)} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          <TextField label="Fecha" type="date" value={date} onChange={(e) => setDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          {err && <Alert severity="error">{err}</Alert>}
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {hasTest && <Button color="error" disabled={busy} onClick={() => send({ clear: true })} sx={{ mr: 'auto' }}>Quitar mi marca</Button>}
            <Button onClick={onClose}>Cancelar</Button>
            <Button variant="contained" disableElevation disabled={busy || !online} onClick={save}>{busy ? 'Guardando…' : 'Guardar'}</Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

export function SwimTestDialog({ open, onClose, hasTest, pool }: { open: boolean; onClose: () => void; hasTest: boolean; pool: number }) {
  const [t400, setT400] = useState('');
  const [t200, setT200] = useState('');
  const [poolM, setPoolM] = useState(pool === 50 ? 50 : pool < 24 ? 22.86 : 25);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) setErr(null); }, [open]);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    try { await call('./api/settings/swim', body); refreshData(); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const save = () => {
    const a = parseTime(t400), b = parseTime(t200);
    if (!a || !b) { setErr('Escribe los tiempos como 7:05 y 3:20.'); return; }
    send({ t400_s: a, t200_s: b, pool_m: poolM });
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth slotProps={DIALOG}>
      <DialogTitle sx={{ pb: 1 }}>Test de natación (CSS)</DialogTitle>
      <DialogContent>
        <Typography component="ol" color="text.secondary" sx={{ pl: 2.5, mt: 0, mb: 2, '& li': { mb: 0.5 } }}>
          <li>Calienta 10-15 minutos.</li>
          <li>Nada <b>400 m a tope</b> (crol) y apunta el tiempo.</li>
          <li>Descansa 5-10 minutos nadando suave.</li>
          <li>Nada <b>200 m a tope</b> y apunta el tiempo.</li>
        </Typography>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5}>
            <TextField label="400 m" placeholder="7:05" value={t400} onChange={(e) => setT400(e.target.value)} sx={{ flex: 1 }} />
            <TextField label="200 m" placeholder="3:20" value={t200} onChange={(e) => setT200(e.target.value)} sx={{ flex: 1 }} />
          </Stack>
          <TextField select label="Piscina" value={poolM} onChange={(e) => setPoolM(Number(e.target.value))}>
            <MenuItem value={25}>25 m</MenuItem><MenuItem value={50}>50 m</MenuItem><MenuItem value={22.86}>25 yardas</MenuItem>
          </TextField>
          {err && <Alert severity="error">{err}</Alert>}
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {hasTest && <Button color="error" disabled={busy} onClick={() => send({ clear: true })} sx={{ mr: 'auto' }}>Quitar el test</Button>}
            <Button onClick={onClose}>Cancelar</Button>
            <Button variant="contained" disableElevation disabled={busy || !online} onClick={save}>{busy ? 'Guardando…' : 'Guardar'}</Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
