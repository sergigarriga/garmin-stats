import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { lastWith, toDate, type GarminData } from '../data';
import { dateLong, dateShort } from '../format';
import { PageHeader } from '../ui';
import { Rich } from '../rich';
import { Alerts, ReadinessCard } from './TodayExtras';
import { Shortcuts } from '../shortcuts';
import { todayRows } from './todayRows';
import { after, hold } from '../early';

// Queda por debajo de la pantalla: llega después. «Molestia» (atajos) puede tocarse antes, así que ese aviso se guarda.
hold('injury-add');
const TodayBelow = after(() => import('./TodayBelow').then((m) => m.default), 1100);

/** Hoy (resumen): solo lo importante. Lo demás vive en "Tu día" y "Semana". */
export default function Today({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const days = data.days;
  const { latest, live } = todayRows(data);
  const lastSync = lastWith(days, (d) => d.rhr ?? d.steps);
  const today = new Date();

  return (
    <Box>
      <PageHeader
        title="Hoy"
        subtitle={`${dateLong(today).replace(/^\w/, (c) => c.toUpperCase())}${!latest && lastSync ? ` · aún no hay datos de hoy (últimos del ${dateShort(toDate(lastSync.d))})` : ''}${live?.asOf ? ` · datos del reloj hasta las ${live.asOf}` : ''}`}
      />

      {/* Atajos para apuntar, lo primero de la portada */}
      <Shortcuts data={data} go={go} />
      <Alerts alerts={data.alerts} />
      {data.ai?.headline && (
        <Typography sx={{ fontSize: { xs: 18, sm: 20 }, mb: 3, maxWidth: 820 }}><Rich>{data.ai.headline}</Rich></Typography>
      )}
      <ReadinessCard data={data} />
      <TodayBelow data={data} go={go} />
    </Box>
  );
}
