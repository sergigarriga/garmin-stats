// Piezas de las páginas que no salen en la primera pantalla de «Hoy»: tarjetas de métricas y de gráficas, consejos y selectores.
import { ABOVE_COVER, Cover } from './useful';
import { type ReactElement, type ReactNode } from 'react';
import type { HelpKey } from './glossary';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import LightbulbOutlined from '@mui/icons-material/LightbulbOutlined';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import DirectionsWalk from '@mui/icons-material/DirectionsWalk';
import Favorite from '@mui/icons-material/Favorite';
import Bedtime from '@mui/icons-material/Bedtime';
import SelfImprovement from '@mui/icons-material/SelfImprovement';
import MonitorHeart from '@mui/icons-material/MonitorHeart';
import BatteryChargingFull from '@mui/icons-material/BatteryChargingFull';
import DirectionsRun from '@mui/icons-material/DirectionsRun';
import type { AiCard } from './data';
import { Rich } from './rich';
import { RANGES, type Range } from './data';
import { dateFmt, signed } from './format';
import { SEG_SX, CATEGORY, useResolvedMode, fs } from './theme';
import { Seg } from './liquid';
import { Spark } from './miniCharts';
import { Figure, TONE } from './figures';
import { CARD_SX, IconBubble, InfoTip } from './ui';

/** Tabla que ocupa la tarjeta entera: los extremos quedan a la misma distancia del borde que el resto de tarjetas. */
export const TABLE_SX = {
  '& td, & th': { px: { xs: 1, sm: 2 } },
  '& td:first-of-type, & th:first-of-type': { pl: 0 },
  '& td:last-of-type, & th:last-of-type': { pr: 0 },
  '& tbody tr:last-of-type td': { borderBottom: 0 },
} as const;

export function RangeToggle({ value, onChange, exclude = [] }: {
  value: Range; onChange: (r: Range) => void; exclude?: Range[];
}) {
  return (
    <Seg
      value={value}
      onChange={(_, v) => v && onChange(v)}
      sx={{ width: { xs: '100%', sm: 'auto' }, '& .MuiToggleButton-root': { ...SEG_SX['& .MuiToggleButton-root'], flex: { xs: '1 1 auto', sm: 'none' }, px: { xs: 0.5, sm: 1.5 } } }}
    >
      {RANGES.filter((r) => !exclude.includes(r.value)).map((r) => (
        <ToggleButton key={r.value} value={r.value} data-t="rango">{r.label}</ToggleButton>
      ))}
    </Seg>
  );
}

/** Rótulo «Evolución» con el resumen del periodo y su selector: abre la parte de las gráficas. */
export function Trend({ value, onChange, exclude, note, title = 'Evolución' }: { value: Range; onChange: (r: Range) => void; exclude?: Range[]; note?: string; title?: string }) {
  return (
    <Box sx={{ mt: 6, mb: 2, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { sm: 'center' }, justifyContent: 'space-between', gap: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="overline" component="h2" color="textSecondary">{title}</Typography>
        {note && <Typography sx={{ mt: 0.25, textWrap: 'pretty' }}>{note}</Typography>}
      </Box>
      <RangeToggle value={value} onChange={onChange} exclude={exclude} />
    </Box>
  );
}

/** Selector de pastillas en una línea (en el móvil se desliza si no cabe): deportes, distancias… */
export function PillTabs<T extends string>({ value, onChange, items, label, sx }: {
  value: T; onChange: (v: T) => void; items: { value: T; label: string; icon?: ReactElement; mark?: string }[]; label: string; sx?: object;
}) {
  return (
    <Box sx={{ overflowX: 'auto', mx: { xs: 'calc(var(--edge) * -1)', sm: 0 }, px: { xs: 'var(--edge)', sm: 0 }, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' }, ...sx }}>
      <ToggleButtonGroup exclusive size="small" value={value} aria-label={label} onChange={(_, v) => v && onChange(v)}
        sx={{ flexWrap: 'nowrap', '& .MuiToggleButton-root': { gap: 0.75, '& svg': { fontSize: 18, display: { xs: 'none', sm: 'block' } } } }}>
        {items.map((i) => <ToggleButton key={i.value} value={i.value} data-new={i.mark} data-t="filtro">{i.icon}{i.label}</ToggleButton>)}
      </ToggleButtonGroup>
    </Box>
  );
}

export interface Delta { value: number; digits?: number; unit?: string; goodWhen: 'up' | 'down' | 'none'; label?: string }

export function DeltaText({ delta }: { delta: Delta }) {
  const good = delta.goodWhen === 'none' ? null : (delta.goodWhen === 'up' ? delta.value > 0 : delta.value < 0);
  const neutral = Math.abs(delta.value) < Math.pow(10, -(delta.digits ?? 0)) / 2;
  return (
    <Typography variant="body2" sx={{
      color: neutral || good === null ? 'text.secondary' : good ? TONE.good : TONE.watch,
    }}>
      {signed(delta.value, delta.digits ?? 0)}{delta.unit ? ` ${delta.unit}` : ''}
      <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> {delta.label ?? 'vs tu media'}</Box>
    </Typography>
  );
}

/** Tarjeta de métrica: rótulo, cifra fina, variación y mini-gráfico en el color de su categoría. */
export function MetricCard({ icon, color, label, value, unit, caption, delta, spark, onClick, help }: {
  icon: ReactNode; color: string; label: string; value: string; unit?: string; caption?: ReactNode;
  delta?: Delta; spark?: number[]; onClick?: () => void; help?: HelpKey;
}) {
  return (
    <Card data-t={onClick ? 'tarjeta-metrica' : undefined} sx={{
      ...CARD_SX, position: 'relative', p: { xs: 2, sm: 3 }, height: '100%', display: 'flex', flexDirection: 'column', gap: 1,
      '@media (hover: hover)': onClick ? { '&:hover': { borderColor: 'color-mix(in srgb, var(--mui-palette-text-primary) 28%, transparent)' } } : undefined,
      '&:active': onClick ? { transform: 'scale(0.985)' } : undefined,
    }}>
      {onClick && <Cover label={`${label}: ${value}${unit ? ` ${unit}` : ''}`} onClick={onClick} />}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" color="textSecondary" sx={{ lineHeight: 1.25, flex: 1, minWidth: 0 }}>{label}</Typography>
        {help && <Box sx={{ ...ABOVE_COVER, display: { xs: 'none', sm: 'flex' } }}><InfoTip k={help} /></Box>}
        <Box aria-hidden sx={{ display: 'flex', color, '& svg': { fontSize: '20px' } }}>{icon}</Box>
      </Stack>
      <Box>
        <Figure value={value} unit={unit} size={30} sx={{ color: value === '—' || value === '–' ? 'text.disabled' : 'text.primary' }} />
        {delta && <DeltaText delta={delta} />}
        {caption && <Typography variant="body2" color="textSecondary" sx={{ mt: 0.5 }}>{caption}</Typography>}
      </Box>
      {spark && spark.length > 2 && <Box sx={{ mt: 'auto', pt: 0.5, mx: -0.5 }}><Spark data={spark} color={color} /></Box>}
    </Card>
  );
}

/** Estado vacío limpio cuando una sección aún no tiene registros. */
export function EmptyState({ icon, color, title, body }: { icon: ReactNode; color: string; title: string; body: ReactNode }) {
  return (
    <Card sx={{ ...CARD_SX, maxWidth: 620, display: 'flex', gap: 2, alignItems: 'flex-start' }}>
      <IconBubble color={color} size={44}>{icon}</IconBubble>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h6">{title}</Typography>
        <Typography variant="body2" color="textSecondary" sx={{ mt: 1, lineHeight: 1.55 }}>{body}</Typography>
      </Box>
    </Card>
  );
}

export function ChartCard({ title, subtitle, children, action, help }: {
  title: string; subtitle?: string; children: ReactNode; action?: ReactNode; help?: HelpKey;
}) {
  return (
    <Card sx={{ ...CARD_SX, height: '100%' }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }} spacing={2}>
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle1" component="h3">{title}</Typography>
            {help && <InfoTip k={help} />}
          </Stack>
          {subtitle && <Typography variant="body2" color="textSecondary">{subtitle}</Typography>}
        </Box>
        {action}
      </Stack>
      {children}
    </Card>
  );
}

/** Lista de frases, sin caja: una línea fina entre una y otra. */
export function InsightList({ items, color, icon }: { items?: string[]; color: string; icon?: ReactNode }) {
  if (!items?.length) return null;
  return (
    <Box sx={{ borderTop: '1px solid var(--hair)' }}>
      {items.map((t, i) => (
        <Box key={i} sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', py: 2, borderBottom: '1px solid var(--hair)' }}>
          <Box aria-hidden sx={{ color, display: 'flex', mt: '1px', '& svg': { fontSize: '22px' } }}>{icon ?? <LightbulbOutlined />}</Box>
          <Typography color="textSecondary" sx={{ textWrap: 'pretty' }}><Rich>{t}</Rich></Typography>
        </Box>
      ))}
    </Box>
  );
}

/** Estilo común de los gráficos: sin líneas de eje, cuadrícula suave. */
export const chartSx = {
  '& .MuiChartsGrid-line': { stroke: 'color-mix(in srgb, var(--mui-palette-text-primary) 8%, transparent)' },
  '& .MuiChartsAxis-tickLabel': { fill: 'var(--mui-palette-text-secondary) !important', fontSize: '12px !important' },
  '& .MuiChartsReferenceLine-label': { fill: 'var(--mui-palette-text-secondary) !important', fontSize: '12px !important' },
  '& .MuiBarChart-label': { fontSize: `min(${fs(14)}, 17px)` },  // la cifra de encima de cada barra
  '& .MuiChartsLegend-root': { marginInline: 0 },
  '& .MuiChartsLegend-label': { fontSize: 13 },
  '& .MuiLineChart-area': { fillOpacity: 0.1 },
  '& .MuiLineChart-line': { strokeWidth: 1.75 },
} as const;

export const axisClean = { disableLine: true, disableTicks: true } as const;

export const CAT_ICON = {
  activity: <DirectionsWalk />, heart: <Favorite />, sleep: <Bedtime />, stress: <SelfImprovement />,
  recovery: <MonitorHeart />, energy: <BatteryChargingFull />, training: <DirectionsRun />,
} as const;

/** Etiqueta discreta que indica que el texto lo ha escrito la IA. */
export function AiBadge({ at }: { at?: string }) {
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary', minWidth: 0 }}>
      <AutoAwesomeOutlined sx={{ fontSize: 16, color: 'primary.main' }} />
      <Typography variant="caption">Escrito con IA{at ? ` · ${dateFmt(new Date(at), { day: 'numeric', month: 'short' }).replace('.', '')}` : ''}</Typography>
    </Stack>
  );
}

/** Tarjetas de la IA para la portada: icono y color de su categoría. */
export function AiCards({ cards }: { cards: AiCard[] }) {
  const mode = useResolvedMode();
  return (
    <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: `repeat(${Math.min(cards.length, 3)}, 1fr)` } }}>
      {cards.map((c, i) => {
        const color = CATEGORY[c.category]?.[mode] ?? CATEGORY.energy[mode];
        return (
          <Card key={i} sx={{ ...CARD_SX, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Box aria-hidden sx={{ color, display: 'flex', '& svg': { fontSize: '20px' } }}>{CAT_ICON[c.category] ?? <LightbulbOutlined />}</Box>
              <Typography variant="overline" color="textSecondary">
                {CATEGORY[c.category]?.label ?? ''}
              </Typography>
            </Stack>
            <Typography variant="h6" component="h3">{c.title}</Typography>
            <Typography color="textSecondary"><Rich>{c.body}</Rich></Typography>
          </Card>
        );
      })}
    </Box>
  );
}
