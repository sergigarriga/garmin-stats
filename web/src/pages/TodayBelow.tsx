// Hoy, de la sesión del plan hacia abajo: lo que no cabe en la primera pantalla. Va aparte para que lo de arriba salga antes.
import { lazy, Suspense } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import { mean, sessionToday, useNow, type Activity, type GarminData } from '../data';
import { dateShort, distOf, hm, hmShort, int, dec1, speedOf, speedText } from '../format';
import { cols, SPORTS, useCat, useResolvedMode } from '../theme';
import { Figure, Label, Stats } from '../figures';
import type { HelpKey } from '../glossary';
import { CARD_SX, InfoTip, press } from '../ui';
import { SportIcon } from './sport';
import { Rich } from '../rich';
import { GoalOddsCard } from '../goalOdds';
import { WeatherIcon } from './weather';
import { BRAND_INK } from '../brand/colors';
import { todayRows } from './todayRows';
import { Replay } from '../early';

const CheckIn = lazy(() => import('./Wellness').then((m) => ({ default: m.CheckIn })));

const minutes = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };

const dayLabel = (iso: string) => {
  const d = new Date(iso); const t = new Date();
  const diff = Math.round((new Date(t.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  return diff === 0 ? 'Hoy' : diff === 1 ? 'Ayer' : diff < 7 ? `Hace ${diff} días` : dateShort(d);
};

/** Frase de respaldo (sin IA): el último entreno frente a la media de los parecidos de los 90 días anteriores. */
function ruleInsight(acts: Activity[]): string | null {
  const a = acts[acts.length - 1];
  const since = new Date(a.start).getTime() - 90 * 864e5;
  const same = acts.slice(0, -1).filter((x) => x.group === a.group && new Date(x.start).getTime() >= since);
  if (same.length < 2) return null;
  const avg = (k: 'pace' | 'km' | 'min' | 'hr') => mean(same.map((x) => x[k]));
  const p = avg('pace');
  const sp = speedText(a);
  if (a.pace && p && sp) {
    // Cada deporte con su unidad: km/h en bici, s/100 m nadando y s/km en el resto
    const what = a.group === 'Bici' ? 'Media' : 'Ritmo';
    const diff = a.group === 'Bici' ? 60 / a.pace - 60 / p : a.group === 'Natación' ? (p - a.pace) * 6 : (p - a.pace) * 60;
    const small = a.group === 'Bici' ? 0.5 : a.group === 'Natación' ? 2 : 5;
    const by = a.group === 'Bici' ? `${dec1(Math.abs(diff))} km/h` : `${int(Math.abs(diff))} ${a.group === 'Natación' ? 's/100 m' : 's/km'}`;
    if (Math.abs(diff) >= small) return `${what} ${sp}: ${by} ${diff > 0 ? 'más rápido' : 'más lento'} que tu media de ${a.group === 'Correr' ? 'carrera' : a.group.toLowerCase()} de los últimos 3 meses.`;
    return `${what} ${sp}, en tu línea de los últimos 3 meses.`;
  }
  const m = avg('min');
  if (a.min && m) {
    const d = Math.round(a.min - m);
    return Math.abs(d) >= 5 ? `${int(a.min)} min: ${Math.abs(d)} min ${d > 0 ? 'más' : 'menos'} que tu sesión media de los últimos 3 meses.` : `${int(a.min)} min, como tu sesión habitual.`;
  }
  return null;
}

/** Rótulo con su «?». */
const Help = ({ k, children }: { k: HelpKey; children: string }) => <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>{children}<Box component="span" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}><InfoTip k={k} /></Box></Box>;
/** Cuánto llevas: una línea fina en el color de su categoría. */
const Progress = ({ value, max, color }: { value: number; max: number; color: string }) => (
  <Box aria-hidden sx={{ height: 3, borderRadius: 999, bgcolor: 'var(--block-off)', mt: 1.25 }}>
    <Box className="gs-grow-x" sx={{ width: `${Math.min(100, (value / (max || 1)) * 100)}%`, height: '100%', borderRadius: 999, bgcolor: color }} />
  </Box>
);

/** Tu último entreno con los datos clave y un comentario de la IA (o una frase por reglas si no hay IA). */
function LastWorkoutCard({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat();
  const mode = useResolvedMode();
  const a = data.activities[data.activities.length - 1];
  if (!a) return null;
  const ai = data.ai?.last_workout && data.ai.last_workout_id === a.id ? data.ai.last_workout : null;
  const text = ai ?? ruleInsight(data.activities);
  const color = SPORTS[a.group]?.[mode] ?? cat('activity');
  const stats = [
    distOf(a.group, a.km),
    a.min ? (a.min >= 60 ? { v: hmShort(a.min / 60), u: '' } : { v: int(a.min), u: 'min' }) : null,
    speedText(a) ? speedOf(a.group, a.pace) : null,
    a.hr ? { v: String(a.hr), u: 'lpm' } : null,
    !a.km && a.sets?.length ? { v: String(a.sets.length), u: 'series' } : null,
  ].filter((x): x is { v: string; u: string } => !!x).slice(0, 3);
  return (
    <Card {...press(() => go(`act-${a.id}`))} sx={{
      ...CARD_SX, cursor: 'pointer',
      '&:active': { transform: 'scale(0.99)' },
    }}>
      <Label component="h2" note={dayLabel(a.start)}>Tu último entreno</Label>
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', mt: 1.5 }}>
        <Box aria-hidden sx={{ color, display: 'flex', '& svg': { fontSize: '24px' } }}><SportIcon group={a.group} /></Box>
        <Typography variant="h6" component="h3" sx={{ minWidth: 0 }}>{a.name ?? a.group}</Typography>
      </Box>
      {stats.length > 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: cols(stats.length), gap: 1.5, mt: 2 }}>
          {stats.map((x, i) => <Figure key={i} value={x.v} unit={x.u} />)}
        </Box>
      )}
      {text && (
        <Box sx={{ mt: 2.5, pt: 2, borderTop: '1px solid var(--hair)', display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
          {ai && <AutoAwesomeRounded sx={{ fontSize: 20, color: BRAND_INK, mt: '1px', flexShrink: 0 }} />}
          <Typography color="textSecondary" sx={{ textWrap: 'pretty' }}><Rich>{text}</Rich></Typography>
        </Box>
      )}
    </Card>
  );
}

export default function TodayBelow({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat();
  const { latest, night, live } = todayRows(data);
  const now = useNow(60_000);
  const plan = sessionToday(data.coach);
  const bbNow = live?.bbNow ?? latest?.bbNow;
  // El reloj solo manda datos cuando se sincroniza con el móvil: si hace rato, se avisa.
  const staleMin = live?.asOf ? now.getHours() * 60 + now.getMinutes() - minutes(live.asOf) : null;
  return (
    <>
      {plan && (plan.tip || plan.weatherTip || plan.bestWindow) && (
        <Card {...press(() => go('plan'))} sx={{ ...CARD_SX, mb: 3, cursor: 'pointer', '&:active': { transform: 'scale(0.99)' } }}>
          <Label component="h2">Tu entreno de hoy</Label>
          {plan.tip && <Typography sx={{ mt: 1.25, textWrap: 'pretty' }}><Rich>{plan.tip}</Rich></Typography>}
          {(plan.weatherTip || plan.bestWindow) && (
            <Typography data-new="today-weather" color="textSecondary" component="div" sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', mt: 1.25, textWrap: 'pretty' }}>
              <Box sx={{ mt: '2px', flexShrink: 0, display: 'flex' }}><WeatherIcon code={plan.weather?.code} size={20} /></Box>
              <span>{plan.weatherTip ? <Rich>{plan.weatherTip}</Rich>
                : <>Mejor franja para correr: <Box component="b" sx={{ fontWeight: 400, color: 'text.primary' }}>{plan.bestWindow!.from}-{plan.bestWindow!.to}</Box>{plan.bestWindow!.temp != null ? ` (${plan.bestWindow!.temp} °C)` : ''}{plan.weather?.text ? ` · ${plan.weather.text.toLowerCase()}` : ''}.</>}</span>
            </Typography>
          )}
        </Card>
      )}
      <Box data-new="energy" sx={{ py: 3 }}>
        <Stats items={[
          { label: <Help k="steps">Pasos</Help>, value: latest?.steps != null ? int(latest.steps) : '—', note: latest?.steps != null ? `de ${int(latest.stepGoal ?? 10000)}` : 'sin datos aún',
            tone: latest?.steps != null && latest.steps >= (latest.stepGoal ?? 10000) ? 'good' : 'neutral', extra: <Progress value={latest?.steps ?? 0} max={latest?.stepGoal ?? 10000} color={cat('activity')} /> },
          { label: <Help k="sleepScore">Sueño</Help>, value: night?.sleepH != null ? hm(night.sleepH).replace(' min', '') : '—', note: night ? (night.sleepScore != null ? `nota ${night.sleepScore}` : 'anoche') : 'sin datos aún',
            extra: <Progress value={night?.sleepH ?? 0} max={night?.sleepNeedH ?? 7.5} color={cat('sleep')} /> },
          { label: <Help k="bodyBattery">Body Battery</Help>, value: bbNow != null ? int(bbNow) : '—', note: bbNow != null ? (live?.asOf ? `a las ${live.asOf}` : 'ahora') : 'sin datos aún',
            extra: <Progress value={bbNow ?? 0} max={100} color={cat('energy')} /> },
        ]} />
      </Box>
      {staleMin != null && staleMin > 90 && (
        <Typography variant="body2" color="textSecondary" sx={{ mt: 1.5 }}>
          Último dato del reloj: {live!.asOf}. Abre Garmin Connect para sincronizarlo y pulsa actualizar.
        </Typography>
      )}

      <Box sx={{ mt: 2 }}><GoalOddsCard data={data} go={go} /></Box>
      <LastWorkoutCard data={data} go={go} />

      <Box sx={{ mt: 3 }}><Suspense fallback={<Card sx={{ ...CARD_SX, mb: 3, height: 420 }} />}><CheckIn data={data} /><Replay name="injury-add" /></Suspense></Box>
    </>
  );
}
