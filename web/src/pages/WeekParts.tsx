// Tus objetivos y tu semana pasada: salen en «Semana» (TodayMore.tsx).
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { isoLocal, streaks, type GarminData } from '../data';
import { int } from '../format';
import { cols, CATEGORY, useResolvedMode } from '../theme';
import { Figure, TONE } from '../figures';
import { CARD_SX } from '../ui';

// ------------------------------------------------------------------ objetivos y rachas
/** Lo que llevas de un objetivo: un punto por noche, día o sesión; si son muchos, una línea que se llena. */
function Pips({ value, max, color }: { value: number; max: number; color: string }) {
  if (max > 7) return (
    <Box aria-hidden sx={{ height: 14, display: 'flex', alignItems: 'center' }}>
      <Box sx={{ width: '100%', height: 4, borderRadius: 999, bgcolor: 'var(--block-off)' }}>
        <Box className="gs-grow-x" sx={{ width: `${Math.min(100, (value / max) * 100)}%`, height: '100%', borderRadius: 999, bgcolor: color }} />
      </Box>
    </Box>
  );
  return (
    <Box aria-hidden sx={{ display: 'flex', gap: '7px' }}>
      {Array.from({ length: max }, (_, i) => <Box key={i} sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: i < value ? color : 'transparent', border: '1px solid', borderColor: i < value ? color : 'text.disabled' }} />)}
    </Box>
  );
}

export function Goals({ data }: { data: GarminData }) {
  const mode = useResolvedMode();
  const days = data.days;
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const mon = isoLocal(monday);
  const week = days.filter((d) => d.d >= mon);
  const acts = data.activities.filter((a) => a.start.slice(0, 10) >= mon);
  const sleepOk = (d: (typeof days)[number]) => (d.sleepH == null ? null : d.sleepH >= 7);
  const stepsOk = (d: (typeof days)[number]) => (d.steps == null ? null : d.steps >= (d.stepGoal ?? 10000));
  const goals = [
    { key: 'sleep', label: 'Noches de 7 h', value: week.filter((d) => sleepOk(d)).length, max: 5, cat: 'sleep' as const,
      streak: streaks(days, sleepOk), unit: 'noches', sub: 'noches' },
    { key: 'steps', label: 'Objetivo de pasos', value: week.filter((d) => stepsOk(d)).length, max: 5, cat: 'activity' as const,
      streak: streaks(days, stepsOk), unit: 'días', sub: 'días' },
    { key: 'im', label: 'Intensidad', value: week.reduce((s, d) => s + (d.imMod ?? 0) + 2 * (d.imVig ?? 0), 0), max: 150,
      cat: 'energy' as const, sub: 'min' },
    { key: 'train', label: 'Entrenos', value: acts.length, max: 3, cat: 'training' as const, sub: 'sesiones' },
  ];
  return (
    <Box sx={{ display: 'grid', gap: { xs: 1.5, sm: 3 }, gridTemplateColumns: { xs: cols(2), lg: 'repeat(4, 1fr)' } }}>
      {goals.map((g) => {
        const color = CATEGORY[g.cat][mode];
        const done = g.value >= g.max;
        return (
          <Card key={g.key} sx={{ ...CARD_SX, p: { xs: 2, sm: 3 }, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            <Typography variant="body2" color="textSecondary" sx={{ lineHeight: 1.3 }}>{g.label}</Typography>
            <Figure value={int(g.value)} unit={`de ${int(g.max)} ${g.sub}`} size={30} />
            <Pips value={g.value} max={g.max} color={color} />
            <Typography variant="caption" color="textSecondary" sx={{ mt: 'auto', lineHeight: 1.35, color: done ? TONE.good : 'text.secondary' }}>
              {done ? 'Conseguido' : g.streak ? (g.streak.current ? `Racha de ${g.streak.current}` : data.partial ? 'Sin racha' : `Tu mejor racha: ${g.streak.best}`) : 'Meta semanal'}
            </Typography>
          </Card>
        );
      })}
    </Box>
  );
}

