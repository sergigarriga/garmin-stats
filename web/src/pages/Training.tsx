import { useState } from 'react';
import Box from '@mui/material/Box';
import { after } from '../early';
import { sliceRange, type GarminData, type Range } from '../data';
import { int } from '../format';
import { useCat } from '../theme';
import DirectionsRunRounded from '@mui/icons-material/DirectionsRunRounded';
import { PageHeader } from '../ui';
import { EmptyState, Trend } from '../cards';
import { KeyFacts, trainingFacts, trainingHead, type Fact } from '../highlights';
import { Hero } from '../figures';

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
        <PageHeader label="Entreno" title="Aún sin entrenos." />
        <EmptyState icon={<DirectionsRunRounded />} color={cat('training')} title="Aún no hay entrenos sincronizados"
          body="En cuanto registres tu primera carrera, caminata, bici o sesión de gimnasio aparecerán aquí tu volumen semanal, tus zonas, tus récords y el detalle de cada actividad." />
      </Box>
    );
  }

  const head = trainingHead(data), [load, ...facts] = trainingFacts(data);
  const ctl = data.days[data.days.length - 1]?.ctl;
  const form: Fact | null = ctl != null ? { cat: 'training', label: 'Forma', value: int(ctl), tone: 'neutral', note: 'carga de fondo' } : null;
  return (
    <Box>
      <PageHeader label={head.label} title={head.title} subtitle={head.note} />
      {load && <Hero value={load.value} note={<>veces tu carga<br />media del mes</>} label={`${load.value} veces tu carga media`} sx={{ mb: 4 }} />}
      <KeyFacts facts={[...facts, form]} sx={{ mb: 0 }} />

      <Trend value={range} onChange={setRange} exclude={['7d']}
        note={[`${int(year?.sessions ?? acts.length)} sesiones`, `${int(totH)} h`, ...totals.filter(([k]) => k >= 1).map(([k, t]) => `${int(k)} ${t}`)].join(' · ')} />

      <TrainingBelow ready={!data.partial} data={data} range={range} go={go} />
    </Box>
  );
}
