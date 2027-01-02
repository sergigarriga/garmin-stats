// Las otras dos vistas de Hoy: «Tu día» y «Semana». Van aparte para que «Hoy» abra antes.
import Box from '@mui/material/Box';
import TipsAndUpdates from '@mui/icons-material/TipsAndUpdates';
import { type GarminData } from '../data';
import { Rich } from '../rich';
import { useCat } from '../theme';
import { PageHeader, SectionTitle } from '../ui';
import { AiBadge, AiCards, InsightList } from '../cards';
import { Useful } from '../useful';
import { after } from '../early';
import { Goals } from './WeekParts';
import { KeyFacts, activityFacts, dayHead, heartFacts, sleepFacts, trainingFacts, trainingHead } from '../highlights';

const DayBelow = after(() => import('./TodayMoreBelow').then((m) => m.DayBelow), 1400);
const WeekBelow = after(() => import('./TodayMoreBelow').then((m) => m.WeekBelow), 1000);

/** Tu día: consejos, curva hora a hora, métricas y comida. */
export function TodayDetail({ data, go }: { data: GarminData; go: (tab: string) => void }) {
  const cat = useCat(), head = dayHead(data);
  return (
    <Box>
      <PageHeader label={head.label} title={head.title} subtitle={head.note} />
      <KeyFacts sort facts={[sleepFacts(data)[0], ...heartFacts(data), activityFacts(data)[0]]} />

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
  const head = trainingHead(data);
  const goal = data.weekly?.goal ?? data.ai?.weekly_focus;
  return (
    <Box>
      <PageHeader label="Semana · últimos 7 días" title={head.title} subtitle={goal ? <Rich>{goal}</Rich> : head.note} />
      <KeyFacts facts={trainingFacts(data)} />
      <SectionTitle>Tus objetivos</SectionTitle>
      <Goals data={data} />

      <WeekBelow data={data} go={go} />
    </Box>
  );
}
