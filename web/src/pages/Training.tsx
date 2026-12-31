import { useState } from 'react';
import Box from '@mui/material/Box';
import { after } from '../early';
import { sliceRange, type GarminData, type Range } from '../data';
import { int } from '../format';
import { useCat } from '../theme';
import DirectionsRunRounded from '@mui/icons-material/DirectionsRunRounded';
import { PageHeader } from '../ui';
import { EmptyState, RangeToggle } from '../cards';
import { KeyFacts, trainingFacts } from '../highlights';

const TrainingBelow = after(() => import('./TrainingBelow').then((m) => m.default), 3000);

export default function Training({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const cat = useCat();
  const [range, setRange] = useState<Range>('1y');
  const start = sliceRange(data.days, range)[0]?.d ?? data.period.start;
  const acts = data.activities.filter((a) => a.start.slice(0, 10) >= start);
  // Al abrir solo han llegado los últimos meses: los totales del año vienen ya sumados.
  const year = range === '1y' ? data.whole : undefined;
  const kmOf = (...g: string[]) => (year ? g.reduce((s, x) => s + (year.km[x] ?? 0), 0) : acts.reduce((s, a) => s + (g.includes(a.group) ? a.km ?? 0 : 0), 0));
  const totals = [[kmOf('Correr', 'Cinta'), 'km corriendo'], [kmOf('Bici'), 'km en bici'], [kmOf('Natación'), 'km nadando']] as const;
  const totH = (year?.min ?? acts.reduce((s, a) => s + (a.min ?? 0), 0)) / 60;

  if (!data.activities.length) {
    return (
      <Box>
        <PageHeader title="Entreno" subtitle="Todavía no hay sesiones registradas" />
        <EmptyState icon={<DirectionsRunRounded />} color={cat('training')} title="Aún no hay entrenos sincronizados"
          body="En cuanto registres tu primera carrera, caminata, bici o sesión de gimnasio aparecerán aquí tu volumen semanal, tus zonas, tus récords y el detalle de cada actividad." />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader title="Entreno"
        subtitle={[`${int(year?.sessions ?? acts.length)} sesiones`, `${int(totH)} h`, ...totals.filter(([k]) => k >= 1).map(([k, t]) => `${int(k)} ${t}`)].join(' · ')}
        action={<RangeToggle value={range} onChange={setRange} exclude={['7d']} />} />
      <KeyFacts facts={trainingFacts(data)} />

      <TrainingBelow ready={!data.partial} data={data} range={range} go={go} />
    </Box>
  );
}
