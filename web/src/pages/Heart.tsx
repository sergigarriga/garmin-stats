import { useState } from 'react';
import Box from '@mui/material/Box';
import { LineChart } from '../later';
import { Below } from '../early';
import { mean, rolling, sliceRange, toDate, type GarminData, type Range } from '../data';
import { int } from '../format';
import { alpha } from '@mui/material/styles';
import { useCat, useResolvedMode } from '../theme';
import { timeAxis, yClean } from '../charts';
import { KeyFacts, heartFacts, heartHead, lastDay, type Fact } from '../highlights';
import { Hero } from '../figures';
import FavoriteRounded from '@mui/icons-material/FavoriteRounded';
import { PageHeader, SectionTitle } from '../ui';
import { ChartCard, EmptyState, InsightList, Trend, chartSx, AiBadge } from '../cards';

export default function Heart({ data }: { data: GarminData }) {
  const cat = useCat();
  const band = useResolvedMode() === 'dark' ? '#8E918F' : '#B0B4B8';
  const [range, setRange] = useState<Range>('90d');
  const rows = sliceRange(data.days, range);
  const dates = rows.map((r) => toDate(r.d));
  const win = rows.length > 120 ? 14 : 7;
  const fmt = (u: string) => (v: number | null) => (v == null ? '–' : `${int(v)} ${u}`);

  // Banda del rango normal de HRV: base transparente + alto del rango, apiladas.
  const low = rolling(rows.map((r) => r.hrvLow), 3, 1);
  const high = rolling(rows.map((r) => r.hrvHigh), 3, 1);

  const hasHeart = data.days.some((d) => d.rhr != null || d.hrv != null || d.stress != null || d.bbMax != null);
  if (!hasHeart) {
    return (
      <Box>
        <PageHeader label="Corazón" title="Aún sin datos." />
        <EmptyState icon={<FavoriteRounded />} color={cat('heart')} title="Aún no hay datos de corazón"
          body="En cuanto sincronices días con pulso en reposo, variabilidad (HRV), estrés o Body Battery aparecerán aquí tus gráficas y tendencias." />
      </Box>
    );
  }

  const head = heartHead(data), [rest, ...facts] = heartFacts(data);
  const bb = lastDay(data.days, 'bbMax');
  const battery: Fact | null = bb?.bbMax != null ? { cat: 'energy', label: 'Body Battery', value: int(bb.bbMax), tone: bb.bbMax < 40 ? 'watch' : 'neutral', note: `máx. · mín.\u00a0${bb.bbMin ?? '–'}` } : null;
  return (
    <Box>
      <PageHeader label={head.label} title={head.title} subtitle={head.note} />
      {rest && <Hero value={int(rest.value ? Number(rest.value) : 0)} note={<>lpm en reposo<br />{rest.note}</>} label={`${rest.value} pulsaciones por minuto en reposo`} sx={{ mb: 4 }} />}
      <KeyFacts facts={[...facts, battery]} sx={{ mb: 0 }} />

      <Trend value={range} onChange={setRange} note={`Pulso en reposo medio, ${int(mean(rows.map((r) => r.rhr)))} lpm. HRV media, ${int(mean(rows.map((r) => r.hrv)))} ms.`} />

      <Below height={1900}>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '1fr 1fr' } }}>
        <ChartCard help="rhr" title="FC en reposo" subtitle="Más baja, mejor">
          <LineChart height={280} sx={chartSx} grid={{ horizontal: true }}
            xAxis={[timeAxis(dates)]} yAxis={[{ ...yClean }]}
            series={[
              { data: rows.map((r) => r.rhr ?? null), label: 'Cada día', color: alpha(cat('heart'), 0.3), showMark: false, curve: 'linear', connectNulls: false, valueFormatter: fmt('lpm'), id: 'raw' },
              { data: rolling(rows.map((r) => r.rhr), win), label: `Media ${win} días`, color: cat('heart'), showMark: false, curve: 'monotoneX', connectNulls: false, valueFormatter: fmt('lpm'), id: 'avg' },
            ]}
          />
        </ChartCard>
        <ChartCard help="hrv" title="HRV nocturna" subtitle="Banda gris: tu rango normal">
          <LineChart height={280} sx={chartSx}
            grid={{ horizontal: true }}
            xAxis={[timeAxis(dates)]} yAxis={[{ ...yClean }]}
            series={[
              { id: 'band0', data: low, stack: 'band', area: true, showMark: false, color: 'transparent', label: 'Rango normal (mín.)', valueFormatter: fmt('ms'), connectNulls: false },
              { id: 'band1', data: high.map((h, i) => (h != null && low[i] != null ? h - low[i]! : null)), stack: 'band', area: true, showMark: false, color: band, label: 'Rango normal (máx.)', valueFormatter: (_v, ctx) => fmt('ms')(high[ctx.dataIndex]), connectNulls: false },
              { id: 'hrv', data: rolling(rows.map((r) => r.hrv), win, 2), label: `HRV media ${win} noches`, color: cat('recovery'), showMark: false, curve: 'monotoneX', connectNulls: false, valueFormatter: fmt('ms') },
            ]}
            hideLegend
          />
        </ChartCard>
        <ChartCard help="stress" title="Estrés medio diario" subtitle="De 0 a 100. Menos de 25, descanso">
          <LineChart height={280} sx={chartSx} grid={{ horizontal: true }} hideLegend
            xAxis={[timeAxis(dates)]} yAxis={[{ ...yClean, min: 0 }]}
            series={[{ data: rolling(rows.map((r) => r.stress), win), label: `Media ${win} días`, color: cat('stress'), showMark: false, curve: 'monotoneX', area: true, connectNulls: false, valueFormatter: (v) => int(v) }]}
          />
        </ChartCard>
        <ChartCard help="bodyBattery" title="Body Battery">
          <LineChart height={280} sx={chartSx} grid={{ horizontal: true }}
            xAxis={[timeAxis(dates)]} yAxis={[{ ...yClean, min: 0, max: 100 }]}
            series={[
              { data: rolling(rows.map((r) => r.bbMax), win), label: 'Máximo', color: cat('energy'), showMark: false, curve: 'monotoneX', connectNulls: false, valueFormatter: (v) => int(v) },
              { data: rolling(rows.map((r) => r.bbMin), win), label: 'Mínimo', color: cat('stress'), showMark: false, curve: 'monotoneX', connectNulls: false, valueFormatter: (v) => int(v) },
            ]}
          />
        </ChartCard>
      </Box>

      <SectionTitle aside={data.ai && <AiBadge at={data.ai.generatedAt} />}>Qué dicen tus datos</SectionTitle>
      <InsightList items={data.ai?.heart?.length ? data.ai.heart : data.insights.corazon} color={cat('heart')} />
      </Below>
    </Box>
  );
}
