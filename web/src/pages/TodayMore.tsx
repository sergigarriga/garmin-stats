// Las otras dos vistas de Hoy: «Tu día» y «Semana». Van aparte para que «Hoy» abra antes.
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import TipsAndUpdates from '@mui/icons-material/TipsAndUpdates';
import { type GarminData } from '../data';
import { Rich } from '../rich';
import { useCat } from '../theme';
import { CARD_SX, IconBubble, PageHeader, SectionTitle } from '../ui';
import { AiBadge, AiCards, InsightList } from '../cards';
import { Useful } from '../useful';
import { after } from '../early';
import { Goals } from './WeekParts';
import { KeyFacts, activityFacts, heartFacts, sleepFacts, trainingFacts } from '../highlights';

const DayBelow = after(() => import('./TodayMoreBelow').then((m) => m.DayBelow), 1400);
const WeekBelow = after(() => import('./TodayMoreBelow').then((m) => m.WeekBelow), 1000);

/** Tu día: consejos, curva hora a hora, métricas y comida. */
export function TodayDetail({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat();
  return (
    <Box>
      <PageHeader title="Tu día" />
      <KeyFacts facts={[...sleepFacts(data), ...heartFacts(data), ...activityFacts(data)]} />

      <SectionTitle aside={data.ai && <AiBadge at={data.ai.generatedAt} />}>Para ti</SectionTitle>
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
  const goal = data.weekly?.goal ?? data.ai?.weekly_focus;
  return (
    <Box>
      <PageHeader title="Semana" />
      <KeyFacts facts={[...trainingFacts(data), activityFacts(data)[1]]} />
      {goal && (
        <Card sx={{ ...CARD_SX, mb: 2, display: 'flex', gap: 2, alignItems: 'center' }}>
          <IconBubble color={cat('energy')}><TipsAndUpdates /></IconBubble>
          <Box>
            <Typography variant="overline" color="textSecondary">Objetivo de la semana</Typography>
            <Typography><Rich>{goal}</Rich></Typography>
          </Box>
        </Card>
      )}
      <Goals data={data} />

      <WeekBelow data={data} go={go} />
    </Box>
  );
}
