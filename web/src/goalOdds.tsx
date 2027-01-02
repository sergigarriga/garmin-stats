// "Tus opciones": probabilidad real de llegar al tiempo objetivo, con su evolución día a día.
// El cálculo está en src/garmin_stats/odds.py (VDOT actual + mejora esperada según cumples el plan ± incertidumbre).
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { toDate, type GarminData } from './data';
import { dateFmt, dec1, duration } from './format';
import { CATEGORY, useResolvedMode, room } from './theme';
import { Dots, Label, TONE } from './figures';
import { CARD_SX, press } from './ui';

// Mismos colores que la tarjeta de Preparación: así las dos se leen igual.
const COLORS = { low: CATEGORY.heart, mid: CATEGORY.stress, high: CATEGORY.activity };

function Spark({ hist, color }: { hist: { d: string; pct: number }[]; color: string }) {
  if (hist.length < 2) return null;
  const w = 100, h = 26, pad = 3;
  // Escala propia (con un mínimo de 10 puntos de margen) para que se vea la tendencia y no una raya plana.
  const lo = Math.min(...hist.map((x) => x.pct)), hi = Math.max(...hist.map((x) => x.pct));
  const mid = (lo + hi) / 2, span = Math.max(hi - lo, 10);
  const pts = hist.map((x, i) => `${(i / (hist.length - 1)) * w},${pad + (h - 2 * pad) * (1 - (x.pct - (mid - span / 2)) / span)}`).join(' ');
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden style={{ display: 'block', marginTop: 20 }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export function GoalOddsCard({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const mode = useResolvedMode();
  const o = data.goalOdds;
  if (!o) return null;
  const tone = o.pct >= 65 ? 'high' : o.pct >= 35 ? 'mid' : 'low';
  const color = COLORS[tone][mode];
  const hist = o.history ?? [];
  const weekAgo = hist.length > 1 ? hist[Math.max(0, hist.length - 8)] : null;
  const delta = weekAgo ? o.pct - weekAgo.pct : null;
  const verdict = o.pct >= 65 ? 'Vas bien encaminado' : o.pct >= 35 ? 'Posible, pero hay que cumplir' : 'Ahora mismo, difícil';
  const raceDay = dateFmt(toDate(o.raceDate), { day: 'numeric', month: 'short' }).replace('.', '');
  return (
    <Card {...press(() => go('plan'))} sx={{ ...CARD_SX, mb: 3, cursor: 'pointer' }}>
      <Label component="h2" note={`${o.goal} en ${o.goalTime}`}>Tus opciones</Label>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2.5, rowGap: 1.5, mt: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.75 }}>
          <Dots label={`${o.pct} por ciento`}>{o.pct}</Dots>
          <Typography component="span" color="textSecondary" sx={{ mb: '-3px' }}>%</Typography>
        </Box>
        <Box sx={{ flex: room(150, 12), minWidth: 0 }}>
          <Typography sx={{ color, lineHeight: 1.3 }}>{verdict}</Typography>
          <Typography color="textSecondary" sx={{ lineHeight: 1.4, '& b': { fontWeight: 400, color: 'text.primary' } }}>
            Previsión el {raceDay}: <b>{duration(o.predictedS)}</b>
          </Typography>
        </Box>
      </Box>
      <Spark hist={hist} color={color} />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mt: 1 }}>
        <Typography variant="caption" color="textSecondary">Hoy, {duration(o.nowS)}. Faltan {o.daysLeft} días</Typography>
        {delta != null && delta !== 0 && <Typography variant="caption" sx={{ color: delta > 0 ? TONE.good : TONE.watch }}>{delta > 0 ? '▲' : '▼'} {Math.abs(delta)} en 7 días</Typography>}
      </Box>
      <Typography variant="body2" color="textSecondary" sx={{ mt: 2, pt: 2, borderTop: '1px solid var(--hair)', textWrap: 'pretty', '& b': { color: 'text.primary', fontWeight: 400 } }}>
        {o.needVdot == null || o.gain == null ? <>{o.adherence != null ? `Cumples el ${o.adherence} % del plan.` : 'Cumplir el plan es lo que más lo mueve.'}</> : <>
        Necesitas nivel <b>{dec1(o.needVdot)}</b> y tienes <b>{dec1(o.vdot)}</b>.
        {o.gain > 0 ? <> Si sigues {o.adherence != null ? `cumpliendo el ${o.adherence} % del plan` : 'el plan'}, ganarías unos <b>{dec1(o.gain)}</b>.</>
          : <> Cumplir el plan es lo que lo sube.</>}</>}
      </Typography>
    </Card>
  );
}
