// Plan, lo que queda por debajo de la semana: tu tiempo, el tiempo que hará, planificado frente a hecho, el coach y el plan completo.
import type { ComponentProps } from 'react';
import { useState, type ReactNode } from 'react';
import Accordion from '@mui/material/Accordion';
import Collapse from '@mui/material/Collapse';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { BarChart } from '../later';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import PsychologyRounded from '@mui/icons-material/PsychologyRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import { Rich } from '../rich';
import SpeedRounded from '@mui/icons-material/SpeedRounded';
import TimerOutlined from '@mui/icons-material/TimerOutlined';
import EmojiEventsOutlined from '@mui/icons-material/EmojiEventsOutlined';
import ScienceOutlined from '@mui/icons-material/ScienceOutlined';
import BedtimeOutlined from '@mui/icons-material/BedtimeOutlined';
import CalendarMonthOutlined from '@mui/icons-material/CalendarMonthOutlined';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import MonitorWeightOutlined from '@mui/icons-material/MonitorWeightOutlined';
import TuneRounded2 from '@mui/icons-material/TuneRounded';
import { toDate, type GarminData, type Plan, type PlanSession } from '../data';
import { TimeEditor, WeatherCard } from './PlanTime';
import { Below, Steps } from '../early';
import { TimeTag } from './planTags';
import { dateFmt, dateShort, dec1 } from '../format';
import { R, useResolvedMode } from '../theme';
import { CARD_SX, IconBubble, SectionTitle, press } from '../ui';
import { chartSx } from '../cards';
import { bandAxis, yClean } from '../charts';
import { online, TYPE, weekLoad, StatusIcon, plannedText, WeatherNote, complianceText, SessionChip, focusText } from './PlanPage';

const TOPIC: Record<string, { icon: ReactNode; color: { light: string; dark: string } }> = {
  nivel: { icon: <SpeedRounded />, color: { light: '#1A73E8', dark: '#8AB4F8' } },
  ritmos: { icon: <TimerOutlined />, color: { light: '#E8710A', dark: '#FCAD70' } },
  marcas: { icon: <EmojiEventsOutlined />, color: { light: '#C26401', dark: '#FDD663' } },
  objetivo: { icon: <FlagRounded />, color: { light: '#D93025', dark: '#F28B82' } },
  test: { icon: <ScienceOutlined />, color: { light: '#9334E6', dark: '#D7AEFB' } },
  salud: { icon: <BedtimeOutlined />, color: { light: '#5B5BD6', dark: '#AFADFF' } },
  estructura: { icon: <CalendarMonthOutlined />, color: { light: '#00838F', dark: '#78D9EC' } },
  gimnasio: { icon: <FitnessCenterRounded />, color: { light: '#9334E6', dark: '#D7AEFB' } },
  peso: { icon: <MonitorWeightOutlined />, color: { light: '#188038', dark: '#81C995' } },
  preferencias: { icon: <TuneRounded2 />, color: { light: '#80868B', dark: '#BDC1C6' } },
};

/** Plan, de «Tu tiempo» hacia abajo. */
export default function PlanBelow({ data, plan, tri, todayIso, busy, avail, wx, onAvail, onWeather, onReplan, onOpen }: {
  data: GarminData; plan: Plan; tri: boolean; todayIso: string; busy: boolean; avail: GarminData['availability']; wx: GarminData['weather'];
  onAvail: ComponentProps<typeof TimeEditor>['onSaved']; onWeather: ComponentProps<typeof WeatherCard>['onSaved']; onReplan: () => void; onOpen: (s: PlanSession) => void;
}) {
  const mode = useResolvedMode();
  const last = plan.history[plan.history.length - 1];
  const timeWarnings = plan.weeks.flatMap((w) => w.sessions).filter((s) => s.timeWarn).length;
  const unit = weekLoad(plan.weeks[0], tri).u;
  const [past, setPast] = useState(false);
  const gone = plan.weeks.filter((w) => w.start <= todayIso).length - 1;  // semanas ya pasadas
  const hidden = past || gone < 2 ? 0 : gone;
  const weekText = (w: Plan['weeks'][number]) => { const l = weekLoad(w, tri); return `${w.start <= todayIso ? `${dec1(l.done)} / ` : ''}${dec1(l.plan)} ${l.u}`; };
  return (
    <>
      {/* tu tiempo y el tiempo que hará */}
      {online && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '1fr 1fr' }, mt: 2, alignItems: 'start' }}>
          <TimeEditor value={avail} busy={busy} warnings={timeWarnings}
            onSaved={onAvail}
            onReplan={onReplan} />
          <Below height={300}>
          <WeatherCard value={wx} lastRun={data.lastRunArea}
            onSaved={onWeather} />
          </Below>
        </Box>
      )}

      <Below height={1400}>
      {/* planificado vs real */}
      <SectionTitle>Planificado frente a hecho{tri ? ' (horas)' : ''}</SectionTitle>
      <Card sx={{ ...CARD_SX }}>
        <BarChart height={260} sx={chartSx} grid={{ horizontal: true }} borderRadius={6}
          xAxis={[bandAxis(plan.weeks.map((w) => w.start), { weekly: true })]} yAxis={[{ ...yClean }]}
          series={[
            { data: plan.weeks.map((w) => weekLoad(w, tri).plan), label: 'Planificado', color: alpha(TYPE.long[mode], 0.35), valueFormatter: (v) => `${dec1(v)} ${unit}` },
            { data: plan.weeks.map((w) => (w.start <= todayIso ? weekLoad(w, tri).done : null)), label: 'Hecho', color: TYPE.easy[mode], valueFormatter: (v) => (v == null ? '–' : `${dec1(v)} ${unit}`) },
          ]} />
      </Card>

      {/* coach */}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: last?.kind === 'adapt' ? '1fr 1fr' : '1fr' }, mt: 2 }}>
        <Card sx={{ ...CARD_SX }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
            <IconBubble color={TYPE.race[mode]}><PsychologyRounded /></IconBubble>
            <Typography variant="subtitle1">Lo que tu coach sabe de ti</Typography>
          </Stack>
          <CoachMemory items={plan.memory} mode={mode} />
        </Card>
        {last && last.kind === 'adapt' && (
          <Card sx={{ ...CARD_SX }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1.5 }}>
              <IconBubble color={TYPE.long[mode]}><FlagRounded /></IconBubble>
              <Box><Typography variant="subtitle1">Último ajuste</Typography>
                <Typography variant="caption" color="textSecondary">{dateShort(new Date(last.at))} · se reajusta solo cada lunes</Typography></Box>
            </Stack>
            {last.changes?.length ? (
              <>
                <Typography sx={{ fontWeight: 500, mb: 1.5 }}><Rich>{last.message}</Rich></Typography>
                <Stack spacing={1}>
                  {last.changes.map((c, i) => (
                    <Typography key={i} variant="body2" component="div" sx={{ display: 'flex', gap: 1.5, color: 'text.secondary', '& b': { color: 'text.primary' } }}>
                      <Box sx={{ height: '1lh', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                        <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: TYPE.long[mode] }} />
                      </Box>
                      <span><Rich>{c}</Rich></span>
                    </Typography>
                  ))}
                </Stack>
              </>
            ) : (
              <Typography variant="body2" color="textSecondary" sx={{ '& b': { color: 'text.primary' } }}><Rich>{last.message}</Rich></Typography>
            )}
          </Card>
        )}
      </Box>

      <Below height={1000}>
      {/* plan completo */}
      <SectionTitle>Plan completo</SectionTitle>
      <Card>
      <Steps size={5}>
      {plan.weeks.map((w, i) => (i < hidden ? null : (
        <Accordion key={w.start} disableGutters square defaultExpanded={false} elevation={0} slotProps={{ transition: { unmountOnExit: true } }}
          sx={{ bgcolor: 'transparent', borderTop: i > hidden ? 1 : 0, borderColor: 'divider', '&::before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreRounded />} sx={{ '& .MuiAccordionSummary-content': { minWidth: 0 } }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.25, sm: 2 }} sx={{ alignItems: { sm: 'center' }, width: '100%', minWidth: 0, pr: 1 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', flexWrap: 'wrap', minWidth: { sm: 92 }, columnGap: 1 }}>
                <Typography>Semana {i + 1}</Typography>
                <Typography variant="body2" color="textSecondary" sx={{ whiteSpace: 'nowrap', display: { sm: 'none' } }}>
                  {weekText(w)}
                </Typography>
              </Stack>
              <Typography variant="caption" color="textSecondary" sx={{ flex: 1, minWidth: 0, textWrap: 'pretty' }}>{dateShort(toDate(w.start))} · {focusText(w.focus)}</Typography>
              <Typography variant="body2" color="textSecondary" sx={{ whiteSpace: 'nowrap', display: { xs: 'none', sm: 'block' } }}>
                {weekText(w)}{w.compliance != null ? ` · ${w.compliance} %` : ''}
              </Typography>
            </Stack>
          </AccordionSummary>
          <AccordionDetails sx={{ pt: 0 }}>
            <Stack spacing={1.5}>
              {w.sessions.map((s) => (
                <Stack key={`${s.date}-${s.type}`} direction="row" spacing={1.5} {...(s.type === 'rest' ? {} : press(() => onOpen(s)))} data-t="sesion"
                  sx={{ alignItems: 'flex-start', minWidth: 0, cursor: s.type === 'rest' ? 'default' : 'pointer', borderRadius: R.box, p: 1, mx: -1,
                    '&:hover': s.type === 'rest' ? {} : { bgcolor: 'action.hover' } }}>
                  <StatusIcon s={s.status} />
                  <Typography variant="body2" sx={{ minWidth: { xs: 52, sm: 70 }, color: 'text.secondary', textTransform: 'capitalize' }}>
                    {dateFmt(toDate(s.date), { weekday: 'short', day: 'numeric' }).replace('.', '')}
                  </Typography>
                  <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.title}</Typography><SessionChip s={s} />
                    </Stack>
                    {s.type !== 'rest' && <Typography variant="caption" color="textSecondary">{[plannedText(s), s.target].filter(Boolean).join(' · ')}</Typography>}
                    <Typography variant="body2" color="textSecondary">{s.description}</Typography>
                    {s.timeWarn && <Box sx={{ mt: 0.5 }}><TimeTag warn={s.timeWarn} /></Box>}
                    <WeatherNote s={s} sx={{ mt: 0.5 }} />
                    {complianceText(s) && <Typography variant="caption" color={s.status === 'partial' ? 'warning' : 'success'} sx={{ display: 'block' }}>Hecho: {complianceText(s)}</Typography>}
                    {(s.workout?.length || s.strength?.length) ? <Typography variant="caption" sx={{ color: TYPE[s.type][mode], fontWeight: 600 }}>Ver el entreno por partes ›</Typography> : null}
                  </Box>
                </Stack>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      )))}
      </Steps>
      {gone >= 2 && <Box sx={{ p: 1, textAlign: 'center', borderTop: 1, borderColor: 'divider' }}><Button onClick={() => setPast((v) => !v)}>{past ? 'Ocultar las semanas pasadas' : `Ver las ${gone} semanas pasadas`}</Button></Box>}
      </Card>
      </Below>
      </Below>
    </>
  );
}

/** Lo que el coach sabe de ti: una fila por dato (icono + título); el detalle se abre al tocar. */
function CoachMemory({ items, mode }: { items: Plan['memory']; mode: 'light' | 'dark' }) {
  const [open, setOpen] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  return (
    <Box>
      {(all ? items : items.slice(0, 5)).map((m, i) => {
        const it = typeof m === 'string' ? { topic: 'preferencias' as const, title: '', detail: m } : m;
        const tc = TOPIC[it.topic] ?? TOPIC.preferencias;
        const on = open === i;
        if (!it.title) {
          return (
            <Typography key={i} variant="body2" color="textSecondary" sx={{ py: 1.5, borderTop: i ? '1px solid' : 'none', borderColor: 'divider', '& b': { color: 'text.primary' } }}>
              <Rich>{it.detail}</Rich>
            </Typography>
          );
        }
        return (
          <Box key={i} sx={{ borderTop: i ? '1px solid' : 'none', borderColor: 'divider' }}>
            <ButtonBase onClick={() => setOpen(on ? null : i)} aria-expanded={on}
              sx={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', gap: 1.5, py: 1.5, borderRadius: R.box }}>
              <IconBubble color={tc.color[mode]} size={32}>{tc.icon}</IconBubble>
              <Typography sx={{ lineHeight: 1.35, flex: 1, minWidth: 0 }}>{it.title}</Typography>
              <ExpandMoreRounded sx={{ color: 'text.secondary', transition: 'transform .2s', transform: on ? 'rotate(180deg)' : 'none' }} />
            </ButtonBase>
            <Collapse in={on} unmountOnExit>
              <Typography variant="body2" color="textSecondary" sx={{ pl: '44px', pb: 1.5, '& b': { color: 'text.primary' } }}>
                <Rich>{it.detail}</Rich>
              </Typography>
            </Collapse>
          </Box>
        );
      })}
      {items.length > 5 && <Box sx={{ textAlign: 'center', mb: -1 }}><Button onClick={() => setAll((v) => !v)}>{all ? 'Ver menos' : `Ver todo (${items.length})`}</Button></Box>}
    </Box>
  );
}
