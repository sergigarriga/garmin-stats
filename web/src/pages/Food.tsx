// Comida: apuntas lo que comes con una foto (o escribiéndolo) y la IA estima alimentos, gramos, calorías y macros.
// Se compara con lo que gastas según Garmin. Módulo opcional (apagado hasta activarlo), con "Ocultar calorías".
// La foto se reduce en el navegador (~1024 px, JPEG) y NO se guarda: la IA la analiza y solo quedan los datos.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { BarChart, LineChart } from '../later';
import AddAPhotoRounded from '@mui/icons-material/AddAPhotoRounded';
import RestaurantRounded from '@mui/icons-material/RestaurantRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import { isoLocal, toDate, type GarminData, type Range } from '../data';
import { dateLong, dec1, int } from '../format';
import { bandAxis, timeAxis, yClean } from '../charts';
import { CATEGORY, useResolvedMode } from '../theme';
import { Figure, Hero } from '../figures';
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
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}>
        <Typography>{label}</Typography>
        <Typography variant="body2" color="textSecondary"><Box component="span" sx={{ color: 'text.primary', fontSize: 16 }}>{g1(grams)}</Box>{kcalShare != null ? ` · ${Math.round(kcalShare)} %` : ''}</Typography>
      </Stack>
      <Line value={kcalShare ?? 0} color={color} />
      {extra}
    </Box>
  );
}
/** Línea fina que se llena (0-100). */
const Line = ({ value, color }: { value: number; color: string }) => (
  <Box aria-hidden sx={{ height: 4, borderRadius: 999, bgcolor: 'var(--block-off)', overflow: 'hidden' }}>
    <Box className="gs-grow-x" sx={{ width: `${Math.min(100, value)}%`, height: '100%', borderRadius: 999, bgcolor: color }} />
  </Box>
);

/** Reparto de las kcal entre proteína, hidratos y grasa (4/4/9). */
function shares(t: { protein?: number | null; carbs?: number | null; fat?: number | null }) {
  const p = (t.protein ?? 0) * 4, c = (t.carbs ?? 0) * 4, f = (t.fat ?? 0) * 9, sum = p + c + f;
  return sum ? { protein: (p / sum) * 100, carbs: (c / sum) * 100, fat: (f / sum) * 100 } : { protein: null, carbs: null, fat: null };
}

const ROUND = { width: 44, height: 44, border: '1px solid var(--hair)', bgcolor: 'var(--seg-chip)' };

function TodayCard({ v, mode, day, shift }: { v: FoodView; mode: Mode; day: DayRow; shift: (n: number) => void }) {
  const hide = v.prefs.hideCalories;
  const isToday = day.d === v.today.d;
  const sh = shares(day);
  const intake = day.intakeKcal ?? 0;
  const burned = day.burnedKcal;
  const pct = burned ? Math.min(100, (intake / burned) * 100) : 0;
  const prot = v.protein;
  const gkg = prot && day.protein ? day.protein / prot.weightKg : null;
  const diff = burned != null && day.entries ? intake - burned : null;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'center', mb: 2 }}>
        <Typography variant="overline" component="h2" color="textSecondary" aria-live="polite" sx={{ flex: 1, minWidth: 0 }}>{isToday ? 'Hoy' : dateLong(toDate(day.d))}</Typography>
        <IconButton aria-label="Día anterior" onClick={() => shift(-1)} sx={ROUND}><ChevronLeftRounded /></IconButton>
        <IconButton aria-label="Día siguiente" onClick={() => shift(1)} disabled={isToday} sx={{ ...ROUND, ml: 1 }}><ChevronRightRounded /></IconButton>
      </Stack>
      {hide ? <Hero value={Math.round(day.protein ?? 0)} note="gramos de proteína" /> : (
        <>
          <Hero value={int(intake)} note={<>kcal{burned != null ? `, de ${int(burned)}` : ''}<br />{burned == null ? 'sin gasto del reloj' : isToday ? 'que gastarás hoy' : 'que gastaste'}</>} />
          {burned != null && <Box sx={{ mt: 2.5 }}><Line value={pct} color={COL.intake[mode]} /></Box>}
          {diff != null && <Typography sx={{ mt: 2 }}>{diff > 0 ? `${int(diff)} kcal por encima` : `${int(-diff)} kcal por debajo`} de lo que {isToday ? 'gastarás' : 'gastaste'}.</Typography>}
          <Typography variant="body2" color="textSecondary" sx={{ mt: diff != null ? 0.5 : 2, textWrap: 'pretty' }}>
            {burned == null ? '' : isToday ? `Reposo de todo el día (${int(v.month.bmrKcal)} kcal) y actividad hasta ahora (${int(v.today.burnedActiveKcal)} kcal).` : 'Reposo y actividad, según tu reloj.'}
            {isToday && v.goal?.targetKcal ? ` Tu referencia: unas ${int(v.goal.targetKcal)} kcal.` : ''}
          </Typography>
        </>
      )}
      {!!day.entries && <Stack spacing={2.5} sx={{ mt: 4 }}>
        <MacroBar label="Proteína" grams={day.protein} kcalShare={hide ? null : sh.protein} color={COL.protein[mode]}
          extra={gkg != null && prot ? <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>{dec1(Math.round(gkg * 10) / 10)} g por kg de peso. Si entrenas, de {dec1(prot.refGPerKg[0])} a {dec1(prot.refGPerKg[1])} ({prot.refG[0]}-{prot.refG[1]} g).</Typography> : undefined} />
        <MacroBar label="Hidratos" grams={day.carbs} kcalShare={hide ? null : sh.carbs} color={COL.carbs[mode]} />
        <MacroBar label="Grasa" grams={day.fat} kcalShare={hide ? null : sh.fat} color={COL.fat[mode]} />
        <Typography variant="body2" color="textSecondary">Fibra: {g1(day.fiber)}</Typography>
      </Stack>}
    </Box>
  );
}

function EntryCard({ e, hide, onOpen }: { e: FoodEntry; hide: boolean; onOpen: () => void }) {
  const names = e.items.map((i) => i.name).join(', ');
  return (
    <Box {...press(onOpen)} sx={{ py: 2, cursor: 'pointer', borderBottom: '1px solid var(--hair)' }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="caption" color="textSecondary">{MEAL_LABEL[e.meal]} · {e.time}{e.fav ? ' · ★' : ''}</Typography>
          <Typography variant="subtitle1" sx={{ lineHeight: 1.3, ...CLAMP2 }}>{e.title || names || 'Sin alimentos'}</Typography>
          {e.title && names && <Typography variant="body2" color="textSecondary" sx={CLAMP2}>{names}</Typography>}
          <Typography variant="body2" color="textSecondary" sx={{ mt: 0.5 }}>
            P {dec1(e.totals.protein)} g · H {dec1(e.totals.carbs)} g · G {dec1(e.totals.fat)} g
          </Typography>
        </Box>
        <Box sx={{ flexShrink: 0, textAlign: 'right' }}>
          {!hide && e.totals.kcal != null && <Figure value={int(e.totals.kcal)} unit="kcal" size={22} />}
          {e.source === 'ai' && e.confidence && <Typography variant="caption" color="textSecondary" component="div" sx={{ mt: 0.25 }}>{e.confidence === 'alta' ? 'fiable' : e.confidence === 'media' ? 'aproximado' : 'dudoso'}</Typography>}
        </Box>
      </Stack>
    </Box>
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
      <Stack component="ul" spacing={1} sx={{ pl: 2.5, my: 2, color: 'text.secondary' }}>
        {points.map((p) => <li key={p}><Typography>{p}</Typography></li>)}
      </Stack>
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mb: 2 }}>
        Estimación: puede variar un 20-30 %. Cada foto gasta unos 2 céntimos de tu IA del mes.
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
  if (!v) return <><PageHeader label="Comida" title="Lo que comes hoy." corner={<IconButton aria-label="Ajustes de Comida" disabled><TuneRounded /></IconButton>} /><Box sx={{ py: 6, minHeight: '100vh', display: 'grid', justifyItems: 'center', alignContent: 'start' }}><CircularProgress /></Box></>;
  if (!v.prefs.enabled) {
    return (
      <Box>
        <PageHeader label="Comida" title="Tu comida, con una foto." />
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
  const n = v.today.entries, goalK = v.goal?.targetKcal;
  const title = !n ? 'Aún no has apuntado nada.' : hide || !goalK ? `${n} ${n === 1 ? 'comida apuntada' : 'comidas apuntadas'} hoy.`
    : (v.today.intakeKcal ?? 0) < goalK * 0.9 ? `Te quedan unas ${int(Math.round((goalK - (v.today.intakeKcal ?? 0)) / 50) * 50)} kcal.` : (v.today.intakeKcal ?? 0) <= goalK * 1.1 ? 'Vas justo en tu referencia.' : 'Hoy has comido de más.';
  const avgLine = hide
    ? `Media de ${per.loggedDays} días apuntados: proteína ${g1(per.proteinAvg)}, hidratos ${g1(per.carbsAvg)}, grasa ${g1(per.fatAvg)}`
    : per.loggedDays
      ? `Media de ${per.loggedDays} ${per.loggedDays === 1 ? 'día apuntado' : 'días apuntados'}: comes ${kc(per.intakeKcalAvg)}${per.burnedKcalAvg != null ? ` y gastas ${kc(per.burnedKcalAvg)}` : ''}${per.balanceKcalAvg != null ? ` (${per.balanceKcalAvg > 0 ? '+' : ''}${int(per.balanceKcalAvg)} kcal al día)` : ''}`
      : '';
  return (
    <Box>
      <PageHeader label="Comida" title={title}
        corner={<IconButton aria-label="Ajustes de Comida" onClick={() => setSettings(true)}><TuneRounded /></IconButton>} />
      <Stack direction="row" spacing={1} sx={{ mb: 5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button data-new="food" variant="contained" disableElevation size="large" startIcon={<AddAPhotoRounded />} data-t="comida-anadir" onClick={() => setAdd(true)}
          sx={{ flex: { xs: '999 1 auto', sm: 'none' }, px: 3, whiteSpace: 'nowrap' }}>Añadir comida</Button>
        <Button variant="outlined" size="large" startIcon={<ReplayRounded />} data-t="comida-repetir" onClick={() => setRepeat(true)} sx={{ flex: { xs: '1 1 auto', sm: 'none' } }}>Repetir</Button>
      </Stack>
      {v.fuel && (
        <Card sx={{ ...CARD_SX, mb: 5, display: 'flex', gap: 1.5 }}>
          <BoltRounded sx={{ fontSize: 22, flexShrink: 0, color: CATEGORY.energy[mode] }} />
          <Typography sx={{ textWrap: 'pretty' }}>{v.fuel.text}</Typography>
        </Card>
      )}
      {!v.hasBurned && !hide && (
        <Alert severity="info" sx={{ mb: 2 }}>Tu reloj aún no da las calorías gastadas: ves solo lo que comes.</Alert>
      )}
      <Box sx={{ display: 'grid', gap: 2, columnGap: 5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: dayEntries.length ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' }, alignItems: 'start' }}>
        <TodayCard v={v} mode={mode} day={dayRow} shift={shift} />
        {dayEntries.length > 0 && (
          <Box sx={{ borderTop: '1px solid var(--hair)', mt: 2 }}>
            {dayEntries.map((e) => <EntryCard key={e.id} e={e} hide={hide} onOpen={() => setEdit(e)} />)}
          </Box>
        )}
      </Box>

      <Box sx={{ mt: 5 }}><ShoppingEntryCard go={go} /></Box>

      <SectionTitle>Evolución</SectionTitle>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2, justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        {avgLine && <Typography>{avgLine}</Typography>}
        <RangeToggle value={range} onChange={setRange} exclude={['90d', '1y', 'all']} />
      </Stack>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: weights.length > 1 ? 'minmax(0, 2fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' } }}>
        {hide ? (
          <ChartCard title="Macros por día" subtitle="Gramos">
            <BarChart height={280} sx={chartSx} grid={{ horizontal: true }} borderRadius={4}
              xAxis={[bandAxis(rows.map((r) => r.d))]} yAxis={[{ ...yClean }]}
              series={[{ data: rows.map((r) => r.protein ?? null), label: 'Proteína', color: COL.protein[mode], stack: 'm', valueFormatter: (x) => g1(x) },
                { data: rows.map((r) => r.carbs ?? null), label: 'Hidratos', color: COL.carbs[mode], stack: 'm', valueFormatter: (x) => g1(x) },
                { data: rows.map((r) => r.fat ?? null), label: 'Grasa', color: COL.fat[mode], stack: 'm', valueFormatter: (x) => g1(x) }]} />
          </ChartCard>
        ) : (
          <ChartCard title="Comido frente a gastado" subtitle={'kcal al día'}>
            <BarChart height={280} sx={chartSx} grid={{ horizontal: true }} borderRadius={4}
              xAxis={[bandAxis(rows.map((r) => r.d))]} yAxis={[{ ...yClean }]}
              series={[{ data: rows.map((r) => r.intakeKcal ?? null), label: 'Comido', color: COL.intake[mode], valueFormatter: (x) => kc(x) },
                ...(v.hasBurned ? [{ data: rows.map((r) => r.burnedKcal ?? null), label: 'Gastado', color: COL.burned[mode], valueFormatter: (x: number | null) => kc(x) }] : [])]} />
          </ChartCard>
        )}
        {weights.length > 1 && (
          <ChartCard title="Peso" subtitle="Últimos 6 meses">
            <LineChart height={280} sx={chartSx} grid={{ horizontal: true }} hideLegend
              xAxis={[timeAxis(weights.map((w) => toDate(w.d)))]} yAxis={[{ ...yClean }]}
              series={[{ data: weights.map((w) => w.kg), label: 'Peso', color: COL.protein[mode], curve: 'monotoneX', valueFormatter: (x) => `${dec1(x)} kg` }]} />
          </ChartCard>
        )}
      </Box>
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 2 }}>
        Las cifras son estimaciones: pueden variar un 20-30 %.
      </Typography>

      <AddDialog open={add} onClose={() => setAdd(false)} v={v} act={act} onSaved={(e) => { setAdd(false); setDay(e.date); setEdit(e); }} />
      <EditDialog entry={edit} onClose={() => setEdit(null)} v={v} act={act} />
      <RepeatDialog open={repeat} onClose={() => setRepeat(false)} v={v} act={act} />
      <SettingsDialog open={settings} onClose={() => setSettings(false)} v={v} act={act} />
    </Box>
  );
}

