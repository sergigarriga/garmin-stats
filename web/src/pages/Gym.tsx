import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { after } from '../early';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import { type GarminData } from '../data';
import { dec1, int } from '../format';
import { useCat } from '../theme';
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
        <PageHeader title="Gimnasio" subtitle="Tus series, tus récords y el volumen de cada músculo" />
        <EmptyState icon={<FitnessCenterRounded />} color={color} title="Aún no hay sesiones de fuerza"
          body="Graba el gimnasio en el reloj (actividad «Fuerza») y confirma repeticiones y peso al acabar cada serie para ver tus récords y tu progresión." />
      </Box>
    );
  }
  const noKg = data.whole?.noKg ?? data.activities.filter((a) => a.type === 'strength_training').flatMap((a) => a.sets ?? []).filter((s) => s.reps > 0 && !s.kg).length;

  return (
    <Box>
      <PageHeader title="Gimnasio" subtitle="Lo que registra tu reloj en cada serie: récords, volumen por músculo y progresión" />
      <KeyFacts facts={gymFacts(data)} />
      <Box sx={{ display: 'grid', gap: { xs: 1.5, sm: 2 }, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, mb: 2 }}>
        {[
          { l: 'Sesiones', v: int(g.totals.sessions), s: `${g.totals.withSets} con series` },
          { l: 'Series registradas', v: int(g.totals.sets), s: noKg ? `${noKg} sin peso` : 'todas con peso' },
          { l: 'Esta semana', v: `${int(g.weeks[g.weeks.length - 1]?.sets ?? 0)} series`, s: `${int(g.weeks[g.weeks.length - 1]?.kg ?? 0)} kg levantados` },
          { l: 'Mejor 1RM estimado', v: g.records[0]?.best ? `${kg(g.records[0].best.e1rm)} kg` : '–', s: g.records[0]?.best ? g.records[0].ex : 'sin series con peso' },
        ].map((x) => (
          <Card key={x.l} sx={{ ...CARD_SX, p: { xs: 2, sm: 2.5 } }}>
            <Typography variant="caption" color="text.secondary">{x.l}</Typography>
            <Typography sx={{ fontSize: { xs: 20, sm: 28 }, fontWeight: 500, lineHeight: 1.2 }} noWrap>{x.v}</Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{x.s}</Typography>
          </Card>
        ))}
      </Box>
      {noKg > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          En {noKg} series el reloj no tiene el peso. Al acabar cada serie, confirma en el reloj las repeticiones y los kilos: así salen tus récords y el coach sabe cuánto subir.
        </Typography>
      )}

      <GymBelow ready={!data.partial} data={data} g={g} go={go} />
    </Box>
  );
}
