// Tus objetivos y tu semana pasada: salen en «Semana» (TodayMore.tsx).
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Ring } from '../miniCharts';
import LocalFireDepartmentRounded from '@mui/icons-material/LocalFireDepartmentRounded';
import { isoLocal, streaks, type GarminData } from '../data';
import { int } from '../format';
import { cols, CATEGORY, useResolvedMode, fs } from '../theme';
import { CARD_SX } from '../ui';

// ------------------------------------------------------------------ objetivos y rachas
function MiniRing({ value, max, color, center, sub }: { value: number; max: number; color: string; center: string; sub: string }) {
  const narrow = useMediaQuery(useTheme().breakpoints.down('sm'));
  const size = narrow ? 100 : 116;
  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <Ring size={size} value={value} max={max} color={color} track={alpha(color, 0.16)} thick={0.16} />
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center', px: 2.5 }}>
        <Typography sx={{ fontSize: center.length > 5 ? `min(${fs(17)}, 19px)` : center.length > 3 ? `min(${fs(20)}, 24px)` : `min(${fs(22)}, 28px)`, fontWeight: 600, lineHeight: 1.1, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{center}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.2, fontSize: `min(${fs(13)}, 14.5px)` }}>{sub}</Typography>
      </Box>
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
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: cols(2), lg: 'repeat(4, 1fr)' } }}>
      {goals.map((g) => {
        const color = CATEGORY[g.cat][mode];
        const done = g.value >= g.max;
        const left = Math.max(0, g.max - g.value);
        return (
          <Card key={g.key} sx={{ ...CARD_SX, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 1.5 }}>
            <MiniRing value={g.value} max={g.max} color={color} center={`${int(g.value)}/${int(g.max)}`} sub={g.sub} />
            <Typography variant="subtitle2" sx={{ maxWidth: '100%', textWrap: 'balance', lineHeight: 1.3 }}>{g.label}</Typography>
            <Typography variant="body2" sx={{ maxWidth: '100%', textWrap: 'balance', lineHeight: 1.3, color: done ? 'success.main' : 'text.secondary', fontWeight: done ? 500 : 400 }}>
              {done ? '¡Conseguido!' : `Faltan ${int(left)} ${g.sub}`}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 'auto', maxWidth: '100%', textWrap: 'balance', lineHeight: 1.35 }}>
              {g.streak ? (
                <>
                  <LocalFireDepartmentRounded sx={{ fontSize: 14, verticalAlign: '-3px', mr: 0.25, color: g.streak.current ? '#E8710A' : 'text.disabled' }} />
                  Racha {g.streak.current} {data.partial ? '' : ` · mejor ${g.streak.best}`}
                </>
              ) : 'Meta semanal'}
            </Typography>
          </Card>
        );
      })}
    </Box>
  );
}

