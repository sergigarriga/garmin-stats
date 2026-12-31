// Comida: apuntas lo que comes con una foto (o escribiéndolo) y la IA estima alimentos, gramos, calorías y macros.
// Se compara con lo que gastas según Garmin. Módulo opcional (apagado hasta activarlo), con "Ocultar calorías".
// La foto se reduce en el navegador (~1024 px, JPEG) y NO se guarda: la IA la analiza y solo quedan los datos.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { BarChart, LineChart } from '../later';
import AddAPhotoRounded from '@mui/icons-material/AddAPhotoRounded';
import RestaurantRounded from '@mui/icons-material/RestaurantRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import { isoLocal, toDate, type GarminData, type Range } from '../data';
import { dateLong, dec1, int } from '../format';
import { bandAxis, timeAxis, yClean } from '../charts';
import { R, useResolvedMode } from '../theme';
import { CARD_SX, IconBubble, PageHeader, SectionTitle, press } from '../ui';
import { ChartCard, RangeToggle, chartSx } from '../cards';
import { ShoppingEntryCard } from './ShoppingEntry';
import { after } from '../early';
import { COL, g1, kc, useFood, type DayRow, type FoodEntry, type FoodView, type Meal, type Mode } from './foodToday';

/** Hasta 2 líneas y después "…" (sin cortar una sola línea a lo ancho). */
export const CLAMP2 = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' } as const;

// Las ventanas llegan con la página ya a la vista.
const Alert = after(() => import('@mui/material/Alert').then((m) => m.default), 48);
const AddDialog = after(() => import('./foodDialogs').then((m) => m.AddDialog));
const EditDialog = after(() => import('./foodDialogs').then((m) => m.EditDialog));
const RepeatDialog = after(() => import('./foodDialogs').then((m) => m.RepeatDialog));
const SettingsDialog = after(() => import('./foodDialogs').then((m) => m.SettingsDialog));

export const MEALS: { v: Meal; label: string }[] = [
  { v: 'desayuno', label: 'Desayuno' }, { v: 'comida', label: 'Comida' }, { v: 'merienda', label: 'Merienda' },
  { v: 'cena', label: 'Cena' }, { v: 'picoteo', label: 'Picoteo' },
];
export const MEAL_LABEL = Object.fromEntries(MEALS.map((m) => [m.v, m.label])) as Record<Meal, string>;
const MEAL_ORDER: Record<Meal, number> = { desayuno: 0, picoteo: 1, comida: 2, merienda: 3, cena: 4 };
/** Tipo de comida por la hora (horarios de España); igual que en el servidor. */
export function defaultMeal(d = new Date()): Meal {
  const t = d.getHours() * 60 + d.getMinutes();
  if (t >= 300 && t < 660) return 'desayuno';
  if (t >= 780 && t < 990) return 'comida';
  if (t >= 990 && t < 1200) return 'merienda';
  if (t >= 1200) return 'cena';
  return 'picoteo';
}
function MacroBar({ label, grams, kcalShare, color, extra }: { label: string; grams?: number | null; kcalShare?: number | null; color: string; extra?: ReactNode }) {
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography variant="body2" sx={{ fontWeight: 500 }}>{label}</Typography>
        <Typography variant="body2" color="text.secondary">{g1(grams)}{kcalShare != null ? ` · ${Math.round(kcalShare)} %` : ''}</Typography>
      </Stack>
      <LinearProgress variant="determinate" value={Math.min(100, kcalShare ?? 0)}
        sx={{ mt: 0.5, height: 8, borderRadius: 999, bgcolor: alpha(color, 0.15), '& .MuiLinearProgress-bar': { borderRadius: 999, bgcolor: color } }} />
      {extra}
    </Box>
  );
}

/** Reparto de las kcal entre proteína, hidratos y grasa (4/4/9). */
function shares(t: { protein?: number | null; carbs?: number | null; fat?: number | null }) {
  const p = (t.protein ?? 0) * 4, c = (t.carbs ?? 0) * 4, f = (t.fat ?? 0) * 9, sum = p + c + f;
  return sum ? { protein: (p / sum) * 100, carbs: (c / sum) * 100, fat: (f / sum) * 100 } : { protein: null, carbs: null, fat: null };
}

function TodayCard({ v, mode, day }: { v: FoodView; mode: Mode; day: DayRow }) {
  const hide = v.prefs.hideCalories;
  const isToday = day.d === v.today.d;
  const sh = shares(day);
  const intake = day.intakeKcal ?? 0;
  const burned = day.burnedKcal;
  const pct = burned ? Math.min(100, (intake / burned) * 100) : 0;
  const prot = v.protein;
  const gkg = prot && day.protein ? day.protein / prot.weightKg : null;
  return (
    <Card sx={{ ...CARD_SX, minWidth: 0 }}>
      <Typography variant="subtitle1">{isToday ? 'Hoy' : dateLong(toDate(day.d))}</Typography>
      {!hide && (
        <Box sx={{ mt: 1.5 }}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 3, rowGap: 1 }}>
            <Box>
              <Typography variant="caption" color="text.secondary">Comido</Typography>
              <Typography sx={{ fontSize: 28, fontWeight: 500, lineHeight: 1.1, color: COL.intake[mode] }}>{int(intake)}<Box component="span" sx={{ fontSize: 14, color: 'text.secondary', ml: 0.5 }}>kcal</Box></Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">{isToday ? 'Gastado (día completo, previsto)' : 'Gastado'}</Typography>
              <Typography sx={{ fontSize: 28, fontWeight: 500, lineHeight: 1.1, color: COL.burned[mode] }}>{burned != null ? int(burned) : '–'}<Box component="span" sx={{ fontSize: 14, color: 'text.secondary', ml: 0.5 }}>kcal</Box></Typography>
            </Box>
            {burned != null && day.entries > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary">Diferencia</Typography>
                <Typography sx={{ fontSize: 28, fontWeight: 500, lineHeight: 1.1 }}>{intake - burned > 0 ? '+' : ''}{int(intake - burned)}<Box component="span" sx={{ fontSize: 14, color: 'text.secondary', ml: 0.5 }}>kcal</Box></Typography>
              </Box>
            )}
          </Stack>
          {burned != null && (
            <LinearProgress variant="determinate" value={pct} sx={{ mt: 1.5, height: 10, borderRadius: 999, bgcolor: alpha(COL.burned[mode], 0.18),
              '& .MuiLinearProgress-bar': { borderRadius: 999, bgcolor: COL.intake[mode] } }} />
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            {burned == null ? 'Tu reloj no da las calorías gastadas de este día: aquí ves solo lo que comes.'
              : isToday ? `Gastado = lo que gastas en reposo en un día entero (${int(v.month.bmrKcal)} kcal, tu media) + la actividad de hoy hasta ahora (${int(v.today.burnedActiveKcal)} kcal).`
                : 'Gastado = reposo + actividad, según tu reloj.'}
            {isToday && v.goal?.targetKcal ? ` Tu referencia: unas ${int(v.goal.targetKcal)} kcal.` : ''}
          </Typography>
        </Box>
      )}
      <Stack spacing={1.5} sx={{ mt: 2 }}>
        <MacroBar label="Proteína" grams={day.protein} kcalShare={hide ? null : sh.protein} color={COL.protein[mode]}
          extra={gkg != null && prot ? <Typography variant="caption" color="text.secondary">{dec1(Math.round(gkg * 10) / 10)} g por kg de peso (referencia si entrenas: {dec1(prot.refGPerKg[0])}-{dec1(prot.refGPerKg[1])} g/kg, unos {prot.refG[0]}-{prot.refG[1]} g)</Typography> : undefined} />
        <MacroBar label="Hidratos" grams={day.carbs} kcalShare={hide ? null : sh.carbs} color={COL.carbs[mode]} />
        <MacroBar label="Grasa" grams={day.fat} kcalShare={hide ? null : sh.fat} color={COL.fat[mode]} />
        <Typography variant="body2" color="text.secondary">Fibra: {g1(day.fiber)}</Typography>
      </Stack>
    </Card>
  );
}

function EntryCard({ e, hide, onOpen }: { e: FoodEntry; hide: boolean; onOpen: () => void }) {
  const names = e.items.map((i) => i.name).join(', ');
  return (
    <Card {...press(onOpen)} sx={{ ...CARD_SX, py: 2, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">{MEAL_LABEL[e.meal]} · {e.time}{e.fav ? ' · ★' : ''}</Typography>
          <Typography variant="subtitle1" sx={{ lineHeight: 1.3, ...CLAMP2 }}>{e.title || names || 'Sin alimentos'}</Typography>
          {e.title && names && <Typography variant="body2" color="text.secondary" sx={CLAMP2}>{names}</Typography>}
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {!hide && e.totals.kcal != null && <b>{int(e.totals.kcal)} kcal · </b>}
            P {dec1(e.totals.protein)} g · H {dec1(e.totals.carbs)} g · G {dec1(e.totals.fat)} g
          </Typography>
        </Box>
        {e.source === 'ai' && e.confidence && (
          <Chip size="small" icon={<AutoAwesomeRounded />} label={e.confidence === 'alta' ? 'Fiable' : e.confidence === 'media' ? 'Aprox.' : 'Dudosa'}
            variant="outlined" sx={{ flexShrink: 0 }} />
        )}
      </Stack>
    </Card>
  );
}

// ------------------------------------------------------------------ portada del módulo (apagado)
function Intro({ onEnable }: { onEnable: () => Promise<void> }) {
  const mode = useResolvedMode() as Mode;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const points = [
    'Haz una foto de lo que comes (o escríbelo) y la IA estima alimentos, gramos, calorías y macros.',
    'Ves lo que comes frente a lo que gastas según tu reloj, día a día y en tendencia.',
    'Todo se puede corregir. Y si prefieres no ver calorías, las ocultas.',
    'La foto no se guarda: solo los datos, y solo los ves tú.',
  ];
  return (
    <Card sx={{ ...CARD_SX, maxWidth: 640 }}>
      <IconBubble color={COL.intake[mode]} size={48}><RestaurantRounded /></IconBubble>
      <Typography variant="h5" sx={{ mt: 2 }}>Tu comida, con una foto</Typography>
      <Stack component="ul" spacing={1} sx={{ pl: 2.5, my: 2, color: 'text.secondary' }}>
        {points.map((p) => <li key={p}><Typography>{p}</Typography></li>)}
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
        Es una estimación aproximada (±20-30 %), no un consejo médico. Cada foto gasta un poco de tu IA del mes (unos 2 céntimos).
      </Typography>
      <Button data-new="food" variant="contained" disableElevation size="large" onClick={async () => { setBusy(true); setErr(null); try { await onEnable(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}
        disabled={busy} sx={{ px: 3 }}>Activar Comida</Button>
      {err && <Typography color="error" variant="body2" sx={{ mt: 1.5 }}>No se ha podido activar: {err}</Typography>}
    </Card>
  );
}

// ------------------------------------------------------------------ página
export default function Food({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const mode = useResolvedMode() as Mode;
  const { view: v, error, load, act } = useFood();
  // Cuando llegan datos nuevos de Garmin (cada dos horas o al actualizar), el gasto del día cambia: se vuelve a pedir
  const gen = data.generatedAt;
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } load(); }, [gen, load]);
  const [add, setAdd] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [settings, setSettings] = useState(false);
  const [edit, setEdit] = useState<FoodEntry | null>(null);
  const [day, setDay] = useState(isoLocal(new Date()));
  const [range, setRange] = useState<Range>('7d');
  // "Añadir comida" desde la portada
  useEffect(() => {
    const on = () => setAdd(true);
    window.addEventListener('food-add', on);
    try {
      if (window.location.hash === '#comida' && sessionStorage.getItem('food-add')) { sessionStorage.removeItem('food-add'); setAdd(true); }
    } catch { /* sin almacenamiento (modo privado estricto): no pasa nada */ }
    return () => window.removeEventListener('food-add', on);
  }, []);
  const dayEntries = useMemo(() => (v?.entries ?? []).filter((e) => e.date === day)
    .sort((a, b) => a.time.localeCompare(b.time) || MEAL_ORDER[a.meal] - MEAL_ORDER[b.meal]), [v, day]);
  if (error && !v) return <Alert severity="warning">{error}</Alert>;
  if (!v) return <Box sx={{ py: 6, minHeight: '100vh', display: 'grid', justifyItems: 'center', alignContent: 'start' }}><CircularProgress /></Box>;
  if (!v.prefs.enabled) {
    return (
      <Box>
        <PageHeader title="Comida" subtitle="Lo que comes frente a lo que gastas" />
        <Intro onEnable={async () => { await act('prefs', { enabled: true }); }} />
        <Box sx={{ mt: 2, maxWidth: 640 }}><ShoppingEntryCard go={go} /></Box>
      </Box>
    );
  }
  const hide = v.prefs.hideCalories;
  const rows = (range === '7d' ? v.month.days?.slice(-7) : v.month.days) ?? [];
  const per = range === '7d' ? v.week : v.month;
  const dayRow = v.month.days?.find((r) => r.d === day) ?? { ...v.today, d: day, entries: 0, intakeKcal: null, burnedKcal: null, protein: null, carbs: null, fat: null, fiber: null };
  const shift = (n: number) => { const d = toDate(day); d.setDate(d.getDate() + n); const s = isoLocal(d); if (s <= isoLocal(new Date())) setDay(s); };
  const weights = v.weights ?? [];
  const avgLine = hide
    ? `Media de ${per.loggedDays} días apuntados: proteína ${g1(per.proteinAvg)}, hidratos ${g1(per.carbsAvg)}, grasa ${g1(per.fatAvg)}`
    : per.loggedDays
      ? `Media de ${per.loggedDays} ${per.loggedDays === 1 ? 'día apuntado' : 'días apuntados'}: comes ${kc(per.intakeKcalAvg)}${per.burnedKcalAvg != null ? ` y gastas ${kc(per.burnedKcalAvg)}` : ''}${per.balanceKcalAvg != null ? ` (${per.balanceKcalAvg > 0 ? '+' : ''}${int(per.balanceKcalAvg)} kcal al día)` : ''}`
      : 'Aún no hay días completos apuntados.';
  return (
    <Box>
      <PageHeader title="Comida" subtitle="Lo que comes frente a lo que gastas"
        corner={<IconButton aria-label="Ajustes de Comida" onClick={() => setSettings(true)}><TuneRounded /></IconButton>} />
      <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button data-new="food" variant="contained" disableElevation size="large" startIcon={<AddAPhotoRounded />} data-t="comida-anadir" onClick={() => setAdd(true)}
          sx={{ flex: { xs: '999 1 auto', sm: 'none' }, px: 3, py: 1.5, whiteSpace: 'nowrap' }}>Añadir comida</Button>
        <Button variant="outlined" size="large" startIcon={<ReplayRounded />} data-t="comida-repetir" onClick={() => setRepeat(true)} sx={{ flex: { xs: '1 1 auto', sm: 'none' }, py: 1.5 }}>Repetir</Button>
      </Stack>
      {v.fuel && (
        <Alert icon={<BoltRounded />} severity="info" sx={{ borderRadius: R.box, mb: 2 }}>{v.fuel.text}</Alert>
      )}
      <Box sx={{ mb: 2 }}><ShoppingEntryCard go={go} /></Box>
      {!v.hasBurned && !hide && (
        <Alert severity="info" sx={{ mb: 2 }}>Tu reloj aún no nos da las calorías gastadas: de momento ves solo lo que comes.</Alert>
      )}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <TodayCard v={v} mode={mode} day={dayRow} />
        <Box>
          <Stack direction="row" sx={{ alignItems: 'center', mb: 1 }}>
            <IconButton aria-label="Día anterior" onClick={() => shift(-1)}><ChevronLeftRounded /></IconButton>
            <Typography sx={{ flex: 1, textAlign: 'center', fontWeight: 500 }}>
              {day === isoLocal(new Date()) ? 'Hoy' : dateLong(toDate(day))}
            </Typography>
            <IconButton aria-label="Día siguiente" onClick={() => shift(1)} disabled={day >= isoLocal(new Date())}><ChevronRightRounded /></IconButton>
          </Stack>
          <Stack spacing={1.5}>
            {dayEntries.map((e) => <EntryCard key={e.id} e={e} hide={hide} onOpen={() => setEdit(e)} />)}
            {!dayEntries.length && (
              <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>Nada apuntado este día.</Typography>
            )}
          </Stack>
        </Box>
      </Box>

      <SectionTitle>Tendencia</SectionTitle>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2, justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Typography color="text.secondary">{avgLine}</Typography>
        <RangeToggle value={range} onChange={setRange} exclude={['90d', '1y', 'all']} />
      </Stack>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: weights.length > 1 ? 'minmax(0, 2fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' } }}>
        {hide ? (
          <ChartCard title="Macros por día" subtitle="Gramos de proteína, hidratos y grasa">
            <BarChart height={280} sx={chartSx} grid={{ horizontal: true }} borderRadius={6}
              xAxis={[bandAxis(rows.map((r) => r.d))]} yAxis={[{ ...yClean }]}
              series={[{ data: rows.map((r) => r.protein ?? null), label: 'Proteína', color: COL.protein[mode], stack: 'm', valueFormatter: (x) => g1(x) },
                { data: rows.map((r) => r.carbs ?? null), label: 'Hidratos', color: COL.carbs[mode], stack: 'm', valueFormatter: (x) => g1(x) },
                { data: rows.map((r) => r.fat ?? null), label: 'Grasa', color: COL.fat[mode], stack: 'm', valueFormatter: (x) => g1(x) }]} />
          </ChartCard>
        ) : (
          <ChartCard title="Comido frente a gastado" subtitle={v.hasBurned ? 'kcal cada día · hoy, gasto previsto del día completo' : 'kcal cada día'}>
            <BarChart height={280} sx={chartSx} grid={{ horizontal: true }} borderRadius={6}
              xAxis={[bandAxis(rows.map((r) => r.d))]} yAxis={[{ ...yClean }]}
              series={[{ data: rows.map((r) => r.intakeKcal ?? null), label: 'Comido', color: COL.intake[mode], valueFormatter: (x) => kc(x) },
                ...(v.hasBurned ? [{ data: rows.map((r) => r.burnedKcal ?? null), label: 'Gastado', color: COL.burned[mode], valueFormatter: (x: number | null) => kc(x) }] : [])]} />
          </ChartCard>
        )}
        {weights.length > 1 && (
          <ChartCard title="Peso" subtitle="Lo que apuntas en Garmin Connect (6 meses)">
            <LineChart height={280} sx={chartSx} grid={{ horizontal: true }} hideLegend
              xAxis={[timeAxis(weights.map((w) => toDate(w.d)))]} yAxis={[{ ...yClean }]}
              series={[{ data: weights.map((w) => w.kg), label: 'Peso', color: COL.protein[mode], curve: 'monotoneX', valueFormatter: (x) => `${dec1(x)} kg` }]} />
          </ChartCard>
        )}
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
        {v.note} Las medias cuentan los días completos con algo apuntado: si un día no lo apuntas todo, sale más bajo.
      </Typography>

      <AddDialog open={add} onClose={() => setAdd(false)} v={v} act={act} onSaved={(e) => { setAdd(false); setDay(e.date); setEdit(e); }} />
      <EditDialog entry={edit} onClose={() => setEdit(null)} v={v} act={act} />
      <RepeatDialog open={repeat} onClose={() => setRepeat(false)} v={v} act={act} />
      <SettingsDialog open={settings} onClose={() => setSettings(false)} v={v} act={act} />
    </Box>
  );
}

