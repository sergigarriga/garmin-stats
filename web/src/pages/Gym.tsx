import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { after } from '../early';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import { type GarminData } from '../data';
import { dec1, int } from '../format';
import { useCat } from '../theme';
import { PageHeader } from '../ui';
import { EmptyState } from '../cards';
import { gymHead } from '../highlights';
import { Hero, Stats } from '../figures';

const GymBelow = after(() => import('./GymBelow').then((m) => m.default), 1800);

export const kg = (v: number) => (Number.isInteger(v) ? `${v}` : dec1(v));

export default function Gym({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const cat = useCat();
  const g = data.gym;
  const color = cat('training');
  if (!g) {
    return (
      <Box data-new="gym">
        <PageHeader label="Gimnasio" title="Aún sin fuerza." />
        <EmptyState icon={<FitnessCenterRounded />} color={color} title="Aún no hay sesiones de fuerza"
          body="Graba el gimnasio en el reloj (actividad «Fuerza») y confirma repeticiones y peso al acabar cada serie para ver tus récords y tu progresión." />
      </Box>
    );
  }
  const noKg = data.whole?.noKg ?? data.activities.filter((a) => a.type === 'strength_training').flatMap((a) => a.sets ?? []).filter((s) => s.reps > 0 && !s.kg).length;

  const head = gymHead(data);
  return (
    <Box>
      <PageHeader label={head.label} title={head.title} subtitle={head.note} />
      <Hero value={head.sets} note={head.note2} label={`${head.sets} series`} sx={{ mb: 4 }} />
      <Stats items={[
        { label: 'Sesiones', value: int(g.totals.sessions), note: `${g.totals.withSets} con series` },
        { label: 'Series', value: int(g.totals.sets), note: noKg ? `${noKg} sin peso` : 'todas con peso', tone: noKg ? 'watch' : 'neutral' },
      ]} n={3} wide={3} sx={{ mb: noKg ? 2 : 5 }} />
      {noKg > 0 && (
        <Typography variant="body2" color="textSecondary" sx={{ mb: 5, maxWidth: 560 }}>
          Confirma los kilos en el reloj al acabar cada serie: sin ellos no hay récords ni progresión.
        </Typography>
      )}

      <GymBelow ready={!data.partial} data={data} g={g} go={go} />
    </Box>
  );
}
