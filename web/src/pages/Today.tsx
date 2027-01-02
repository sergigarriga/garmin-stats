import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import { lastWith, sessionToday, toDate, useNow, type GarminData } from '../data';
import { dateLong, dateShort, dec1 } from '../format';
import { CARD_SX, PageHeader, press } from '../ui';
import { R } from '../theme';
import { Rich } from '../rich';
import { Alerts, ReadinessCard } from './TodayExtras';
import { markPlanToday, Shortcuts } from '../shortcuts';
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
  const now = useNow(60_000);
  const s = sessionToday(data.coach)?.session;
  const h = now.getHours();
  const title = !s ? (h < 6 || h >= 21 ? 'Buenas noches.' : h < 14 ? 'Buenos días.' : 'Buenas tardes.')
    : s.type === 'rest' ? 'Hoy, descanso.' : s.status === 'done' ? 'Entreno hecho.' : `${s.title}${s.distance_km ? `, ${dec1(s.distance_km).replace(',0', '')} km` : ''}.`;
  const facts = s && s.type !== 'rest' ? [s.duration_min ? `${s.duration_min} min` : '', s.target?.split(' · ')[0] ?? ''].filter(Boolean).join(', ') : '';
  return (
    <Box>
      <PageHeader
        label={`${dateLong(now)}${!latest && lastSync ? ` · datos del ${dateShort(toDate(lastSync.d))}` : ''}${live?.asOf ? ` · reloj a las ${live.asOf}` : ''}`}
        title={title}
        subtitle={data.ai?.headline && <Rich>{`${data.ai.headline.replace(/\.$/, '')}.`}</Rich>}
      />
      {s && s.type !== 'rest' && (
        <Card {...press(() => { markPlanToday(); go('plan'); })} data-t="empezar" sx={{ ...CARD_SX, p: '9px !important', pl: 'var(--edge) !important', mb: 3, maxWidth: 460, cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 2, '&:active': { transform: 'scale(0.985)' } }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ lineHeight: 1.3 }}>Ver el entreno</Typography>
            {facts && <Typography variant="body2" color="textSecondary" sx={{ lineHeight: 1.3 }}>{facts}</Typography>}
          </Box>
          <Box aria-hidden sx={{ width: 48, height: 48, borderRadius: R.control, bgcolor: 'primary.main', color: 'primary.contrastText', display: 'grid', placeItems: 'center', flexShrink: 0 }}><ArrowForwardRounded sx={{ fontSize: 22 }} /></Box>
        </Card>
      )}
      <Shortcuts go={go} />
      <ReadinessCard data={data} />
      <Alerts alerts={data.alerts} />
      <TodayBelow data={data} go={go} />
    </Box>
  );
}
