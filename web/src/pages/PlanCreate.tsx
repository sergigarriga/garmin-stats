// El formulario para crear el plan (también en la bienvenida).
import LocalFireDepartmentRounded from '@mui/icons-material/LocalFireDepartmentRounded';
import { useState } from 'react';
import { haptic } from '../haptics';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import { isoLocal, type CoachView } from '../data';
import { useCat } from '../theme';
import { Seg } from '../liquid';
import { CARD_SX, IconBubble } from '../ui';
import { TRI_GOALS, online, api, settle } from './PlanPage';

export const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const GOALS = ['5 km', '10 km', 'Media maratón', 'Maratón'];
// ------------------------------------------------------------------ crear
/** Formulario del objetivo. En la página del plan lo crea; en el onboarding (onSubmit) solo lo guarda. */
export function CreateForm({ onDone, onSubmit, submitLabel, onSkip }: {
  onDone?: (v: CoachView) => void; onSubmit?: (body: Record<string, unknown>) => Promise<void>; submitLabel?: string; onSkip?: () => void;
}) {
  const [goal, setGoal] = useState('Media maratón');
  const [date, setDate] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 7 * 16); return isoLocal(d); });
  const [goalTime, setGoalTime] = useState('');
  // Los mismos límites que pone el servidor (coach.create): así se ve antes de esperar al plan
  const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return isoLocal(d); };
  const dateMin = inDays(14), dateMax = inDays(210), dateOk = date >= dateMin && date <= dateMax;
  const [days, setDays] = useState(4);
  const [longDay, setLongDay] = useState('domingo');
  const [notes, setNotes] = useState('');
  const [gymDays, setGymDays] = useState(0);
  const [ambition, setAmbition] = useState<'realista' | 'exigente'>('realista');
  const [bodyGoal, setBodyGoal] = useState('');
  const [include, setInclude] = useState<string[]>([]);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tri = TRI_GOALS.find((t) => t.name === goal);
  // Al pasar de carrera a triatlón (o al revés) cambia lo razonable: más días de entreno y el objetivo por defecto
  const pickKind = (k: string | null) => {
    if (!k || (k === 'tri') === !!tri) return;
    setGoal(k === 'tri' ? 'Triatlón olímpico' : 'Media maratón');
    setDays(k === 'tri' ? 6 : 4);
    setGoalTime('');
    if (k === 'tri') setInclude((v) => v.filter((x) => x !== 'Natación' && x !== 'Bici'));
  };
  const cat = useCat();
  const submit = async () => {
    setBusy(true); setErr(null);
    const rules = [include.length ? `Incluir en la semana: ${include.join(', ')}.` : '', avoid.length ? `Evitar: ${avoid.join(', ')}.` : '']
      .filter(Boolean).join(' ');
    const body = { goal, date, goalTime, daysPerWeek: days, longRunDay: longDay, notes: [rules, notes].filter(Boolean).join(' '), gymDays, bodyGoal, ambition };
    try { if (onSubmit) await onSubmit(body); else onDone?.(await settle(await api('./api/plan/create', body))); haptic('success'); }
    catch (e) { setErr((e as Error).message); haptic('warning'); } finally { setBusy(false); }
  };
  return (
    <Card sx={{ ...CARD_SX, maxWidth: 720 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2.5 }}>
        <IconBubble color={cat('energy')} size={44}><AutoAwesomeRounded /></IconBubble>
        <Box>
          <Typography variant="h6">Crea tu plan con IA</Typography>
          <Typography variant="body2" color="text.secondary">Se adapta a tu forma real y se reajusta cada lunes según lo que hagas.</Typography>
        </Box>
      </Stack>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Objetivo</Typography>
          <Seg fullWidth value={tri ? 'tri' : 'run'} onChange={(_, v) => pickKind(v)} size="small" data-new="tri-plan"
            sx={{ mb: 1.5 }}>
            <ToggleButton value="run">Carrera a pie</ToggleButton>
            <ToggleButton value="tri">Triatlón</ToggleButton>
          </Seg>
          <ToggleButtonGroup exclusive value={goal} onChange={(_, v) => v && setGoal(v)} size="small">
            {tri ? TRI_GOALS.map((g) => <ToggleButton key={g.name} value={g.name}>{g.label}</ToggleButton>)
              : GOALS.map((g) => <ToggleButton key={g} value={g}>{g}</ToggleButton>)}
          </ToggleButtonGroup>
          {tri && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Nado, bici y carrera: {tri.what}</Typography>}
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label="Fecha de la carrera" type="date" value={date} onChange={(e) => setDate(e.target.value)} fullWidth
            error={!dateOk} helperText={dateOk ? undefined : 'Elige una fecha entre 2 y 30 semanas desde hoy.'}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: dateMin, max: dateMax } }} />
          <TextField label="Tiempo objetivo (opcional)" placeholder={tri?.time ?? '1:45:00'} helperText={tri ? 'Total, con las transiciones' : undefined} value={goalTime} onChange={(e) => setGoalTime(e.target.value)} fullWidth />
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Días por semana</Typography>
            <ToggleButtonGroup exclusive value={days} onChange={(_, v) => v && setDays(v)} size="small"
              sx={{ '& .MuiToggleButton-root': { minWidth: 44 } }}>
              {(tri ? [4, 5, 6, 7] : [3, 4, 5, 6]).map((d) => <ToggleButton key={d} value={d}>{d}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
          <TextField select label={tri ? 'Día de la sesión más larga' : 'Día de la tirada larga'} value={longDay} onChange={(e) => setLongDay(e.target.value)} sx={{ flex: 1 }}>
            {DAYS.map((d) => <MenuItem key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</MenuItem>)}
          </TextField>
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Días de gimnasio</Typography>
            <ToggleButtonGroup exclusive value={gymDays} onChange={(_, v) => v !== null && setGymDays(v)} size="small"
              sx={{ '& .MuiToggleButton-root': { minWidth: 44 } }}>
              {[0, 1, 2, 3, 4].map((d) => <ToggleButton key={d} value={d}>{d}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
          <TextField label="Objetivo de físico (opcional)" placeholder="Ganar definición, más fuerza…" value={bodyGoal}
            onChange={(e) => setBodyGoal(e.target.value)} sx={{ flex: 1 }} />
        </Stack>
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Nivel</Typography>
          <ToggleButtonGroup exclusive value={ambition} onChange={(_, v) => v && setAmbition(v)} size="small">
            <ToggleButton value="realista">Realista</ToggleButton>
            <ToggleButton value="exigente"><LocalFireDepartmentRounded sx={{ fontSize: 16, mr: 0.5 }} />Exigente: quiero un reto</ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Reglas a tu medida</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Marca lo que quieres ver en tu semana. Puedes combinar varias cosas.</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Quiero incluir</Typography>
          <ToggleButtonGroup value={include} onChange={(_, v) => setInclude(v)} size="small"
            sx={{ mb: 2 }}>
            {['Natación', 'Bici', 'Cinta', 'Gimnasio (fuerza)', 'Yoga o movilidad', 'Caminar'].filter((o) => !tri || (o !== 'Natación' && o !== 'Bici')).map((o) => <ToggleButton key={o} value={o}>{o}</ToggleButton>)}
          </ToggleButtonGroup>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Quiero evitar</Typography>
          <ToggleButtonGroup value={avoid} onChange={(_, v) => setAvoid(v)} size="small">
            {['Cuestas', 'Series', 'Correr días seguidos', 'Madrugar'].map((o) => <ToggleButton key={o} value={o}>{o}</ToggleButton>)}
          </ToggleButtonGroup>
        </Box>
        <TextField label="Otras reglas o molestias (opcional)" placeholder={tri ? 'Ej.: piscina solo lunes y jueves, rodillo entre semana, bici larga el sábado…' : 'Ej.: nado 2 días, sin cuestas hasta junio, no puedo los martes…'} value={notes}
          onChange={(e) => setNotes(e.target.value)} multiline minRows={2} />
        {err && <Alert severity="error">{err}</Alert>}
        {!online && <Alert severity="info">Para crear el plan abre la web desde http://localhost:8765.</Alert>}
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
          <Button variant="contained" size="large" disabled={busy || !online || !dateOk} onClick={submit}
            sx={{ px: 3, boxShadow: 'none' }}
            startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeRounded />}>
            {busy ? (onSubmit ? 'Guardando…' : 'Diseñando tu plan… (1-3 min)') : (submitLabel ?? 'Crear plan')}
          </Button>
          {onSkip && <Button onClick={onSkip} disabled={busy}>Ahora no</Button>}
        </Stack>
      </Stack>
    </Card>
  );
}
