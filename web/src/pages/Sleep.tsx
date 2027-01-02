import { useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Bedtime from '@mui/icons-material/Bedtime';
import { BarChart, LineChart, ChartsReferenceLine } from '../later';
import { Below } from '../early';
import { lastWith, mean, rolling, sliceRange, toDate, weekly, type GarminData, type Range } from '../data';
import { clockFromNoon, hm, hmShort, int } from '../format';
import { cols, SLEEP_STAGES, useCat, useResolvedMode } from '../theme';
import { bandAxis, timeAxis, yClean } from '../charts';
import { KeyFacts, sleepFacts, sleepHead } from '../highlights';
import { Dots, Figure } from '../figures';
import { PageHeader, SectionTitle } from '../ui';
import { ChartCard, EmptyState, InsightList, Trend, chartSx, AiBadge } from '../cards';

const STAGES = [
  { key: 'deepH', label: 'Profundo' },
  { key: 'remH', label: 'REM' },
  { key: 'lightH', label: 'Ligero' },
  { key: 'awakeH', label: 'Despierto' },
] as const;

export default function Sleep({ data }: { data: GarminData }) {
  const cat = useCat();
  const mode = useResolvedMode();
  const stageColor = SLEEP_STAGES[mode];
  const [range, setRange] = useState<Range>('90d');
  const nights = data.days.filter((d) => d.sleepH != null);
  const rows = sliceRange(nights, range, data.days[data.days.length - 1]?.d);
  const night = lastWith(nights, (d) => d.sleepH);
  const useWeeks = rows.length > 100;
  const bars = useWeeks ? weekly(rows, ['deepH', 'remH', 'lightH', 'awakeH']) : rows.map((r) => ({ ...r }));

  const avg = mean(rows.map((r) => r.sleepH));
  const under7 = rows.length ? rows.filter((r) => (r.sleepH ?? 0) < 7).length / rows.length : 0;
  const dates = rows.map((r) => toDate(r.d));

  const total = night ? (night.deepH ?? 0) + (night.remH ?? 0) + (night.lightH ?? 0) + (night.awakeH ?? 0) : 0;

  // Media por día de la semana (lunes = 0), según el día en que te despiertas.
  const wd = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  const byWd = wd.map((_, i) => mean(rows.filter((r) => (toDate(r.d).getDay() + 6) % 7 === i).map((r) => r.sleepH)) ?? null);

  // Sin ninguna noche registrada (reloj que no mide el sueño o que no se lleva al dormir): aviso claro, no gráficas vacías
  if (!nights.length) {
    return (
      <Box>
        <PageHeader label="Sueño" title="Aún sin noches." />
        <EmptyState icon={<Bedtime />} color={cat('sleep')} title="Aún no tenemos datos de tu sueño"
          body="Duerme con el reloj puesto y, al sincronizar por la mañana, aquí verás cuánto duermes, las fases y tu horario. Si tu reloj no mide el sueño, el resto de la app funciona igual." />
      </Box>
    );
  }

  const head = sleepHead(data);
  return (
    <Box>
      <PageHeader label={head.label} title={head.title} subtitle={head.note} />
      {night && (
        <Box sx={{ mb: 5 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 2 }}>
            <Box>
              <Figure value={Math.floor((night.sleepH ?? 0) + 1 / 120)} unit="h" size={56} sx={{ display: 'inline-block', lineHeight: 1, mr: 1 }} />
              <Figure value={String(Math.round((night.sleepH ?? 0) * 60) % 60).padStart(2, '0')} unit="min" size={56} sx={{ display: 'inline-block', lineHeight: 1 }} />
              <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
                dormido, de {clockFromNoon(night.bed)} a {clockFromNoon(night.wake != null ? night.wake - 12 : undefined)}
              </Typography>
            </Box>
            {night.sleepScore != null && (
              <Box sx={{ textAlign: 'right' }}>
                <Dots size={44} label={`Nota ${night.sleepScore} de 100`}>{night.sleepScore}</Dots>
                <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>nota</Typography>
              </Box>
            )}
          </Stack>
          {total > 0 && (
            <>
              <Box sx={{ display: 'flex', height: 34, gap: '4px', mt: 3 }}>
                {STAGES.map((s) => {
                  const v = night[s.key] ?? 0;
                  return v > 0 ? <Box key={s.key} className="gs-grow-x" sx={{ flex: v, minWidth: 8, borderRadius: '6px', bgcolor: stageColor[s.key.replace('H', '') as keyof typeof stageColor] }} /> : null;
                })}
              </Box>
              <Box sx={{ mt: 1.5, display: 'grid', gap: 1.5, gridTemplateColumns: cols(4) }}>
                {STAGES.map((s) => (
                  <Box key={s.key}>
                    <Typography sx={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1.3 }}>{hmShort(night[s.key])}</Typography>
                    <Typography variant="caption" color="textSecondary" component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, bgcolor: stageColor[s.key.replace('H', '') as keyof typeof stageColor] }} />
                      {s.label}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </>
          )}
        </Box>
      )}
      <KeyFacts facts={sleepFacts(data).slice(1)} sx={{ mb: 0 }} />

      <Trend value={range} onChange={setRange} note={`${rows.length} noches, media de ${hm(avg)}. El ${Math.round(under7 * 100)} %, por debajo de 7 h.`} />

      <Below height={1600}>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '2fr 1fr' } }}>
        <ChartCard help="sleepStages" title="Duración y fases" subtitle={useWeeks ? 'Media por semana · línea: 7 h' : 'Línea: 7 h'}>
          <BarChart
            height={300} sx={chartSx} grid={{ horizontal: true }}
            xAxis={[bandAxis(bars.map((b) => b.d as string), { weekly: useWeeks })]}
            yAxis={[{ ...yClean, valueFormatter: (v: number) => `${v} h` }]}
            series={STAGES.map((s) => ({
              data: bars.map((b) => (b[s.key] as number | null) ?? null), label: s.label, stack: 'sleep',
              color: stageColor[s.key.replace('H', '') as keyof typeof stageColor], valueFormatter: (v: number | null) => hmShort(v),
            }))}
          >
            <ChartsReferenceLine y={7} lineStyle={{ strokeDasharray: '4 4', stroke: 'var(--mui-palette-text-secondary)' }} />
          </BarChart>
        </ChartCard>
        <ChartCard help="weekday" title="Según el día" subtitle="El día en que te despiertas">
          <BarChart
            height={300} sx={chartSx} grid={{ horizontal: true }} hideLegend
            xAxis={[{ data: wd, scaleType: 'band', disableLine: true, disableTicks: true, categoryGapRatio: 0.35 }]}
            yAxis={[{ ...yClean, min: 0, valueFormatter: (v: number) => `${v} h` }]}
            series={[{ data: byWd, color: cat('sleep'), label: 'Horas', valueFormatter: (v: number | null) => hmShort(v) }]}
            borderRadius={4}
          />
        </ChartCard>
        <ChartCard help="schedule" title="Horario" subtitle="Media de 7 noches">
          <LineChart
            height={280} sx={chartSx} grid={{ horizontal: true }}
            xAxis={[timeAxis(dates)]}
            yAxis={[{ ...yClean, width: 48, valueFormatter: (v: number) => clockFromNoon(v) }]}
            series={[
              { data: rolling(rows.map((r) => r.bed), 7), label: 'Te acuestas', color: cat('sleep'), showMark: false, curve: 'monotoneX', connectNulls: false, valueFormatter: (v) => clockFromNoon(v) },
              { data: rolling(rows.map((r) => (r.wake != null ? r.wake + 12 : undefined)), 7), label: 'Te levantas', color: cat('stress'), showMark: false, curve: 'monotoneX', connectNulls: false, valueFormatter: (v) => clockFromNoon(v) },
            ]}
          />
        </ChartCard>
        <ChartCard help="sleepScore" title="Puntuación de sueño" subtitle={`Media ${int(mean(rows.map((r) => r.sleepScore)))} / 100`}>
          <LineChart
            height={280} sx={chartSx} grid={{ horizontal: true }} hideLegend
            xAxis={[timeAxis(dates)]}
            yAxis={[{ ...yClean, min: 0, max: 100 }]}
            series={[
              { data: rolling(rows.map((r) => r.sleepScore), 7), label: 'Media 7 noches', color: cat('sleep'), showMark: false, curve: 'monotoneX', area: true, connectNulls: false, valueFormatter: (v) => int(v) },
            ]}
          />
        </ChartCard>
      </Box>

      <SectionTitle aside={data.ai && <AiBadge at={data.ai.generatedAt} />}>Qué dicen tus datos</SectionTitle>
      <InsightList items={data.ai?.sleep?.length ? data.ai.sleep : data.insights.sueno} color={cat('sleep')} />
      </Below>
    </Box>
  );
}
