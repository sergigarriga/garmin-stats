// Hoy, de «Tus opciones» hacia abajo: lo que no cabe en la primera pantalla. Va aparte para que lo de arriba salga antes.
import { lazy, Suspense } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import BatteryChargingFull from '@mui/icons-material/BatteryChargingFull';
import Bedtime from '@mui/icons-material/Bedtime';
import DirectionsRunRounded from '@mui/icons-material/DirectionsRunRounded';
import DirectionsWalk from '@mui/icons-material/DirectionsWalk';
import { mean, useNow, type Activity, type GarminData } from '../data';
import { dateShort, distOf, hm, hmShort, int, dec1, speedOf, speedText } from '../format';
import { R, SPORTS, useCat, useResolvedMode } from '../theme';
import { CARD_SX, IconBubble, SectionTitle, press } from '../ui';
import { RingCard } from '../cards';
import { SportIcon } from './sport';
import { Rich } from '../rich';
import { GoalOddsCard } from '../goalOdds';
import { WeatherIcon } from './weather';
import { BRAND_INK, brandTint } from '../brand/colors';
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
      ...CARD_SX, mt: 2, cursor: 'pointer',
      '@media (hover: hover)': { '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 6px 20px rgba(0,0,0,.06)' } },
      '&:active': { transform: 'scale(0.99)' },
    }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <IconBubble color={color}><SportIcon group={a.group} /></IconBubble>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary">Tu último entreno · {dayLabel(a.start)}</Typography>
          <Typography variant="subtitle1" sx={{ lineHeight: 1.3 }}>{a.name ?? a.group}</Typography>
        </Box>
      </Stack>
      {stats.length > 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${stats.length}, 1fr)`, gap: 1, mt: 2 }}>
          {stats.map((x, i) => (
            <Box key={i}>
              <Typography component="span" sx={{ fontSize: 20, fontWeight: 600 }}>{x.v}</Typography>
              {x.u && <Typography component="span" variant="body2" color="text.secondary"> {x.u}</Typography>}
            </Box>
          ))}
        </Box>
      )}
      {text && (
        <Box sx={{ mt: 2, p: 1.5, borderRadius: R.box, display: 'flex', gap: 1, alignItems: 'flex-start',
          bgcolor: brandTint(8) }}>
          {ai && <AutoAwesomeRounded sx={{ fontSize: 18, color: BRAND_INK, mt: '2px', flexShrink: 0 }} />}
          <Typography variant="body2"><Rich>{text}</Rich></Typography>
        </Box>
      )}
    </Card>
  );
}

export default function TodayBelow({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat();
  const { latest, night, live } = todayRows(data);
  const now = useNow(60_000);
  const bbNow = live?.bbNow ?? latest?.bbNow;
  // El reloj solo manda datos cuando se sincroniza con el móvil: si hace rato, se avisa.
  const staleMin = live?.asOf ? now.getHours() * 60 + now.getMinutes() - minutes(live.asOf) : null;
  return (
    <>
      <GoalOddsCard data={data} go={go} />
      {data.coach?.today && (
        <Card {...press(() => go('plan'))} sx={{
          ...CARD_SX, mb: 2, py: 2, cursor: 'pointer', display: 'flex', gap: 2, alignItems: 'center',
          '@media (hover: hover)': { '&:hover': { transform: 'translateY(-2px)', boxShadow: '0 6px 20px rgba(0,0,0,.06)' } },
          '&:active': { transform: 'scale(0.99)' },
        }}>
          <IconBubble color={cat('training')}><DirectionsRunRounded /></IconBubble>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="overline" color="text.secondary">Hoy en tu plan</Typography>
            <Typography variant="subtitle1">{data.coach.today.session.title}{data.coach.today.session.distance_km ? ` · ${dec1(data.coach.today.session.distance_km)} km` : ''}</Typography>
            {data.coach.today.tip && <Typography variant="body2" color="text.secondary"><Rich>{data.coach.today.tip}</Rich></Typography>}
            {(() => {
              const t = data.coach!.today!;
              const w = t.bestWindow;
              if (!t.weatherTip && !w) return null;
              return (
                <Typography data-new="today-weather" variant="body2" color="text.secondary" component="div"
                  sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mt: 0.5, '& b': { color: 'text.primary' } }}>
                  <Box sx={{ mt: '1px', flexShrink: 0, display: 'flex' }}><WeatherIcon code={t.weather?.code} size={17} /></Box>
                  <span>{t.weatherTip ? <Rich>{t.weatherTip}</Rich>
                    : <>Mejor franja para correr: <b>{w!.from}-{w!.to}</b>{w!.temp != null ? ` (${w!.temp} °C)` : ''}{t.weather?.text ? ` · ${t.weather.text.toLowerCase()}` : ''}.</>}</span>
                </Typography>
              );
            })()}
          </Box>
        </Card>
      )}
      <Box sx={{ display: 'grid', gap: { xs: 1, sm: 2 }, gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <RingCard icon={<DirectionsWalk />} color={cat('activity')} label="Pasos" help="steps"
          value={latest?.steps ?? 0} max={latest?.stepGoal ?? 10000}
          center={latest?.steps != null ? int(latest.steps) : '—'} sub={latest ? `de ${int(latest.stepGoal ?? 10000)}` : 'sin datos'}
          caption={latest ? 'Hoy' : 'Sincroniza el reloj'} />
        <RingCard icon={<Bedtime />} color={cat('sleep')} label="Sueño" help="sleepScore"
          value={night?.sleepScore ?? 0} max={100}
          center={night?.sleepH != null ? hm(night.sleepH).replace(' min', '') : '—'}
          sub={night ? (night.sleepScore != null ? `Puntuación ${night.sleepScore}` : undefined) : 'sin datos'}
          caption={night ? 'Anoche' : 'Sin datos de anoche'} />
        <Box data-new="energy" sx={{ height: '100%', minWidth: 0 }}><RingCard icon={<BatteryChargingFull />} color={cat('energy')} label="Body Battery" help="bodyBattery"
          value={bbNow ?? 0} max={100}
          center={bbNow != null ? int(bbNow) : '—'} sub={bbNow != null ? (live?.asOf ? `ahora · ${live.asOf}` : 'ahora') : 'sin datos'}
          caption={latest?.bbMax != null ? `Máximo ${latest.bbMax} · mínimo ${latest.bbMin ?? '–'}` : 'Sin datos de hoy'} /></Box>
      </Box>
      {staleMin != null && staleMin > 90 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          El último dato del reloj es de las {live!.asOf}. Garmin solo recibe datos nuevos cuando el reloj se sincroniza con
          el móvil: abre Garmin Connect y después pulsa actualizar.
        </Typography>
      )}

      <LastWorkoutCard data={data} go={go} />

      <SectionTitle>Cómo estás</SectionTitle>
      <Suspense fallback={<Card sx={{ ...CARD_SX, mb: 2, height: 420 }} />}><CheckIn data={data} /><Replay name="injury-add" /></Suspense>
    </>
  );
}
