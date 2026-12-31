import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { LineChart } from '../later';
import { useCat } from '../theme';
import { CARD_SX } from '../ui';
import { chartSx } from '../cards';

const minutes = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;

/** Tu energía y tu pulso de hoy, hora a hora (lo que el reloj ha mandado hasta ahora). */
export default function TodayCurve({ bb, hr, asOf }: { bb?: [string, number][]; hr?: [string, number][]; asOf?: string }) {
  const cat = useCat();
  if (!bb?.length && !hr?.length) return null;
  const xs = [...new Set([...(bb ?? []), ...(hr ?? [])].map((p) => minutes(p[0])))].sort((a, b) => a - b);
  const pick = (s?: [string, number][]) => { const m = new Map((s ?? []).map((p) => [minutes(p[0]), p[1]])); return xs.map((x) => m.get(x) ?? null); };
  return (
    <Card sx={{ ...CARD_SX, mt: 2 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="subtitle1">Tu día, hora a hora</Typography>
        {asOf && <Typography variant="caption" color="text.secondary">hasta las {asOf}</Typography>}
      </Stack>
      <LineChart height={190} sx={chartSx} grid={{ horizontal: true }} margin={{ left: 0, right: 0, top: 16, bottom: 0 }}
        xAxis={[{ data: xs, scaleType: 'linear', min: 0, max: Math.max(24 * 60, xs[xs.length - 1] ?? 0), disableLine: true, disableTicks: true,
          tickInterval: [0, 360, 720, 1080, 1440], valueFormatter: (v: number) => hhmm(v) }]}
        yAxis={[{ id: 'bb', min: 0, max: 100, disableLine: true, disableTicks: true, width: 32 },
          { id: 'hr', position: 'right', disableLine: true, disableTicks: true, width: 36 }]}
        series={[
          ...(bb?.length ? [{ data: pick(bb), yAxisId: 'bb', label: 'Body Battery', color: cat('energy'), connectNulls: true, showMark: true, curve: 'linear' as const, valueFormatter: (v: number | null) => (v == null ? '–' : `${v}`) }] : []),
          ...(hr?.length ? [{ data: pick(hr), yAxisId: 'hr', label: 'Pulso', color: cat('heart'), connectNulls: true, showMark: false, curve: 'monotoneX' as const, valueFormatter: (v: number | null) => (v == null ? '–' : `${v} lpm`) }] : []),
        ]} />
    </Card>
  );
}
