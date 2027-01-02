import { useEffect, useMemo, useState, type ReactElement } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useIsOwner } from '../owner';
import { call } from '../api';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import { Tip as Tooltip } from '../later';
import { Below } from '../early';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { BarChart } from '../later';
import Bedtime from '@mui/icons-material/Bedtime';
import BatteryChargingFull from '@mui/icons-material/BatteryChargingFull';
import MonitorHeart from '@mui/icons-material/MonitorHeart';
import Favorite from '@mui/icons-material/Favorite';
import SelfImprovement from '@mui/icons-material/SelfImprovement';
import DirectionsWalk from '@mui/icons-material/DirectionsWalk';
import DirectionsRun from '@mui/icons-material/DirectionsRun';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import { sliceRange, toDate, type GarminData, type Range } from '../data';
import { computeRelations, type RelationResult } from '../relations';
import { dateFmt, dateShort, int, monthShort } from '../format';
import { CATEGORY, useResolvedMode, type Category, fs, room } from '../theme';
import { Hero, Stats } from '../figures';
import { CARD_SX, IconBubble, PageHeader, SectionTitle } from '../ui';
import { AiBadge, InsightList, RangeToggle, chartSx } from '../cards';
import { bandAxis } from '../charts';

const ICON: Record<Category, ReactElement> = {
  sleep: <Bedtime />, energy: <BatteryChargingFull />, recovery: <MonitorHeart />, heart: <Favorite />,
  stress: <SelfImprovement />, activity: <DirectionsWalk />, training: <DirectionsRun />,
};
const STRENGTH_LABEL = { ninguna: 'Sin relación', débil: 'Relación débil', moderada: 'Relación clara', fuerte: 'Relación fuerte' };

function StrengthDots({ level, color }: { level: number; color: string }) {
  return (
    <Stack direction="row" spacing={0.5} aria-hidden>
      {[1, 2, 3].map((i) => (
        <Box key={i} sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: i <= level ? color : alpha(color, 0.2) }} />
      ))}
    </Stack>
  );
}

/** «Antes de las 00:54» no cabe bajo su barra en un móvil: la cifra, en la segunda línea. */
const twoLines = (l: string) => (/^\D/.test(l) ? l.replace(/ (?=\d)| (?=\S+$)/, '\n') : l);

function RelationCard({ r }: { r: RelationResult }) {
  const mode = useResolvedMode();
  const small = useMediaQuery('(max-width:599px)');
  const color = CATEGORY[r.cat][mode];
  return (
    <Card sx={{ ...CARD_SX, display: 'flex', flexDirection: 'column', gap: 1.5, height: '100%' }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <IconBubble color={color} size={36}>{ICON[r.cat]}</IconBubble>
        <Tooltip title={`Basado en ${r.n} días. Correlación de Spearman ${r.rho.toFixed(2).replace('.', ',')}`}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 400 }}>{STRENGTH_LABEL[r.strength]}</Typography>
            <StrengthDots level={r.level} color={color} />
          </Stack>
        </Tooltip>
      </Stack>
      <Box>
        <Typography variant="h6" component="h3">{r.headline}</Typography>
        <Typography variant="body2" color="textSecondary" sx={{ mt: 0.75 }}>{r.context} · {`${r.n}\u00a0días`}</Typography>
      </Box>
      {r.groups.length >= 2 && (
        <Box sx={{ mx: -1 }}>
          <BarChart height={small ? 174 : 158} sx={chartSx} hideLegend borderRadius={4}
            margin={{ top: 24, bottom: 4, left: 8, right: 8 }}
            xAxis={[{ data: r.groups.map((g) => g.label), scaleType: 'band', disableLine: true, disableTicks: true, categoryGapRatio: 0.35,
              ...(small ? { height: 40, valueFormatter: twoLines } : {}),
              tickLabelInterval: () => true, tickLabelStyle: { fontSize: 12 } }]}
            yAxis={[{ disableLine: true, disableTicks: true, position: 'none', min: 0, max: Math.max(...r.groups.map((g) => g.mean)) * 1.22 }]}
            series={[{ data: r.groups.map((g) => g.mean), color, label: r.yName, barLabel: (item) => (item.value == null ? '' : r.fmtY(item.value).replace(' puntos', '')),
              barLabelPlacement: 'outside', valueFormatter: (v) => (v == null ? '–' : r.fmtY(v)) }]}
          />
        </Box>
      )}
    </Card>
  );
}

function Coverage({ data }: { data: GarminData }) {
  const mode = useResolvedMode();
  const cov = data.coverage ?? [];
  const worn = cov.reduce((s, m) => s + m.worn, 0);
  const total = cov.reduce((s, m) => s + m.days, 0);
  const color = CATEGORY.energy[mode];
  const start = toDate(data.period.start);
  return (
    <Card sx={{ ...CARD_SX }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'center' } }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', minWidth: 260 }}>
          <Hero value={total ? Math.round((worn / total) * 100) : 0} size={76} note={<>% de los días con el reloj<br />{worn} de {total}</>} />
        </Stack>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>Desde {dateShort(start)} {start.getFullYear()} · cada cuadro es un mes</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {cov.map((m) => {
              const pct = m.days ? m.worn / m.days : 0;
              return (
                <Tooltip key={m.month} title={`${monthShort(toDate(`${m.month}-01`))}: ${m.worn} de ${m.days} días`}>
                  <Box sx={{ width: fs(28), height: fs(28), borderRadius: '6px', bgcolor: pct === 0 ? alpha(color, 0.08) : alpha(color, 0.25 + 0.75 * pct),
                    display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 400, color: pct > 0.6 ? '#fff' : 'text.secondary' }}>
                    {monthShort(toDate(`${m.month}-01`)).slice(0, 1).toUpperCase()}
                  </Box>
                </Tooltip>
              );
            })}
          </Box>
        </Box>
      </Stack>
      {data.ai?.data_note && (
        <Stack direction="row" spacing={1.5} sx={{ mt: 3, pt: 2.5, borderTop: '1px solid var(--hair)', alignItems: 'flex-start' }}>
          <AutoAwesomeOutlined sx={{ fontSize: 18, color: 'primary.main', mt: 0.25 }} />
          <Typography>{data.ai.data_note}</Typography>
        </Stack>
      )}
    </Card>
  );
}

function AiUsageCard({ data }: { data: GarminData }) {
  const mode = useResolvedMode();
  const isOwner = useIsOwner();
  const u = data.aiUsage;
  if (!u || !isOwner) return null;
  const color = CATEGORY.energy[mode];
  const usd = (v?: number | null, d = 3) => (v == null ? '–' : `${v.toFixed(d).replace('.', ',')} $`);
  const KIND: Record<string, string> = { textos: 'Textos diarios', chat: 'Chat', weekly: 'Resumen semanal', 'plan-create': 'Crear el plan', 'plan-adapt': 'Ajustes del plan', 'plan-structure': 'Entrenos para el reloj · carrera', 'plan-structure-gym': 'Entrenos para el reloj · gimnasio', bienvenida: 'Bienvenida al abrir', 'plan-format': 'Formato del plan', comida: 'Comida (fotos)', compra: 'Menú y compra semanal' };
  const MODEL: Record<string, string> = { 'claude-haiku-5-5': 'Haiku 5.5', 'claude-sonnet-5-5': 'Sonnet 5.5', 'claude-opus-5-5': 'Opus 5.5' };
  const month = u.monthCostUsd ?? 0, budget = u.monthlyBudgetUsd ?? 50;
  const tiles = [
    { label: 'Gasto total', value: usd(u.costUsd, 2), sub: u.first ? `desde el ${dateShort(new Date(u.first))}` : 'sin llamadas aún' },
    { label: 'Llamadas', value: int(u.calls), sub: `máx. ${u.maxCallsPerDay} al día, solo con datos nuevos` },
    { label: 'Tokens', value: `${int((u.inputTokens + u.outputTokens) / 1000)} k`, sub: `${int(u.inputTokens / 1000)} k leídos · ${int(u.outputTokens / 1000)} k escritos` },
    { label: 'Este mes', value: usd(month, 2), sub: `de ${usd(budget, 0)} de presupuesto` },
  ];
  return (
    <Card sx={{ ...CARD_SX }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h6" component="h3">Claude Sonnet 5.5</Typography>
          <Typography variant="body2" color="textSecondary">
            Escribe los textos de la app{u.last ? ` · última vez ${dateShort(new Date(u.last))} a las ${dateFmt(new Date(u.last), { hour: '2-digit', minute: '2-digit' })}` : ''}
          </Typography>
        </Box>
      </Stack>
      <Stats n={2} wide={4} items={tiles.map((t) => ({ label: t.label, value: t.value, note: t.sub }))} />
      <Box sx={{ mt: 4 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 400 }}>Presupuesto del mes</Typography>
          <Typography variant="body2" color="textSecondary">{usd(month, 2)} de {usd(budget, 0)} · a partir de {usd(u.safeLimitUsd ?? 40, 0)} todo pasa a Haiku</Typography>
        </Stack>
        <Box sx={{ height: 4, borderRadius: 999, bgcolor: 'var(--block-off)', overflow: 'hidden' }}>
          <Box sx={{ width: `${Math.min(100, (month / budget) * 100)}%`, minWidth: month > 0 ? 6 : 0, height: '100%', bgcolor: color, borderRadius: 999 }} />
        </Box>
      </Box>
      {u.byKind?.length ? (
        <Box sx={{ mt: 2 }}>
          {u.byKind.map((k) => (
            <Stack key={`${k.kind}-${k.model}`} direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center', py: 1.5, borderTop: '1px solid var(--hair)' }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 400 }}>{KIND[k.kind] ?? k.kind}</Typography>
                <Typography variant="caption" color="textSecondary">{MODEL[k.model] ?? k.model} · {k.calls} {k.calls === 1 ? 'llamada' : 'llamadas'}</Typography>
              </Box>
              <Typography variant="body2" sx={{ fontWeight: 400, whiteSpace: 'nowrap' }}>{usd(k.cost, 3)}</Typography>
            </Stack>
          ))}
        </Box>
      ) : null}
      {u.byDay.length > 1 && (
        <Box sx={{ mt: 2 }}>
          <BarChart height={140} sx={chartSx} hideLegend borderRadius={4} grid={{ horizontal: true }}
            xAxis={[bandAxis(u.byDay.map((d) => d.day))]}
            yAxis={[{ disableLine: true, disableTicks: true, width: 56, valueFormatter: (v: number) => usd(v, 2) }]}
            series={[{ data: u.byDay.map((d) => d.cost), color, label: 'Gasto', valueFormatter: (v) => usd(v, 4) }]} />
        </Box>
      )}
    </Card>
  );
}

interface AiUserRow { email: string; name: string; role: 'owner' | 'friend'; status: string; budgetUsd: number; monthSpendUsd: number;
  totalCostUsd?: number; calls?: number; lastAi?: string | null }
const AI_STATUS: Record<string, string> = { invited: 'Invitada', onboarding: 'Sin Garmin', active: 'Activa', key_invalid: 'Clave no válida' };

// Coste de IA por persona (solo la dueña): una fila por usuaria, con su gasto de este mes y el total.
function AiByUserCard() {
  const isOwner = useIsOwner();
  const [rows, setRows] = useState<AiUserRow[] | null>(null);
  useEffect(() => {
    if (!isOwner) return;
    call<{ users: AiUserRow[] }>('./api/admin/users').then((r) => setRows(r.users)).catch(() => setRows([]));
  }, [isOwner]);
  if (!isOwner || !rows) return null;
  const usd = (v?: number | null, d = 2) => (v == null ? '–' : `${v.toFixed(d).replace('.', ',')} $`);
  const sorted = [...rows].sort((a, b) => (b.totalCostUsd ?? 0) - (a.totalCostUsd ?? 0));
  const monthTotal = rows.reduce((t, r) => t + (r.monthSpendUsd ?? 0), 0);
  const total = rows.reduce((t, r) => t + (r.totalCostUsd ?? 0), 0);
  return (
    <Card sx={{ ...CARD_SX }}>
      <Typography variant="h6" component="h3">Coste de IA por persona</Typography>
      <Typography variant="body2" color="textSecondary">Este mes {usd(monthTotal)} · total {usd(total)}</Typography>
      <Box sx={{ mt: 2 }}>
        {sorted.map((r) => (
          <Stack key={r.email} direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 0.5, justifyContent: 'space-between', alignItems: 'center', py: 1.5, borderTop: '1px solid var(--hair)', '&:last-child': { pb: 0 } }}>
            <Box sx={{ minWidth: 0, flex: room(100, 10) }}>
              <Typography variant="body2" sx={{ fontWeight: 400, overflowWrap: 'anywhere' }}>{r.name || r.email.split('@')[0]}{r.role === 'owner' ? ' (tú)' : ''}</Typography>
              <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>
                {AI_STATUS[r.status] ?? r.status} · {r.calls ?? 0} {(r.calls ?? 0) === 1 ? 'llamada' : 'llamadas'}
                {r.lastAi ? ` · última ${dateFmt(new Date(r.lastAi), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
              </Typography>
            </Box>
            <Box sx={{ textAlign: 'right', ml: 'auto' }}>
              <Typography variant="body2" sx={{ fontWeight: 400, whiteSpace: 'nowrap' }}>{usd(r.totalCostUsd)}</Typography>
              <Typography variant="caption" color="textSecondary">este mes {usd(r.monthSpendUsd)} de {usd(r.budgetUsd, 0)}</Typography>
            </Box>
          </Stack>
        ))}
      </Box>
    </Card>
  );
}

export default function Insights({ data }: { data: GarminData }) {
  const mode = useResolvedMode();
  const [range, setRange] = useState<Range>('all');
  const rels = useMemo(() => computeRelations(sliceRange(data.days, range)), [data.days, range]);
  const clear = rels.filter((r) => r.level >= 1);
  const none = rels.filter((r) => r.level === 0);
  const lastDay = [...data.days].reverse().find((d) => d.rhr != null || d.sleepH != null)?.d;

  return (
    <Box>
      <PageHeader label={`Análisis${lastDay ? ` · hasta el ${dateShort(toDate(lastDay))}` : ''}`} title={clear[0] ? `${clear[0].headline.replace(/\.$/, '')}.` : 'Aún faltan días para comparar.'}
        subtitle={clear[0] ? 'Es lo que más se nota en tus datos.' : undefined} />
      <Box sx={{ mb: 5, maxWidth: 480 }}><RangeToggle value={range} onChange={setRange} exclude={['7d', '30d']} /></Box>

      {data.ai?.analysis?.length ? (
        <>
          <SectionTitle aside={<AiBadge at={data.ai.generatedAt} />}>Qué dicen tus datos</SectionTitle>
          <InsightList items={data.ai.analysis} color={CATEGORY.recovery[mode]} icon={<AutoAwesomeOutlined />} />
        </>
      ) : null}

      <Below ready={!data.partial} height={2600}>
      <SectionTitle help="relation">Lo que más te influye</SectionTitle>
      {clear.length ? (
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '1fr 1fr' } }}>
          {clear.map((r) => <RelationCard key={r.id} r={r} />)}
        </Box>
      ) : (
        <Typography color="textSecondary">Con este periodo aún no hay suficientes días para ver relaciones claras.</Typography>
      )}

      {none.length > 0 && (
        <>
          <SectionTitle>Sin relación clara</SectionTitle>
          <Box sx={{ borderTop: '1px solid var(--hair)', borderBottom: '1px solid var(--hair)' }}>
            {none.map((r, i) => (
              <Stack key={r.id} direction="row" spacing={2} sx={{ py: 1.75, borderTop: i ? '1px solid var(--hair)' : 0, alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography sx={{ lineHeight: 1.35 }}>{r.context}</Typography>
                <Typography variant="body2" color="textSecondary" sx={{ whiteSpace: 'nowrap' }}>{r.n} días</Typography>
              </Stack>
            ))}
          </Box>
        </>
      )}
      <Typography variant="body2" color="textSecondary" sx={{ mt: 2 }}>
        Que dos cosas vayan juntas no demuestra que una cause la otra.
      </Typography>

      <SectionTitle help="coverage">Sobre tus datos</SectionTitle>
      <Coverage data={data} />

      <SectionTitle help="aiUsage">Uso de la IA</SectionTitle>
      <Stack spacing={3}>
        <AiUsageCard data={data} />
        <AiByUserCard />
      </Stack>
      </Below>
    </Box>
  );
}
