// Las otras dos vistas de Hoy: «Tu día» y «Semana». Van aparte para que «Hoy» abra antes.
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import TipsAndUpdates from '@mui/icons-material/TipsAndUpdates';
import { type GarminData } from '../data';
import { useCat } from '../theme';
import { CARD_SX, IconBubble, PageHeader } from '../ui';
import { AiBadge, AiCards, InsightList } from '../cards';
import { Useful } from '../useful';
import { after } from '../early';
import Stack from '@mui/material/Stack';
import { Goals } from './WeekParts';
import { KeyFacts, activityFacts, heartFacts, sleepFacts, trainingFacts } from '../highlights';

const DayBelow = after(() => import('./TodayMoreBelow').then((m) => m.DayBelow), 1400);
const WeekBelow = after(() => import('./TodayMoreBelow').then((m) => m.WeekBelow), 1000);

/** Tu día: consejos, curva hora a hora, métricas y comida. */
export function TodayDetail({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat();
  return (
    <Box>
      <PageHeader title="Tu día" subtitle="Consejos, tu día hora a hora y tus métricas" />
      <KeyFacts facts={[...sleepFacts(data), ...heartFacts(data), ...activityFacts(data)]} />

      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', mb: 2 }}>
        <Typography variant="h6">Para ti</Typography>
        {data.ai && <AiBadge at={data.ai.generatedAt} />}
      </Stack>
      {data.ai?.today?.length
        ? <><AiCards cards={data.ai.today} /><Useful id="consejos" sx={{ mt: 1 }} /></>
        : <InsightList items={data.insights.acciones} color={cat('energy')} icon={<TipsAndUpdates />} />}

      <DayBelow data={data} go={go} />
    </Box>
  );
}

/** Semana: objetivos, semana pasada y actividades recientes. */
export function TodayWeek({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat();
  return (
    <Box>
      <PageHeader title="Semana" subtitle="Tus objetivos, cómo fue la semana pasada y lo último que has hecho" />
      <KeyFacts facts={[...trainingFacts(data), activityFacts(data)[1]]} />
      {data.ai?.weekly_focus && (
        <Card sx={{ ...CARD_SX, mb: 2, display: 'flex', gap: 2, alignItems: 'center' }}>
          <IconBubble color={cat('energy')}><TipsAndUpdates /></IconBubble>
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Objetivo de la semana</Typography>
            <Typography>{data.ai.weekly_focus}</Typography>
          </Box>
        </Card>
      )}
      <Goals data={data} />

      <WeekBelow data={data} go={go} />
    </Box>
  );
}
