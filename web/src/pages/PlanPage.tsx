import { startTransition, useEffect, useRef, useState } from 'react';
import { useIsOwner } from '../owner';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import { Tip as Tooltip } from '../later';
import LocalFireDepartmentRounded from '@mui/icons-material/LocalFireDepartmentRounded';
import { after, Below } from '../early';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import RemoveCircleOutlineRounded from '@mui/icons-material/RemoveCircleOutlineRounded';
import CancelRounded from '@mui/icons-material/CancelRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import HotelRounded from '@mui/icons-material/HotelRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import WatchRounded from '@mui/icons-material/WatchRounded';
import { Rich } from '../rich';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';

import { isoLocal, planRefs, toDate, type CoachView, type GarminData, type PlanSession, type WeatherDay } from '../data';
import { TimeTag, WeatherBadge } from './planTags';
import type { Ask } from './PlanDialogs';
import WbSunnyRounded from '@mui/icons-material/WbSunnyRounded';
import AirRounded from '@mui/icons-material/AirRounded';
import ThermostatRounded from '@mui/icons-material/ThermostatRounded';
import ThunderstormRounded from '@mui/icons-material/ThunderstormRounded';
import UmbrellaRounded from '@mui/icons-material/UmbrellaRounded';
import AcUnitRounded from '@mui/icons-material/AcUnitRounded';
import { request } from '../api';
import EventRepeatRounded from '@mui/icons-material/EventRepeatRounded';
import { dateFmt, dateLong, dec1, distText, duration, speedText } from '../format';
import { cols, inkOf, R, useResolvedMode, room } from '../theme';
import { Seg } from '../liquid';
import { CARD_SX, PageHeader, press } from '../ui';
import { ABOVE_COVER, Cover, Useful } from '../useful';
import { SESSION_TYPE, WorkoutView } from '../sessionDetail';
import { BRAND_INK } from '../brand/colors';

// Ventanas, formularios y lo que queda por debajo de la semana: llegan con la página ya a la vista.
const Alert = after(() => import('@mui/material/Alert').then((m) => m.default));
const PlanBelow = after(() => import('./PlanBelow').then((m) => m.default), 1600);
const CreateForm = after(() => import('./PlanCreate').then((m) => m.CreateForm), 700);
const CalendarDialog = after(() => import('./PlanDialogs').then((m) => m.CalendarDialog));
const WatchDialog = after(() => import('./PlanDialogs').then((m) => m.WatchDialog));
const ConfirmDialog = after(() => import('./PlanDialogs').then((m) => m.ConfirmDialog));
const SessionDialog = after(() => import('../sessionDialog').then((m) => m.SessionDialog));
const FeedbackStars = after(() => import('./FeedbackStars').then((m) => m.FeedbackStars), 24);

export const online = window.location.protocol.startsWith('http');
export const TYPE = SESSION_TYPE;
export const TRI_GOALS: { name: string; label: string; what: string; time: string }[] = [
  { name: 'Triatlón sprint', label: 'Sprint', what: '750 m · 20 km · 5 km', time: '1:20:00' },
  { name: 'Triatlón olímpico', label: 'Olímpico', what: '1.500 m · 40 km · 10 km', time: '2:45:00' },
  { name: 'Media distancia (70.3)', label: 'Media (70.3)', what: '1.900 m · 90 km · 21,1 km', time: '5:45:00' },
  { name: 'Larga distancia (Ironman)', label: 'Larga (Ironman)', what: '3.800 m · 180 km · 42,2 km', time: '12:30:00' },
];
const isTriGoal = (g?: string | null) => TRI_GOALS.some((t) => t.name === g);
/** Lo que toca y lo hecho en la semana: en un plan de carrera se cuenta en km; en uno de triatlón, en horas. */
export const weekLoad = (w: { plannedKm: number; actualKm: number; plannedMin?: number; actualMin?: number }, tri: boolean) =>
  tri ? { plan: (w.plannedMin ?? 0) / 60, done: (w.actualMin ?? 0) / 60, u: 'h' } : { plan: w.plannedKm, done: w.actualKm, u: 'km' };

export async function api(path: string, body?: unknown): Promise<CoachView> {
  const r = await request(path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Garmin-Stats': '1' }, body: JSON.stringify(body),
  });
  if (r.status === 401) { window.location.href = '/auth/login?next=%2F%23plan'; throw new Error('Sesión caducada'); }
  // Si el servidor corta (plan largo, sin cobertura) la respuesta no es JSON: aviso claro, no el texto del navegador
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error ?? 'No hemos podido hablar con el servidor. Inténtalo de nuevo en un momento.');
  return j;
}

/** En AWS el plan se genera en segundo plano: consulta hasta que termine (máx. ~8 min). */
export async function settle(v: CoachView): Promise<CoachView> {
  let cur = v;
  for (let i = 0; i < 100 && cur.job?.status === 'running'; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    cur = await api('./api/plan');
  }
  if (cur.job?.status === 'error') throw new Error(cur.job.error ?? 'No se pudo generar el plan.');
  if (cur.job?.status === 'cancelled') throw new Error('Reajuste cancelado: tu plan sigue igual.');
  return cur;
}

export function StatusIcon({ s }: { s: PlanSession['status'] }) {
  const sx = { fontSize: 20 };
  if (s === 'done') return <CheckCircleRounded sx={{ ...sx, color: 'success.main' }} />;
  if (s === 'partial') return <RemoveCircleOutlineRounded sx={{ ...sx, color: 'warning.main' }} />;
  if (s === 'missed') return <CancelRounded sx={{ ...sx, color: 'text.disabled' }} />;
  if (s === 'rest') return <HotelRounded sx={{ ...sx, color: 'text.disabled' }} />;
  if (s === 'moved') return <EventRepeatRounded sx={{ ...sx, color: 'text.secondary' }} />;
  return <RadioButtonUncheckedRounded sx={{ ...sx, color: s === 'today' ? 'primary.main' : 'text.disabled' }} />;
}

const actualText = (s: PlanSession) => distText(s.actual?.group ?? '', s.actual?.km) ?? `${s.actual?.min ?? 0} min`;
export function plannedText(s: PlanSession) {
  return [distText(s.type === 'swim' ? 'Natación' : '', s.distance_km), s.duration_min ? `${s.duration_min} min` : null].filter(Boolean).join(' · ');
}

/** Icono de la nota del tiempo según lo que dice (tormenta, lluvia, nieve, viento, calor o frío). */
function NoteIcon({ text }: { text: string }) {
  const sx = { fontSize: 14, mt: '1px', flexShrink: 0 };
  const t = text.toLowerCase();
  if (/tormenta/.test(t)) return <ThunderstormRounded sx={{ ...sx, color: 'warning.main' }} />;
  if (/lluvi|llueve|chubasc|aguacero/.test(t)) return <UmbrellaRounded sx={{ ...sx, color: 'info.main' }} />;
  if (/niev|nevad|hielo|helad/.test(t)) return <AcUnitRounded sx={{ ...sx, color: 'info.main' }} />;
  if (/viento|racha/.test(t)) return <AirRounded sx={{ ...sx, color: 'text.secondary' }} />;
  if (/calor|bochorno|humedad/.test(t)) return <WbSunnyRounded sx={{ ...sx, color: 'warning.main' }} />;
  if (/fr[ií]o|capas|°c/.test(t)) return <ThermostatRounded sx={{ ...sx, color: 'info.main' }} />;
  return <WbSunnyRounded sx={{ ...sx, color: 'warning.main' }} />;
}

/** Nota del coach por el tiempo previsto ("31 °C por la tarde: sal antes de las 9 · 07:00-09:00"). */
export function WeatherNote({ s, sx }: { s: PlanSession; sx?: object }) {
  if (!s.weather_note && !s.best_time) return null;
  return (
    <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', gap: 0.5, alignItems: 'flex-start', lineHeight: 1.35, ...sx }}>
      <NoteIcon text={s.weather_note || ''} />
      <span>{s.weather_note}{s.weather_note && s.best_time ? ' · ' : ''}
        {s.best_time && <Box component="span" sx={{ display: 'inline-block' }}>mejor {s.best_time}</Box>}</span>
    </Typography>
  );
}

/** Cuánto se parece lo hecho a lo previsto: "95 % · 8 s/km más rápido" o "7 de 10 series". */
export function complianceText(s: PlanSession): string | null {
  const c = s.compliance;
  if (!c) return null;
  const bits: string[] = [];
  if (c.setsPlanned) bits.push(`${c.setsDone} de ${c.setsPlanned} series`);
  else if (c.distRatio != null) bits.push(`${Math.round(c.distRatio * 100)} % de la distancia`);
  else if (c.timeRatio != null) bits.push(`${Math.round(c.timeRatio * 100)} % del tiempo`);
  if (c.paceDeltaS != null && Math.abs(c.paceDeltaS) >= 3) bits.push(`${Math.abs(c.paceDeltaS)} s/km más ${c.paceDeltaS < 0 ? 'rápido' : 'lento'}`);
  else if (c.paceDeltaS != null) bits.push('al ritmo previsto');
  return bits.join(' · ') || null;
}

// ------------------------------------------------------------------ piezas del plan
export function SessionChip({ s, compact }: { s: PlanSession; compact?: boolean }) {
  const mode = useResolvedMode();
  const c = TYPE[s.type][mode];
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, px: 1, py: 0.25, borderRadius: R.control, bgcolor: alpha(c, 0.14), color: inkOf(c, mode),
      fontSize: compact ? 11 : 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
      <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: c }} />{TYPE[s.type].label}
    </Box>
  );
}

function DayCard({ s, onOpen, go, onSaved, sets, wx }: { s: PlanSession; onOpen: () => void; go: (k: string) => void; onSaved: (v: CoachView) => void; sets?: (id: number) => { ex: string }[] | null | undefined; wx?: WeatherDay }) {
  const mode = useResolvedMode();
  const c = TYPE[s.type][mode];
  const today = s.status === 'today';
  return (
    <Card data-t="sesion" sx={{ ...CARD_SX, p: 2, display: 'flex', flexDirection: 'column', gap: 1, minHeight: 150, position: 'relative',
      outline: today ? `2px solid ${c}` : 'none',
      ...(s.status === 'missed' || s.status === 'moved' ? { bgcolor: 'transparent' } : {}) }}>
      {s.type !== 'rest' && <Cover label={`${TYPE[s.type].label}: ${s.title}`} onClick={onOpen} />}
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="caption" sx={{ fontWeight: 600, color: today ? inkOf(c, mode) : 'text.secondary', textTransform: 'capitalize' }}>
          {dateFmt(toDate(s.date), { weekday: 'short', day: 'numeric' }).replace('.', '')}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          {s.status !== 'done' && s.status !== 'partial' && s.status !== 'missed' && <WeatherBadge d={wx} compact />}
          <StatusIcon s={s.status} />
        </Stack>
      </Stack>
      <SessionChip s={s} compact />
      <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>{s.title}</Typography>
      {s.type !== 'rest' && <Typography variant="caption" color="text.secondary">{plannedText(s)}</Typography>}
      {(s.timeWarn || (s.availMin !== undefined && (s.status === 'today' || s.status === 'upcoming'))) && (
        <Box><TimeTag avail={s.availMin} warn={s.timeWarn} /></Box>
      )}
      {(s.status === 'today' || s.status === 'upcoming') && <WeatherNote s={s} />}
      {s.actual && (
        <Typography component="button" type="button" variant="caption" onClick={() => go(`act-${s.actual!.id}`)}
          sx={{ ...ABOVE_COVER, p: 0, border: 0, bgcolor: 'transparent', textAlign: 'left', color: 'success.main', fontWeight: 500, cursor: 'pointer', mt: 'auto' }}>
          Hecho: {actualText(s)}{s.actual.pace && speedText({ ...s.actual, group: s.actual.group ?? 'Correr' }) ? ` · ${speedText({ ...s.actual, group: s.actual.group ?? 'Correr' })}` : ''}
          {(() => { const st = sets?.(s.actual!.id); return st && st.length ? ` · ${new Set(st.map((x) => x.ex)).size} ejercicios, ${st.length} series` : ''; })()}
        </Typography>
      )}
      {complianceText(s) && <Typography variant="caption" color={s.status === 'partial' ? 'warning.main' : 'text.secondary'}>{complianceText(s)}</Typography>}
      <Box sx={ABOVE_COVER}><FeedbackStars s={s} onSaved={onSaved} /></Box>
    </Card>
  );
}

/** Día de la semana en una línea (móvil). */
function DayRow({ s, onOpen, first, wx }: { s: PlanSession; onOpen: () => void; first: boolean; wx?: WeatherDay }) {
  const mode = useResolvedMode();
  const c = TYPE[s.type][mode];
  const today = s.status === 'today';
  return (
    <Box {...(s.type === 'rest' ? {} : press(onOpen))} data-t="sesion" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1.5, py: 1.5,
      borderTop: first ? 0 : 1, borderColor: 'divider', borderRadius: today ? '16px' : 0, cursor: s.type === 'rest' ? 'default' : 'pointer',
      bgcolor: today ? alpha(c, mode === 'dark' ? 0.16 : 0.09) : 'transparent' }}>
      <Box sx={{ width: 'calc(40px + (1rem - 16px) * 1.4)', textAlign: 'center', flexShrink: 0 }}>
        <Typography variant="caption" sx={{ display: 'block', color: today ? inkOf(c, mode) : 'text.secondary', fontWeight: 600, textTransform: 'uppercase', lineHeight: 1.1 }}>
          {dateFmt(toDate(s.date), { weekday: 'short' }).replace('.', '')}
        </Typography>
        <Typography sx={{ fontWeight: 600, fontSize: 18, lineHeight: 1.1 }}>{toDate(s.date).getDate()}</Typography>
      </Box>
      <Box sx={{ width: 4, alignSelf: 'stretch', borderRadius: 999, bgcolor: s.type === 'rest' ? 'divider' : c, flexShrink: 0 }} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.35, overflowWrap: 'anywhere', color: s.type === 'rest' ? 'text.secondary' : 'text.primary' }}>{s.title}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.4 }}>
          {s.actual ? [`Hecho: ${actualText(s)}`, complianceText(s)].filter(Boolean).join(' · ') : s.type === 'rest' ? 'Descanso' : [TYPE[s.type].label, plannedText(s)].filter(Boolean).join(' · ')}
          {/* el tiempo va en esta línea (y baja a la siguiente si no cabe): así el título y las notas usan todo el ancho */}
          {wx && s.status !== 'done' && s.status !== 'partial' && s.status !== 'missed' && (
            <Box component="span" sx={{ display: 'inline-flex', ml: 1, verticalAlign: 'top' }}><WeatherBadge d={wx} compact /></Box>
          )}
        </Typography>
        {s.timeWarn && <Box sx={{ mt: 0.25 }}><TimeTag warn={s.timeWarn} /></Box>}
        {(s.status === 'today' || s.status === 'upcoming') && <WeatherNote s={s} sx={{ mt: 0.25 }} />}
      </Box>
      <StatusIcon s={s.status} />
    </Box>
  );
}

// ------------------------------------------------------------------ página
export default function PlanPage({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const isOwner = useIsOwner();
  const [view, setView] = useState<CoachView | undefined>(data.coach);
  // Al abrir la app, las semanas lejanas llegan sin el detalle de cada sesión: al llegar el resto se cambia, si la API no lo ha hecho ya.
  const inFile = useRef(data.coach);
  useEffect(() => { const old = inFile.current; inFile.current = data.coach; setView((v) => (v === old ? data.coach : v)); }, [data.coach]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [moreSummary, setMoreSummary] = useState(false);
  const [watchOpen, setWatchOpen] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [sel, setSel] = useState<PlanSession | null>(null);
  // "Entreno" desde los atajos de la portada: abre la sesión de hoy
  useEffect(() => {
    let want = false;
    try { want = !!sessionStorage.getItem('plan-today'); sessionStorage.removeItem('plan-today'); } catch { /* sin almacenamiento */ }
    if (!want) return;
    const iso = isoLocal(new Date());
    const today = (view?.plan?.weeks ?? []).flatMap((w) => w.sessions).filter((x) => x.date === iso);
    const s = today.find((x) => x.type !== 'rest') ?? today[0];
    if (s) setSel(s);
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  const refs = planRefs(data);
  const [confirm, setConfirm] = useState<Ask | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const cancel = async () => { setCancelling(true); try { await api('./api/plan/cancel', {}); } catch { /* el polling lo resuelve */ } };
  const small = useMediaQuery('(max-width:599px)');
  const [avail, setAvail] = useState(data.availability);
  const [wx, setWx] = useState(data.weather);
  useEffect(() => { setAvail(data.availability); setWx(data.weather); }, [data.generatedAt]);  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!online) return;
    api('./api/plan').then((v) => { startTransition(() => setView(v)); if (v.job?.status === 'running') { setBusy(true); settle(v).then(setView).catch((e) => setErr(e.message)).finally(() => setBusy(false)); } })
      .catch(() => setView(inFile.current));
  }, [data.generatedAt]);  // eslint-disable-line react-hooks/exhaustive-deps

  const plan = view?.plan;
  if (!plan || !plan.weeks?.length) {  // un plan sin semanas no se puede pintar: se trata como si no hubiera
    const creating = busy || view?.job?.status === 'running';
    return (
      <Box>
        <PageHeader title="Plan" subtitle="Tu entrenador con IA: un plan hecho a tu medida que aprende de ti cada semana" />
        {creating ? (
          <Card sx={{ ...CARD_SX, maxWidth: 720 }}>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
              <CircularProgress size={28} />
              <Box>
                <Typography variant="h6">Tu coach está diseñando tu plan</Typography>
                <Typography color="text.secondary">Revisa tu historial y tu objetivo semana a semana. Tarda 1-3 minutos; aparecerá aquí solo.</Typography>
              </Box>
            </Stack>
          </Card>
        ) : (
          <>
            {err && <Alert severity="error" sx={{ mb: 2, maxWidth: 720 }}>{err}</Alert>}
            <CreateForm onDone={setView} />
          </>
        )}
      </Box>
    );
  }

  const todayIso = isoLocal(new Date());
  const week = plan.weeks.find((w) => { const e = toDate(w.start); e.setDate(e.getDate() + 6); return w.start <= todayIso && todayIso <= isoLocal(e); }) ?? plan.weeks[0];
  const weeksLeft = Math.max(0, Math.ceil((toDate(plan.raceDate).getTime() - Date.now()) / (7 * 864e5)));
  const wi = plan.weeks.indexOf(week);
  const done = plan.weeks.flatMap((w) => w.sessions).filter((s) => ['done', 'partial', 'missed'].includes(s.status));
  const compliance = done.length ? Math.round((100 * done.reduce((x, s) => x + (s.status === 'done' ? 1 : s.status === 'partial' ? 0.5 : 0), 0)) / done.length) : null;
  const pred = data.predictions.find((p) => p.distance === plan.goal);
  const real = data.paces && data.paces.source !== 'watch' ? data.paces.races.find((r) => r.distance === plan.goal)?.time : undefined;
  const tri = isTriGoal(plan.goal);
  const triPred = tri ? data.tri?.predictions.find((p) => p.name === plan.goal && p.total) : undefined;
  const load = weekLoad(week, tri);
  const t = view?.today;
  const wxBy: Record<string, WeatherDay> = Object.fromEntries((wx?.days ?? []).map((d) => [d.date, d]));

  const run = async (path: string, body: Record<string, unknown> = {}) => {
    setBusy(true); setErr(null);
    try { setView(await settle(await api(path, body))); } catch (e) { setErr((e as Error).message); setView(await api('./api/plan').catch(() => view)); }
    finally { setBusy(false); setCancelling(false); }
  };
  const ask = (title: string, text: string, action: () => void, danger?: string) => setConfirm({ title, text, action, danger });

  return (
    <Box>
      <PageHeader title="Plan" subtitle={`${plan.goal} · ${dateLong(toDate(plan.raceDate))}`}
        corner={online ? (
          <>
            <Tooltip title="Ver el plan en tu calendario"><IconButton data-new="calendar" data-t="calendario" onClick={() => setCalOpen(true)} aria-label="Calendario"><CalendarMonthOutlined /></IconButton></Tooltip>
            <Tooltip title="Borrar plan"><IconButton aria-label="Borrar plan" disabled={busy} onClick={() => ask('¿Borrar el plan?', 'Se guarda una copia en el historial. Para tener otro tendrás que crearlo de nuevo.', () => run('./api/plan/delete'), 'Borrar')}><DeleteOutlineRounded /></IconButton></Tooltip>
          </>
        ) : undefined}
        action={online ? (
            <Button variant="outlined" startIcon={busy ? <CircularProgress size={16} /> : <TuneRounded />} disabled={busy}
              onClick={() => ask('¿Reajustar el plan ahora?', 'El coach revisa tus últimos datos y rehace las semanas que quedan. Tarda 1-3 minutos.' + (isOwner ? ' Gasta unos 0,25-0,50 $ de tu tope de IA.' : '') + ' Ya se reajusta solo cada lunes.', () => run('./api/plan/adapt'))}>{busy ? 'Reajustando…' : 'Reajustar ahora'}</Button>
        ) : undefined} />
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
      <CalendarDialog open={calOpen} onClose={() => setCalOpen(false)} />
      {online && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2, flexWrap: 'wrap', rowGap: 1 }}>
          <Typography variant="body2" color="text.secondary">Nivel del plan</Typography>
          <Seg size="small" value={plan.ambition ?? 'realista'} disabled={busy}
            onChange={(_, v) => v && v !== (plan.ambition ?? 'realista') && ask(v === 'exigente' ? '¿Pasar al modo exigente?' : '¿Pasar al modo realista?',
              (v === 'exigente' ? 'Mantiene tu objetivo, sube el volumen y pone 2 sesiones de calidad por semana.' : 'Prioriza llegar sano y ajusta el objetivo si no es realista.')
              + ' Se reajusta todo el plan: tarda 1-3 minutos.' + (isOwner ? ' Gasta unos 0,25-0,50 $ de tu tope de IA.' : ''), () => run('./api/plan/ambition', { ambition: v }))}>
            <ToggleButton value="realista">Realista</ToggleButton>
            <ToggleButton value="exigente"><LocalFireDepartmentRounded sx={{ fontSize: 16, mr: 0.5 }} />Exigente</ToggleButton>
          </Seg>
          {busy && (
            <Stack role="status" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <CircularProgress size={14} />
              <Typography variant="caption" color="text.secondary">{cancelling ? 'Cancelando…' : 'Reajustando el plan (1-3 min)…'}</Typography>
              <Button size="small" color="error" onClick={cancel} disabled={cancelling} sx={{ minWidth: 0 }}>Cancelar</Button>
            </Stack>
          )}
        </Stack>
      )}

      <ConfirmDialog ask={confirm} close={() => setConfirm(null)} />

      {/* resumen */}
      <Card sx={{ ...CARD_SX, mb: 2 }}>
        <Box sx={{ display: 'grid', gap: { xs: 2, sm: 3 }, gridTemplateColumns: { xs: cols(2), md: 'repeat(4, 1fr)' } }}>
          <Box><Typography variant="caption" color="text.secondary">Faltan</Typography>
            <Typography sx={{ fontSize: { xs: 20, sm: 28 }, fontWeight: 500, lineHeight: 1.25 }}>{weeksLeft} semanas</Typography>
            <Typography variant="caption" color="text.secondary">semana {wi + 1} de {plan.weeks.length}</Typography></Box>
          <Box><Typography variant="caption" color="text.secondary">Objetivo</Typography>
            <Typography sx={{ fontSize: { xs: 20, sm: 28 }, fontWeight: 500, lineHeight: 1.25 }}>{plan.goalTime || 'Terminar bien'}</Typography>
            {(real || pred) && <Typography variant="caption" color="text.secondary">{real ? `Hoy harías unas ${duration(real)}` : `Tu VO2max apunta a ${duration(pred!.predicted)}`}</Typography>}
            {triPred && <Typography variant="caption" color="text.secondary">Hoy harías unas {duration(triPred.total)}</Typography>}</Box>
          <Box><Typography variant="caption" color="text.secondary">Cumplimiento</Typography>
            <Typography sx={{ fontSize: { xs: 20, sm: 28 }, fontWeight: 500, lineHeight: 1.25 }}>{compliance == null ? '–' : `${compliance} %`}</Typography>
            <Typography variant="caption" color="text.secondary">{done.length} sesiones pasadas</Typography></Box>
          <Box><Typography variant="caption" color="text.secondary">Esta semana</Typography>
            <Typography sx={{ fontSize: { xs: 20, sm: 28 }, fontWeight: 500, lineHeight: 1.25 }}>{dec1(load.done)} / {dec1(load.plan)} {load.u}</Typography>
            <Box role="progressbar" aria-label="Hecho de esta semana" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, (load.done / (load.plan || 1)) * 100))}
              sx={{ mt: 1, height: 6, borderRadius: 999, bgcolor: alpha('#808080', 0.15), overflow: 'hidden' }}>
              <Box sx={{ height: '100%', borderRadius: 999, bgcolor: 'primary.main', width: `${Math.min(100, (load.done / (load.plan || 1)) * 100)}%` }} />
            </Box></Box>
        </Box>
        <Box sx={{ mt: 2.5, pt: 2, borderTop: 1, borderColor: 'divider' }}>
          <Typography color="text.secondary" sx={{ fontSize: { xs: 14, sm: 16 }, ...(moreSummary ? {} : { display: '-webkit-box', WebkitLineClamp: { xs: 4, md: 'unset' }, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }}>
            <Rich>{plan.summary}</Rich>
          </Typography>
          <Button size="small" onClick={() => setMoreSummary((m) => !m)} sx={{ display: { md: 'none' }, mt: 0.5, ml: -1 }}>
            {moreSummary ? 'Leer menos' : 'Leer más'}
          </Button>
          <Useful id="plan" />
        </Box>
      </Card>

      {/* hoy */}
      {t && (
        <Card sx={{ ...CARD_SX, mb: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
            <Box sx={{ flex: 1 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
                <Typography variant="overline" color="text.secondary">Hoy</Typography><SessionChip s={t.session} />
              </Stack>
              <Typography variant="h5">{t.session.title}</Typography>
              <Typography color="text.secondary">{[plannedText(t.session), t.session.target].filter(Boolean).join(' · ')}</Typography>
              <Typography sx={{ mt: 1, color: 'text.secondary', '& b': { color: 'text.primary' } }}><Rich>{t.session.description}</Rich></Typography>
              <WeatherNote s={t.session} sx={{ mt: 1, fontSize: 13 }} />
              {t.session.timeWarn && <Box sx={{ mt: 1 }}><TimeTag warn={t.session.timeWarn} /></Box>}
              {t.session.redo_from && <Typography variant="caption" sx={{ display: 'block', mt: 1, fontWeight: 600, color: BRAND_INK }}>Retomado del {dateFmt(toDate(t.session.redo_from), { weekday: 'long', day: 'numeric' })} · <Box component="button" type="button" onClick={() => setSel(t.session)} sx={{ font: 'inherit', color: 'inherit', p: 0, border: 0, bgcolor: 'transparent', textDecoration: 'underline', cursor: 'pointer' }}>deshacer</Box></Typography>}
              <WorkoutView s={t.session} refs={refs} />
            </Box>
            {(t.tip || t.weatherTip || t.bestWindow) && (
              <Stack spacing={1.5} sx={{ maxWidth: { md: 360 } }}>
                {t.tip && (
                  <Box sx={{ p: 2, borderRadius: R.box, bgcolor: 'action.hover' }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 600 }}>Según tu preparación</Typography>
                    <Typography><Rich>{t.tip}</Rich></Typography>
                  </Box>
                )}
                {(t.weatherTip || t.bestWindow) && (
                  <Box data-new="weather-tip" sx={{ p: 2, borderRadius: R.box, bgcolor: 'action.hover' }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Según el tiempo</Typography>
                      <WeatherBadge d={wxBy[t.session.date]} compact />
                    </Stack>
                    {t.weatherTip ? <Typography><Rich>{t.weatherTip}</Rich></Typography>
                      : t.bestWindow && <Typography>Mejor franja para {t.session.type === 'bike' || t.session.type === 'brick' ? 'la bici' : 'correr'}: <b>{t.bestWindow.from}-{t.bestWindow.to}</b>{t.bestWindow.temp != null ? ` (${t.bestWindow.temp} °C)` : ''}.</Typography>}
                  </Box>
                )}
              </Stack>
            )}
          </Stack>
        </Card>
      )}

      <SessionDialog s={sel} refs={refs} todayIso={todayIso} go={go} onClose={() => setSel(null)}
        onRedo={async (x) => setView(await api('./api/plan/redo', { date: x.date, type: x.type, today: todayIso }))}
        onUndo={async () => setView(await api('./api/plan/redo-undo', { today: todayIso }))} />
      <WatchDialog open={watchOpen} onClose={() => setWatchOpen(false)} weekStart={week.start} sessions={week.sessions} onView={setView} refs={refs} tri={tri} />

      {/* semana: queda por debajo de la primera pantalla */}
      <Below height={640}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, rowGap: 1, mt: 4, mb: 1.5 }}>
        <Box sx={{ flex: room(140, 12), minWidth: 0 }}>
          <Typography variant="h6" component="h2">Semana {wi + 1}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ textWrap: 'pretty' }}>{focusText(week.focus)}</Typography>
        </Box>
        <Button variant="outlined" size="small" startIcon={<WatchRounded />} data-t="reloj" onClick={() => setWatchOpen(true)}
          sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>Pasar al reloj</Button>
      </Stack>
      {small ? (
        <Card data-new="compliance" sx={{ ...CARD_SX, p: 0.5 }}>
          {week.sessions.map((s, i) => <DayRow key={`${s.date}-${s.type}`} s={s} onOpen={() => setSel(s)} first={i === 0} wx={wxBy[s.date]} />)}
        </Card>
      ) : (
        <Box data-new="compliance" sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { sm: 'repeat(4, 1fr)', lg: 'repeat(7, 1fr)' } }}>
          {/* en pantalla grande, una columna por día: la segunda sesión del día va debajo de la primera */}
          {[...new Set(week.sessions.map((s) => s.date))].flatMap((d, col) => week.sessions.filter((s) => s.date === d).map((s, row) => (
            <Box key={`${s.date}-${s.type}`} sx={{ display: 'grid', minWidth: 0, gridColumn: { lg: col + 1 }, gridRow: { lg: row + 1 } }}>
              <DayCard s={s} onOpen={() => setSel(s)} go={go} onSaved={setView} wx={wxBy[s.date]} sets={(id) => data.activities.find((x) => x.id === id)?.sets} />
            </Box>
          )))}
        </Box>
      )}

      </Below>

      <PlanBelow data={data} plan={plan} tri={tri} todayIso={todayIso} busy={busy} avail={avail} wx={wx} onOpen={setSel}
        onAvail={(a, c) => { setAvail(a); if (c) setView((v) => ({ ...c, job: v?.job })); }}
        onWeather={(w, c) => { setWx(w); if (c) setView((v) => ({ ...c, job: v?.job })); }}
        onReplan={() => ask('¿Reajustar el plan con tu tiempo?', 'El coach rehace las semanas que quedan para que cada sesión quepa en el tiempo que tienes (y mira la previsión del tiempo). Tarda 1-3 minutos.' + (isOwner ? ' Gasta unos 0,25-0,50 $ de tu tope de IA.' : ''), () => run('./api/plan/adapt'))} />
    </Box>
  );
}

/** El foco de la semana sin los kilómetros del final: ya salen a la derecha. */
export const focusText = (s: string) => s.replace(/\s*[·,(–-]?\s*\d+(?:[.,]\d+)?\s*km\)?\.?$/i, '') || s;

