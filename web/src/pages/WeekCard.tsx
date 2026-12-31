// Tu semana pasada frente a la anterior.
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import { toDate, type GarminData, type WeekStats } from '../data';
import { dateShort, dec1, hm, int } from '../format';
import { cols, R, CATEGORY, useResolvedMode } from '../theme';
import { CARD_SX } from '../ui';
import { AiBadge } from '../cards';
import { Rich } from '../rich';

// ------------------------------------------------------------------ tu semana
export function Delta({ label, a, b, fmt, good }: { label: string; a?: number | null; b?: number | null; fmt: (v: number) => string; good: 'up' | 'down' }) {
  const d = a != null && b != null ? a - b : null;
  const better = d == null || Math.abs(d) < 1e-6 ? null : good === 'up' ? d > 0 : d < 0;
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography sx={{ fontWeight: 500 }}>{a == null ? '–' : fmt(a)}</Typography>
      {d != null && (
        <Typography variant="caption" sx={{ color: better == null ? 'text.secondary' : better ? 'success.main' : 'error.main' }}>
          {d > 0 ? '▲' : d < 0 ? '▼' : '='} vs {b == null ? '–' : fmt(b)}
        </Typography>
      )}
    </Box>
  );
}

export function WeekCard({ data }: { data: GarminData }) {
  const mode = useResolvedMode();
  const w = data.weekly;
  if (!w?.last) return null;
  const L: WeekStats = w.last, P: WeekStats = w.previous;
  const color = CATEGORY.energy[mode];
  return (
    <Card sx={{ ...CARD_SX }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 2, justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="overline" color="text.secondary">{dateShort(toDate(L.start))} – {dateShort(toDate(L.end))}</Typography>
        {w.generatedAt && <AiBadge at={w.generatedAt} />}
      </Stack>
      <Typography variant="h6" sx={{ mt: 0.5, mb: 2, textWrap: 'pretty' }}>{w.title ?? (L.daysWorn < 2 ? 'Semana con muy pocos datos del reloj' : 'Tu semana')}</Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: cols(2), sm: 'repeat(3, 1fr)', md: 'repeat(6, 1fr)' }, mb: (w.went_well?.length || w.worse?.length) ? 2.5 : 0 }}>
        <Delta label="Sueño medio" a={L.sleepH} b={P.sleepH} fmt={hm} good="up" />
        <Delta label="Pasos al día" a={L.steps} b={P.steps} fmt={int} good="up" />
        <Delta label="Pulso en reposo" a={L.rhr} b={P.rhr} fmt={(v) => `${dec1(v)} lpm`} good="down" />
        <Delta label="HRV" a={L.hrv} b={P.hrv} fmt={(v) => `${int(v)} ms`} good="up" />
        <Delta label="Entrenos" a={L.sessions} b={P.sessions} fmt={int} good="up" />
        {(L.runKm || P.runKm || !(L.bikeKm || L.swimKm || P.bikeKm || P.swimKm)) ? <Delta label="Km corridos" a={L.runKm} b={P.runKm} fmt={(v) => `${dec1(v)} km`} good="up" /> : null}
        {(L.bikeKm || P.bikeKm) ? <Delta label="Km en bici" a={L.bikeKm} b={P.bikeKm} fmt={(v) => `${dec1(v)} km`} good="up" /> : null}
        {(L.swimKm || P.swimKm) ? <Delta label="Metros nadados" a={L.swimKm} b={P.swimKm} fmt={(v) => `${int(v * 1000)} m`} good="up" /> : null}
      </Box>
      {(w.went_well?.length || w.worse?.length || w.goal) ? (
        <Stack spacing={1.5}>
          {w.went_well?.map((t, i) => (
            <Stack key={`g${i}`} direction="row" spacing={1.5}><CheckCircleRounded sx={{ fontSize: 20, color: CATEGORY.activity[mode], mt: 0.25 }} /><Typography color="text.secondary"><Rich>{t}</Rich></Typography></Stack>
          ))}
          {w.worse?.map((t, i) => (
            <Stack key={`w${i}`} direction="row" spacing={1.5}><TrendingDownRounded sx={{ fontSize: 20, color: CATEGORY.stress[mode], mt: 0.25 }} /><Typography color="text.secondary"><Rich>{t}</Rich></Typography></Stack>
          ))}
          {w.goal && (
            <Stack direction="row" spacing={1.5} sx={{ p: 1.5, borderRadius: R.box, bgcolor: alpha(color, 0.08) }}>
              <FlagRounded sx={{ fontSize: 20, color, mt: 0.25 }} /><Typography><b>Para esta semana:</b> <Rich>{w.goal}</Rich></Typography>
            </Stack>
          )}
        </Stack>
      ) : L.daysWorn < 2 ? (
        <Typography color="text.secondary">La semana pasada casi no llevaste el reloj ({L.daysWorn} días), así que no hay resumen. El lunes que viene saldrá el de esta semana.</Typography>
      ) : null}
    </Card>
  );
}
