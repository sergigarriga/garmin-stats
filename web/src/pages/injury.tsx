// Ventana de una molestia o lesión y el campo de la nota del día (Wellness.tsx los pide al usarlos).
import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { call } from '../api';
import { isoLocal, refreshData, toDate, type Injury } from '../data';
import { dateShort } from '../format';
import { R } from '../theme';
import { pillGroup, SEVERITY } from './wellnessParts';

export function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextField size="small" fullWidth label="Nota (opcional)" placeholder="Dormí mal, mucho trabajo, piernas cargadas…"
      value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} />
  );
}

export default function InjuryDialog({ value, onClose }: { value: Injury | 'new' | null; onClose: () => void }) {
  const isNew = value === 'new';
  const inj = value && value !== 'new' ? value : null;
  const [area, setArea] = useState('');
  const [sev, setSev] = useState(2);
  const [start, setStart] = useState(isoLocal(new Date()));
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    setErr(null); setSure(false);
    setArea(inj?.area ?? ''); setSev(inj?.severity ?? 2); setStart(inj?.start ?? isoLocal(new Date())); setNotes(inj?.notes ?? '');
  }, [value]);  // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (body: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    try { await call('./api/injury', body); refreshData(); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!value} onClose={onClose} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)' } } }}>
      <DialogTitle sx={{ pb: 1 }}>{isNew ? 'Nueva molestia o lesión' : inj?.area}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {isNew && <TextField label="Zona" placeholder="Rodilla derecha, gemelo, espalda baja…" value={area} onChange={(e) => setArea(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 60 } }} autoFocus />}
          <Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Intensidad</Typography>
            <ToggleButtonGroup exclusive size="small" value={sev} onChange={(_, v) => v && setSev(v)} sx={pillGroup}>
              {SEVERITY.map((l, i) => <ToggleButton key={l} value={i + 1}>{l}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
          {isNew && <TextField label="Desde" type="date" value={start} onChange={(e) => setStart(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />}
          <TextField label="Notas (opcional)" placeholder="Cuándo duele, qué la empeora…" value={notes} onChange={(e) => setNotes(e.target.value)}
            multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />
          {inj?.end && <Alert severity="success">Recuperada el {dateShort(toDate(inj.end))}.</Alert>}
          {err && <Alert severity="error">{err}</Alert>}
          {sure && inj ? (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
              <Typography variant="body2" sx={{ mr: 'auto' }}>¿Borrarla del historial?</Typography>
              <Button onClick={() => setSure(false)}>Cancelar</Button>
              <Button variant="contained" color="error" disableElevation disabled={busy} onClick={() => act({ action: 'delete', id: inj.id })}>Borrar</Button>
            </Stack>
          ) : (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, justifyContent: 'flex-end' }}>
            {inj && <Button color="error" disabled={busy} onClick={() => setSure(true)} sx={{ mr: 'auto' }}>Borrar</Button>}
            {inj && !inj.end && <Button variant="outlined" color="success" disabled={busy} onClick={() => act({ action: 'close', id: inj.id })}>Ya estoy bien</Button>}
            {inj?.end && <Button variant="outlined" disabled={busy} onClick={() => act({ action: 'reopen', id: inj.id })}>Ha vuelto</Button>}
            <Button variant="contained" disableElevation disabled={busy || (isNew && !area.trim())}
              onClick={() => act(isNew ? { action: 'add', area, severity: sev, start, notes } : { action: 'update', id: inj!.id, severity: sev, notes })}>
              {busy ? 'Guardando…' : 'Guardar'}
            </Button>
          </Stack>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
