// Gimnasio, lo que queda por debajo de los totales: músculos, semanas, récords y últimas sesiones.
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { BarChart, SparkLineChart } from '../later';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import { toDate, type GarminData } from '../data';
import { dateShort, dec1, int } from '../format';
import { useCat, useResolvedMode } from '../theme';
import { bandAxis, yClean } from '../charts';
import { Figure, Label } from '../figures';
import { CARD_SX, IconBubble, SectionTitle, press } from '../ui';
import { chartSx, TABLE_SX } from '../cards';
import { kg } from './Gym';

/** Un color por grupo muscular (claro, oscuro). */
const MUSCLE_COLOR: Record<string, [string, string]> = {
  chest: ['#D93025', '#F28B82'], back: ['#1A73E8', '#8AB4F8'], shoulders: ['#E8710A', '#FCAD70'], biceps: ['#9334E6', '#D7AEFB'],
  triceps: ['#C2185B', '#F48FB1'], quads: ['#188038', '#81C995'], hamstrings: ['#6B8E00', '#DCE775'], glutes: ['#00838F', '#78D9EC'],
  calves: ['#5B5BD6', '#AFADFF'], core: ['#C26401', '#FDD663'], fullbody: ['#80868B', '#BDC1C6'],
};
/** "11 dic", con el año si no es este. */
const day = (iso: string) => { const d = toDate(iso); return d.getFullYear() === new Date().getFullYear() ? dateShort(d) : `${dateShort(d)} ${String(d.getFullYear()).slice(2)}`; };
/** Gimnasio, de los músculos hacia abajo. */
export default function GymBelow({ data, g, go }: { data: GarminData; g: NonNullable<GarminData['gym']>; go: (k: string) => void }) {
  const cat = useCat();
  const mode = useResolvedMode();
  const small = useMediaQuery('(max-width:599px)');
  const wide = useMediaQuery('(min-width:900px)');  // al lado de la lista de músculos: igual de alta
  const color = cat('training');
  const muscles = g.muscles.filter((m) => g.weeks.some((w) => w.muscles[m.key]));
  const maxAvg = Math.max(12, ...g.muscleAvg4w.map((m) => m.sets));
  const progress = g.records.filter((r) => r.trend.length > 1).length * 3 >= g.records.length;  // la columna sale si la tienen bastantes
  const recent = data.activities.filter((a) => a.type === 'strength_training').slice(-6).reverse();
  return (
    <>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '1fr 1.4fr' } }}>
        <Card data-new="gym" sx={{ ...CARD_SX }}>
          <Label component="h2" note="media del último mes" sx={{ mb: 2.5 }}>Series por músculo</Label>
          {g.muscleAvg4w.length ? (
            <Stack spacing={2.5}>
              {g.muscleAvg4w.map((m) => {
                const c = (MUSCLE_COLOR[m.muscle] ?? MUSCLE_COLOR.fullbody)[mode === 'dark' ? 1 : 0];
                return (
                  <Box key={m.muscle}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 1 }}>
                      <Typography variant="body2">{m.label}</Typography>
                      <Typography variant="body2">{dec1(m.sets)}</Typography>
                    </Stack>
                    <Box sx={{ height: 4, borderRadius: 999, bgcolor: 'var(--block-off)', overflow: 'hidden' }}>
                      <Box className="gs-grow-x" sx={{ height: '100%', width: `${Math.min(100, (m.sets / maxAvg) * 100)}%`, bgcolor: c, borderRadius: 999 }} />
                    </Box>
                  </Box>
                );
              })}
              <Typography variant="body2" color="textSecondary">Para ganar fuerza: 6-12 series por músculo y semana.</Typography>
            </Stack>
          ) : <Typography color="textSecondary">Sin series en las últimas 4 semanas.</Typography>}
        </Card>
        <Card sx={{ ...CARD_SX }}>
          <Label component="h2" sx={{ mb: 1 }}>Series por semana</Label>
          <BarChart height={wide ? 460 : 260} sx={chartSx} grid={{ horizontal: true }} borderRadius={4}
            xAxis={[bandAxis(g.weeks.map((w) => w.start), { weekly: true })]} yAxis={[{ ...yClean, width: 32 }]}
            slotProps={{ legend: { position: { vertical: 'bottom', horizontal: 'start' } } }}
            series={muscles.map((m) => ({
              data: g.weeks.map((w) => w.muscles[m.key] ?? 0), label: m.label, stack: 'm',
              color: (MUSCLE_COLOR[m.key] ?? MUSCLE_COLOR.fullbody)[mode === 'dark' ? 1 : 0], valueFormatter: (v: number | null) => (v ? dec1(v) : '–'),
            }))} />
        </Card>
      </Box>

      <SectionTitle>Récords por ejercicio</SectionTitle>
      <Box sx={{ borderTop: '1px solid var(--hair)' }}>
        <TableContainer>
          <Table size="small" sx={TABLE_SX}>
            <TableHead>
              <TableRow>
                <TableCell>Ejercicio</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>1RM estimado</TableCell>
                {!small && <TableCell align="right">Mejor serie</TableCell>}
                {!small && <TableCell align="right">Series</TableCell>}
                {progress && <TableCell align="right" sx={{ width: { xs: 64, sm: 110 } }}>Progreso</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {g.records.map((r) => (
                <TableRow key={r.ex} hover sx={{ cursor: r.best ? 'pointer' : 'default' }} onClick={() => r.best && go(`act-${r.best.id}`)}>
                  <TableCell>
                    <Typography>{r.ex}</Typography>
                    <Typography variant="caption" color="textSecondary">{r.label}{small && r.best ? ` · ${r.best.reps} × ${kg(r.best.kg)} kg` : ''}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {r.best ? <><Figure value={kg(r.best.e1rm)} unit="kg" size={20} /><Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>{day(r.best.d)}</Typography></>
                      : <Typography variant="body2" color="textSecondary">{r.maxReps ? `máx ${r.maxReps} rep.` : '–'}</Typography>}
                  </TableCell>
                  {!small && <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{r.best ? `${r.best.reps} × ${kg(r.best.kg)} kg` : r.maxKg ? `${r.maxKg.reps} × ${kg(r.maxKg.kg)} kg` : '–'}</TableCell>}
                  {!small && <TableCell align="right">{r.sets}</TableCell>}
                  {progress && <TableCell align="right">
                    {r.trend.length > 1
                      ? <SparkLineChart data={r.trend.map((t) => t.e1rm)} height={28} width={small ? 56 : 100} color={color} curve="linear" />
                      : <Typography variant="caption" color="textSecondary">–</Typography>}
                  </TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Typography variant="caption" color="textSecondary" sx={{ display: 'block', py: 1.5 }}>
          1RM: el peso que podrías levantar una sola vez.
        </Typography>
      </Box>

      <SectionTitle>Últimas sesiones</SectionTitle>
      <Box sx={{ borderTop: '1px solid var(--hair)', borderBottom: '1px solid var(--hair)' }}>
        {recent.map((a, i) => {
          const sets = (a.sets ?? []).filter((s) => s.ex !== 'Calentamiento');
          const exs = [...new Set(sets.map((s) => s.ex))];
          const tonnage = sets.reduce((t, s) => t + (s.kg ?? 0) * s.reps, 0);
          return (
            <Box key={a.id} {...press(() => go(`act-${a.id}`))} sx={{ py: 1.75, cursor: 'pointer', display: 'flex', gap: 1.5, alignItems: 'center', borderTop: i ? '1px solid var(--hair)' : 0 }}>
              <IconBubble color={color} size={36}><FitnessCenterRounded /></IconBubble>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ lineHeight: 1.35 }}>{a.name ?? 'Fuerza'} · {dateShort(new Date(a.start))}</Typography>
                <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>
                  {sets.length ? `${exs.length} ejercicios · ${sets.length} series${tonnage ? ` · ${int(tonnage)} kg` : ''} · ${exs.slice(0, 3).join(', ')}${exs.length > 3 ? '…' : ''}` : `${int(a.min)} min · sin series registradas`}
                </Typography>
              </Box>
            </Box>
          );
        })}
      </Box>
    </>
  );
}
