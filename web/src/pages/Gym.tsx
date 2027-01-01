import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { after } from '../early';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import { type GarminData } from '../data';
import { dec1, int } from '../format';
import { cols, useCat } from '../theme';
import { CARD_SX, PageHeader } from '../ui';
import { EmptyState } from '../cards';
import { KeyFacts, gymFacts } from '../highlights';

const GymBelow = after(() => import('./GymBelow').then((m) => m.default), 1800);

export const kg = (v: number) => (Number.isInteger(v) ? `${v}` : dec1(v));

export default function Gym({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const cat = useCat();
  const g = data.gym;
  const color = cat('training');
  if (!g) {
    return (
      <Box data-new="gym">
        <PageHeader title="Gimnasio" />
        <EmptyState icon={<FitnessCenterRounded />} color={color} title="Aún no hay sesiones de fuerza"
          body="Graba el gimnasio en el reloj (actividad «Fuerza») y confirma repeticiones y peso al acabar cada serie para ver tus récords y tu progresión." />
      </Box>
    );
  }
  const noKg = data.whole?.noKg ?? data.activities.filter((a) => a.type === 'strength_training').flatMap((a) => a.sets ?? []).filter((s) => s.reps > 0 && !s.kg).length;

  return (
    <Box>
      <PageHeader title="Gimnasio" />
      <KeyFacts facts={gymFacts(data)} />
      <Box sx={{ display: 'grid', gap: { xs: 1.5, sm: 2 }, gridTemplateColumns: cols(2), mb: 2 }}>
        {[
          { l: 'Sesiones', v: int(g.totals.sessions), s: `${g.totals.withSets} con series` },
          { l: 'Series registradas', v: int(g.totals.sets), s: noKg ? `${noKg} sin peso` : 'todas con peso' },
        ].map((x) => (
          <Card key={x.l} sx={{ ...CARD_SX }}>
            <Typography variant="caption" color="textSecondary">{x.l}</Typography>
            <Typography sx={{ fontSize: { xs: 20, sm: 24 }, fontWeight: 600, lineHeight: 1.2 }}>{x.v}</Typography>
            <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>{x.s}</Typography>
          </Card>
        ))}
      </Box>
      {noKg > 0 && (
        <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
          Confirma los kilos en el reloj al acabar cada serie: sin ellos no hay récords ni progresión.
        </Typography>
      )}

      <GymBelow ready={!data.partial} data={data} g={g} go={go} />
    </Box>
  );
}
