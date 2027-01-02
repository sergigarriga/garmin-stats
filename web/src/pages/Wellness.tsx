import { lazy, Suspense, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import SentimentVeryDissatisfiedRounded from '@mui/icons-material/SentimentVeryDissatisfiedRounded';
import SentimentDissatisfiedRounded from '@mui/icons-material/SentimentDissatisfiedRounded';
import SentimentNeutralRounded from '@mui/icons-material/SentimentNeutralRounded';
import SentimentSatisfiedRounded from '@mui/icons-material/SentimentSatisfiedRounded';
import SentimentVerySatisfiedRounded from '@mui/icons-material/SentimentVerySatisfiedRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import { call } from '../api';
import { isoLocal, refreshData, toDate, type GarminData, type Injury, type Wellness } from '../data';
import { dateShort } from '../format';
import { CARD_SX } from '../ui';
import { pillGroup, SEVERITY } from './wellnessParts';

const online = window.location.protocol.startsWith('http');
const MOOD = [
  { v: 1, label: 'Muy mal', icon: <SentimentVeryDissatisfiedRounded /> },
  { v: 2, label: 'Mal', icon: <SentimentDissatisfiedRounded /> },
  { v: 3, label: 'Normal', icon: <SentimentNeutralRounded /> },
  { v: 4, label: 'Bien', icon: <SentimentSatisfiedRounded /> },
  { v: 5, label: 'Genial', icon: <SentimentVerySatisfiedRounded /> },
];
const SORE = ['Nada', 'Leves', 'Moderadas', 'Fuertes', 'Muy fuertes'];
// Los campos de texto y la ventana de molestias pesan más que toda la tarjeta: se bajan al usarlos.
const InjuryDialog = lazy(() => import('./injury'));
const NoteField = lazy(() => import('./injury').then((m) => ({ default: m.NoteField })));
const sevColor = (n: number) => (n >= 4 ? 'error' : n >= 3 ? 'warning' : 'default') as 'error' | 'warning' | 'default';


/** Tarjeta de la portada: cómo te encuentras hoy (ánimo y agujetas) y tus molestias. El coach lo tiene en cuenta. */
export function CheckIn({ data }: { data: GarminData }) {
  const w: Wellness = data.wellness ?? { recent: [], injuries: [] };
  const todayIso = isoLocal(new Date());
  const saved = w.today?.d === todayIso ? w.today : null;
  const [mood, setMood] = useState<number | null>(saved?.mood ?? null);
  const [sore, setSore] = useState<number | null>(saved?.soreness ?? null);
  const [note, setNote] = useState(saved?.note ?? '');
  const [showNote, setShowNote] = useState(!!saved?.note);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [injDialog, setInjDialog] = useState<Injury | 'new' | null>(null);
  const [injUsed, setInjUsed] = useState(false);  // ya se ha abierto alguna vez: sigue puesta para que se cierre con su animación
  // "Molestia" desde los atajos de la portada: abre el diálogo de molestia nueva
  useEffect(() => {
    const on = () => setInjDialog('new');
    window.addEventListener('injury-add', on);
    return () => window.removeEventListener('injury-add', on);
  }, []);
  useEffect(() => { setMood(saved?.mood ?? null); setSore(saved?.soreness ?? null); setNote(saved?.note ?? ''); },
    [saved?.mood, saved?.soreness, saved?.note]);  // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (m: number | null, s: number | null, n: string) => {
    setBusy(true); setMsg(null);
    try {
      await call('./api/wellness', { mood: m, soreness: s, note: n });
      setMsg({ ok: true, text: 'Guardado. Tu coach lo tendrá en cuenta.' });
      refreshData();
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  };
  const active = w.injuries.filter((i) => !i.end);
  const healed = w.injuries.filter((i) => i.end);

  return (
    <Card data-new="checkin" sx={{ ...CARD_SX, mb: 3 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2.5 }}>
        <Typography variant="h6" component="h2">¿Cómo te encuentras hoy?</Typography>
        {busy && <CircularProgress size={18} />}
      </Stack>
      {!online && <Alert severity="info" sx={{ mb: 2 }}>Para guardarlo abre la web desde internet.</Alert>}
      <Stack spacing={3}>
        <Box>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>Ánimo{mood != null && <Box component="span" sx={{ display: { sm: 'none' }, color: 'text.primary' }}>{`: ${MOOD.find((o) => o.v === mood)?.label.toLowerCase() ?? ''}`}</Box>}</Typography>
          <ToggleButtonGroup exclusive size="small" value={mood} disabled={!online || busy} sx={{ ...pillGroup, display: 'grid', gridTemplateColumns: { xs: 'repeat(5, minmax(0, 1fr))', sm: 'repeat(5, auto)' }, justifyContent: 'start', maxWidth: { xs: 340, sm: 'none' } }}
            onChange={(_, v) => { const m = v ?? null; setMood(m); save(m, sore, note); }}>
            {MOOD.map((o) => (
              <ToggleButton key={o.v} value={o.v} aria-label={o.label}>
                {o.icon}<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{o.label}</Box>
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
        <Box>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>Agujetas o cansancio muscular</Typography>
          <ToggleButtonGroup exclusive size="small" value={sore} disabled={!online || busy} sx={pillGroup}
            onChange={(_, v) => { const s = v ?? null; setSore(s); save(mood, s, note); }}>
            {SORE.map((l, i) => <ToggleButton key={l} value={i + 1}>{l}</ToggleButton>)}
          </ToggleButtonGroup>
        </Box>
        {showNote ? (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
            <Suspense fallback={<Box sx={{ height: 40, width: '100%' }} />}><NoteField value={note} onChange={setNote} /></Suspense>
            <Button variant="outlined" disabled={!online || busy} onClick={() => save(mood, sore, note)} sx={{ flexShrink: 0 }}>Guardar nota</Button>
          </Stack>
        ) : (
          <Button size="small" startIcon={<EditNoteRounded />} onClick={() => setShowNote(true)} sx={{ alignSelf: 'flex-start', ml: -0.5 }}>Añadir una nota</Button>
        )}
        {msg && <Alert severity={msg.ok ? 'success' : 'error'} onClose={() => setMsg(null)}>{msg.text}</Alert>}
        <Box sx={{ pt: 2, borderTop: '1px solid var(--hair)' }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: active.length || healed.length ? 1 : 0, gap: 1 }}>
            <Typography variant="body2" color="textSecondary">Molestias y lesiones</Typography>
            <Button size="small" startIcon={<AddRounded />} disabled={!online} onClick={() => setInjDialog('new')} sx={{ flexShrink: 0 }}>Añadir</Button>
          </Stack>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {active.map((i) => (
              <Chip key={i.id} color={sevColor(i.severity)} variant={i.severity >= 3 ? 'filled' : 'outlined'} onClick={() => setInjDialog(i)}
                label={`${i.area} · ${SEVERITY[i.severity - 1].toLowerCase()} · desde el ${dateShort(toDate(i.start))}`} />
            ))}
            {healed.map((i) => (
              <Chip key={i.id} variant="outlined" onClick={() => setInjDialog(i)} sx={{ color: 'text.secondary' }}
                label={`${i.area} · recuperada el ${dateShort(toDate(i.end!))}`} />
            ))}
          </Stack>
        </Box>
      </Stack>
      {(injDialog || injUsed) && <Suspense fallback={null}><InjuryDialog value={injDialog} onClose={() => { setInjUsed(true); setInjDialog(null); }} /></Suspense>}
    </Card>
  );
}
