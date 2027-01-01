// Tu día y Semana, lo que queda por debajo de la primera pantalla.
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Favorite from '@mui/icons-material/Favorite';
import MonitorHeart from '@mui/icons-material/MonitorHeart';
import SelfImprovement from '@mui/icons-material/SelfImprovement';
import Bolt from '@mui/icons-material/Bolt';
import Speed from '@mui/icons-material/Speed';
import FitnessCenter from '@mui/icons-material/FitnessCenter';
import { mean, type Activity, type GarminData, type Day } from '../data';
import { dateShort, int, dec1 } from '../format';
import { cols, useCat } from '../theme';
import { CARD_SX, SectionTitle } from '../ui';
import { MetricCard } from '../cards';
import { ActivityRow } from './sport';
import { WeekCard } from './WeekCard';
import { FoodTodayCard } from './foodToday';
import TodayCurve from './TodayCurve';
import { todayRows } from './todayRows';

function series(days: Day[], pick: (d: Day) => number | undefined, n = 30) {
  return days.slice(-n).map(pick).filter((v): v is number => v != null);
}

/** Valor del día frente a la media de los 30 días anteriores. */
function vs30(days: Day[], ref: Day | undefined, pick: (d: Day) => number | undefined) {
  if (!ref) return undefined;
  const i = days.indexOf(ref);
  const v = pick(ref);
  const m = mean(days.slice(Math.max(0, i - 30), i).map(pick));
  return v != null && m != null ? v - m : undefined;
}


/** Tu día, de la curva de hoy hacia abajo. */
export function DayBelow({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat();
  const days = data.days;
  const { latest, hrvDay, live } = todayRows(data);
  const isRun = (a: Activity) => a.group === 'Correr' || a.group === 'Cinta';  // VO2max solo de carrera
  const vo2 = [...data.activities].reverse().find((a) => a.vo2 != null && isRun(a));
  const imWeek = days.slice(-7).reduce((s, d) => s + (d.imMod ?? 0) + 2 * (d.imVig ?? 0), 0);
  const loadDay = days[days.length - 1];
  const hrvStatus = hrvDay?.hrv != null && hrvDay.hrvLow != null && hrvDay.hrvHigh != null
    ? hrvDay.hrv < hrvDay.hrvLow ? 'Por debajo de tu rango normal'
      : hrvDay.hrv > hrvDay.hrvHigh ? 'Por encima de tu rango normal' : 'Dentro de tu rango normal'
    : undefined;
  return (
    <>
      {(!!live?.bbSeries?.length || !!live?.hrSeries?.length) && (
        <TodayCurve bb={live?.bbSeries} hr={live?.hrSeries} asOf={live?.asOf} />
      )}

      <SectionTitle>Tus métricas</SectionTitle>
      <Box sx={{ display: 'grid', gap: { xs: 1.5, sm: 2 }, gridTemplateColumns: { xs: cols(2), lg: 'repeat(3, 1fr)' } }}>
        <MetricCard icon={<Favorite />} color={cat('heart')} label="FC en reposo" help="rhr" value={latest?.rhr != null ? int(latest.rhr) : '—'} unit={latest?.rhr != null ? 'lpm' : undefined}
          delta={(() => { const v = vs30(days, latest, (d) => d.rhr); return v != null ? { value: v, unit: 'lpm', goodWhen: 'down' as const } : undefined; })()}
          spark={series(days, (d) => d.rhr)} onClick={() => go('corazon')} />
        <MetricCard icon={<MonitorHeart />} color={cat('recovery')} label="HRV nocturna" help="hrv" value={hrvDay ? int(hrvDay.hrv) : '—'} unit={hrvDay ? 'ms' : undefined}
          caption={hrvDay ? hrvStatus : 'Sin datos de anoche'}
          spark={series(days, (d) => d.hrv)} onClick={() => go('corazon')} />
        <MetricCard icon={<SelfImprovement />} color={cat('stress')} label="Estrés medio" help="stress" value={latest?.stress != null ? int(latest.stress) : '—'} unit={latest?.stress != null ? '/ 100' : undefined}
          delta={(() => { const v = vs30(days, latest, (d) => d.stress); return v != null ? { value: v, goodWhen: 'down' as const } : undefined; })()}
          spark={series(days, (d) => d.stress)} onClick={() => go('corazon')} />
        <MetricCard icon={<Bolt />} color={cat('activity')} label="Intensidad · 7 días" help="intensity" value={int(imWeek)} unit="/ 150"
          caption={imWeek >= 150 ? 'Objetivo semanal cumplido' : `Te faltan ${int(150 - imWeek)} min para el objetivo de la OMS`}
          spark={days.slice(-30).map((d) => (d.imMod ?? 0) + 2 * (d.imVig ?? 0))} onClick={() => go('actividad')} />
        <MetricCard icon={<Speed />} color={cat('training')} label="VO2max" help="vo2max" value={dec1(vo2?.vo2)} unit="ml/kg/min"
          caption={vo2 ? `Última estimación del reloj · ${dateShort(new Date(vo2.start))}` : undefined}
          spark={data.activities.filter((a) => a.vo2 != null && isRun(a)).slice(-30).map((a) => a.vo2!)} onClick={() => go('entreno')} />
        <MetricCard icon={<FitnessCenter />} color={cat('training')} label="Forma física (CTL)" help="ctl" value={int(loadDay?.ctl)}
          caption={loadDay?.acwr != null ? `Carga 7 d / 28 d: ${dec1(loadDay.acwr)}` : 'Sin carga reciente'}
          spark={series(days, (d) => d.ctl, 90)} onClick={() => go('entreno')} />
      </Box>

      <SectionTitle>Comida</SectionTitle>
      <FoodTodayCard go={go} mt={0} />
    </>
  );
}

/** Semana, de la semana pasada hacia abajo. */
export function WeekBelow({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const recent = [...data.activities].reverse().slice(0, 5);
  return (
    <>
      <SectionTitle>Tu semana pasada</SectionTitle>
      <WeekCard data={data} />

      <SectionTitle>Actividades recientes</SectionTitle>
      <Card sx={{ ...CARD_SX, py: { xs: 0.5, sm: 1 } }}>
        {recent.map((a, i) => <ActivityRow key={a.id} a={a} first={!i} onOpen={() => go(`act-${a.id}`)} />)}
      </Card>
    </>
  );
}
