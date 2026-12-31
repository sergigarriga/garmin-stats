import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import SyncRounded from '@mui/icons-material/SyncRounded';
import { LineChart } from '../later';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { loadActivity, type Activity, type ActivityDetail as Detail, type GarminData, type LegKind } from '../data';
import { dateLong, dec1, distOf, distText, duration, int, pace, speedOf, speedText, time } from '../format';
import { cols, R, POWER_ZONES, SPORTS, ZONES, useCat, useResolvedMode } from '../theme';
import { CARD_SX, IconBubble, InfoTip, SectionTitle } from '../ui';
import { ChartCard, TABLE_SX, chartSx } from '../cards';
import { yClean } from '../charts';
import { SportIcon } from './sport';

const LEG: Record<LegKind, { label: string; group: string }> = {
  swim: { label: 'Natación', group: 'Natación' }, bike: { label: 'Bici', group: 'Bici' }, run: { label: 'Carrera', group: 'Correr' },
  transition: { label: 'Transición', group: 'Otros' }, other: { label: 'Otro tramo', group: 'Otros' },
};
const STROKE: Record<string, string> = { freestyle: 'Crol', backstroke: 'Espalda', breaststroke: 'Braza', butterfly: 'Mariposa', drill: 'Técnica', mixed: 'Mixto', im: 'Estilos' };
const LOAD_NOTE = {
  power: 'Sin pulso en esta sesión: la carga sale de tus vatios.',
  estimate: 'Sin pulso ni vatios en esta sesión: la carga es una estimación con tus sesiones parecidas.',
  included: 'Esta grabación repite otra del mismo rato: su carga ya está contada allí.',
};
const POWER_NAMES = ['Z1 recuperación', 'Z2 resistencia', 'Z3 tempo', 'Z4 umbral', 'Z5 VO2max', 'Z6 anaeróbica', 'Z7 sprint'];
const ZONE_NAMES = ['Z1 muy suave', 'Z2 suave', 'Z3 moderado', 'Z4 umbral', 'Z5 máximo'];

function RouteMap({ track, color }: { track: [number, number][]; color: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const mode = useResolvedMode();
  useEffect(() => {
    if (!ref.current || track.length < 2) return;
    const map = L.map(ref.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
    L.control.zoom({ zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
    // Mapa base gris de Esri (claro u oscuro según el tema): gratuito, sin clave, con atribución.
    const layer = mode === 'dark' ? 'Dark_Gray_Base' : 'Light_Gray_Base';
    L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${layer}/MapServer/tile/{z}/{y}/{x}`, {
      maxZoom: 16, attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap',
    }).addTo(map);
    const line = L.polyline(track, { color, weight: 4, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(map);
    const dot = (p: [number, number], fill: string) =>
      L.circleMarker(p, { radius: 7, color: '#fff', weight: 3, fillColor: fill, fillOpacity: 1 }).addTo(map);
    dot(track[0], '#188038');
    dot(track[track.length - 1], '#D93025');
    map.fitBounds(line.getBounds(), { padding: [24, 24] });
    // Salir a mitad de un zoom: Leaflet termina la animación sobre un mapa que ya no existe y da error
    return () => { (map as unknown as { _animatingZoom: boolean })._animatingZoom = false; map.remove(); };
  }, [track, color, mode]);
  return <Box ref={ref} sx={{ height: { xs: 280, md: 380 }, borderRadius: R.card, overflow: 'hidden', zIndex: 0,
    '& .leaflet-control-attribution': { fontSize: 12 } }} />;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>{label}</Typography>
      <Typography sx={{ fontSize: 24, fontWeight: 500, lineHeight: 1.2 }}>{value}</Typography>
      {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
    </Box>
  );
}

/** Fila de marcas de la sesión (vatios por duración, tiempos por distancia). */
function Best({ items }: { items: { label: string; value: string; sub?: string }[] }) {
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: cols(3), sm: `repeat(${Math.max(3, items.length)}, 1fr)` } }}>
      {items.map((i) => (
        <Box key={i.label}>
          <Typography variant="caption" color="text.secondary">{i.label}</Typography>
          <Typography sx={{ fontWeight: 600, fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>{i.value}</Typography>
          {i.sub && <Typography variant="caption" color="text.secondary">{i.sub}</Typography>}
        </Box>
      ))}
    </Box>
  );
}

/** Tiempo en cada zona (pulso o vatios), de la más alta a la más baja. */
function ZoneBars({ values, names, colors, from }: { values: number[]; names: string[]; colors: readonly string[]; from?: (i: number) => string | null }) {
  const total = values.reduce((s, v) => s + v, 0) || 1;
  return (
    <Stack spacing={1.5} sx={{ mt: 1 }}>
      {values.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => (
        <Box key={i}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">{names[i]}{from?.(i) ? <Box component="span" sx={{ color: 'text.secondary' }}> · {from(i)}</Box> : null}</Typography>
            <Typography variant="body2" color="text.secondary">{duration(v * 60)} · {Math.round((v / total) * 100)} %</Typography>
          </Stack>
          <Box sx={{ height: 10, borderRadius: 999, bgcolor: alpha(colors[i], 0.15), overflow: 'hidden' }}>
            <Box sx={{ height: '100%', width: `${(v / total) * 100}%`, bgcolor: colors[i], borderRadius: 999 }} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

const HEAD = { color: 'text.secondary', fontWeight: 500, py: 1.5, whiteSpace: 'nowrap' } as const;

/** Triatlón, duatlón…: cuánto duró cada tramo, con una barra proporcional y su tabla. */
function Legs({ legs }: { legs: NonNullable<Activity['legs']> }) {
  const mode = useResolvedMode();
  const total = legs.reduce((s, l) => s + l.s, 0) || 1;
  let t = 0;
  return (
    <>
      <SectionTitle help="transition">Tramo a tramo</SectionTitle>
      <Card sx={{ ...CARD_SX, p: 0, overflowX: 'auto' }}>
        <Box sx={{ display: 'flex', gap: '3px', px: { xs: 2, sm: 3 }, pt: 2, pb: 1 }} aria-hidden>
          {legs.map((l, i) => <Box key={i} sx={{ flexGrow: l.s / total, flexBasis: 0, minWidth: 4, height: 14, borderRadius: 999, bgcolor: SPORTS[LEG[l.leg].group][mode] }} />)}
        </Box>
        <Table size="small" sx={TABLE_SX}>
          <TableHead><TableRow>
            {['Tramo', 'Distancia', 'Tiempo', 'Ritmo', 'Pulso'].map((h, i) => <TableCell key={h} align={i ? 'right' : 'left'} sx={HEAD}>{h}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>
            {legs.map((l, i) => {
              const { label, group } = LEG[l.leg];
              const rest = l.leg === 'transition';
              if (rest) t += 1;
              return (
                <TableRow key={i}>
                  <TableCell sx={{ color: rest ? 'text.secondary' : undefined, fontWeight: rest ? 400 : 600 }}>{rest ? `T${t}` : label}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{rest ? '' : distText(group, l.km) ?? '–'}</TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{duration(l.s)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{rest ? '' : speedText({ group, km: l.km, pace: l.km ? l.s / 60 / l.km : undefined }) ?? '–'}</TableCell>
                  <TableCell align="right">{l.hr ?? '–'}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}

/** Vueltas del reloj: series de natación, intervalos de bici o de carrera (no se enseñan las automáticas de 1 km). */
function Laps({ laps, group }: { laps: Detail['laps']; group: string }) {
  const [all, setAll] = useState(false);
  const swim = group === 'Natación';
  const auto = !swim && laps.slice(0, -1).every((l) => Math.abs(l.dist - laps[0].dist) < 15 && l.dist >= 990);
  if (laps.length < 2 || auto) return null;
  const watts = laps.some((l) => l.power), hr = laps.some((l) => l.hr), stroke = swim && laps.some((l) => l.stroke);
  const real = laps.filter((l) => l.dist || l.time >= 3);  // el reloj marca descansos de 0 s entre series
  const list = all ? real : real.slice(0, 12);
  const unit = speedOf(group, 5)?.u ?? '';
  let n = 0;
  return (
    <>
      <SectionTitle>{swim ? 'Series' : 'Vueltas'}</SectionTitle>
      <Card sx={{ ...CARD_SX, p: 0, overflowX: 'auto' }}>
        <Table size="small" sx={TABLE_SX}>
          <TableHead><TableRow>
            {['N.º', ...(stroke ? ['Estilo'] : []), 'Distancia', 'Tiempo', unit, ...(watts ? ['Vatios'] : []), ...(hr ? ['Pulso'] : [])]
              .map((h, i) => <TableCell key={h} align={i && h !== 'Estilo' ? 'right' : 'left'} sx={HEAD}>{h}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>
            {list.map((l, i) => {
              const rest = !l.dist;
              return (
                <TableRow key={i} sx={{ '& td': rest ? { color: 'text.secondary' } : {} }}>
                  <TableCell>{rest ? (stroke ? '' : 'Descanso') : (n += 1)}</TableCell>
                  {stroke && <TableCell>{rest ? 'Descanso' : STROKE[l.stroke ?? ''] ?? '–'}</TableCell>}
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{rest ? '–' : l.dist < 1000 || swim ? `${int(l.dist)} m` : `${dec1(l.dist / 1000)} km`}</TableCell>
                  <TableCell align="right">{duration(l.time)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{(() => { const v = rest ? null : speedOf(group, l.time / 60 / (l.dist / 1000)); return v ? v.v : '–'; })()}</TableCell>
                  {watts && <TableCell align="right">{l.power ? `${l.power} W` : '–'}</TableCell>}
                  {hr && <TableCell align="right">{l.hr ?? '–'}</TableCell>}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {real.length > 12 && <Box sx={{ p: 1, textAlign: 'center' }}><Button onClick={() => setAll((v) => !v)}>{all ? 'Ver menos' : `Ver todas (${real.length})`}</Button></Box>}
      </Card>
    </>
  );
}

export default function ActivityDetail({ data, id, back, onRefresh, refreshing = false, reload = 0 }:
  { data: GarminData; id: number; back: () => void; onRefresh?: () => void; refreshing?: boolean; reload?: number }) {
  const cat = useCat();
  const mode = useResolvedMode();
  const a = data.activities.find((x) => x.id === id);
  const [d, setD] = useState<Detail | null | undefined>(undefined);
  useEffect(() => { setD(undefined); loadActivity(id).then(setD); }, [id]);
  // Tras «Actualizar con Garmin» se relee el detalle sin vaciar la página (no parpadea).
  useEffect(() => { if (reload) loadActivity(id, true).then((v) => { if (v) setD(v); }); }, [id, reload]);

  if (!a) return <Typography>Actividad no encontrada.</Typography>;
  const color = SPORTS[a.group]?.[mode] ?? cat('training');
  const isRun = a.group === 'Correr' || a.group === 'Cinta';
  const isBike = a.group === 'Bici', isSwim = a.group === 'Natación';
  const ride = isBike ? data.bike?.sessions.find((x) => x.id === a.id) : undefined;
  const col = (name: string) => (d ? d.cols.indexOf(name) : -1);
  const series = d?.series ?? [];
  const hasKm = series.some((r) => (r[col('km')] ?? 0) > 0.2);
  const x = series.map((r) => (hasKm ? (r[col('km')] as number | null) : ((r[col('t')] as number) / 60)));
  const xAxis = [{ data: x, scaleType: 'linear' as const, disableLine: true, disableTicks: true,
    // La unidad, solo en la primera marca: las demás son números y así caben enteras
    valueFormatter: (v: number | null, ctx: { location: string }) => {
      if (v == null) return '';
      const n = hasKm ? dec1(v).replace(/,0$/, '') : int(v);
      return ctx.location === 'tick' && v > 0 ? n : `${n} ${hasKm ? 'km' : 'min'}`;
    } }];
  const pick = (name: string) => series.map((r) => (r[col(name)] as number | null) ?? null);
  // La serie viene siempre en min/km: en bici se pinta en km/h y nadando en min/100 m
  const paceS = pick('pace').map((v) => (v == null ? null : isBike ? (v > 0.6 && v < 20 ? 60 / v : null) : isSwim ? (v > 9 && v < 45 ? v / 10 : null) : v > 2 && v < 15 ? v : null));
  const watts = pick('w');
  const mean = speedOf(a.group, a.pace);
  const totalZ = (d?.zones ?? a.z).reduce((s, v) => s + v, 0);
  const totalP = (a.pz ?? []).reduce((s, v) => s + v, 0);
  const splitKm = d && d.splits.length > 1 ? d.splits[1].km - d.splits[0].km : 1;
  const splitW = !!d?.splits.some((s) => s.w), splitHr = !!d?.splits.some((s) => s.hr), splitEl = !!d?.splits.some((s) => s.elev != null);
  const sum = distOf(a.group, a.km);

  const start = new Date(a.start);
  const stats = [
    sum ? { label: 'Distancia', value: `${sum.v} ${sum.u}` } : null,
    { label: 'Tiempo', value: duration((a.min ?? 0) * 60) },
    speedText(a) && mean ? { label: mean.label, value: `${mean.v} ${mean.u}` } : null,
    a.np ? { label: 'Potencia normalizada', value: `${a.np} W`, sub: a.w ? `media ${a.w} W` : undefined } : a.w ? { label: 'Potencia media', value: `${a.w} W` } : null,
    ride?.if && !ride.badPower ? { label: 'Intensidad (IF)', value: ride.if.toFixed(2).replace('.', ','), sub: ride.tss ? `${ride.tss} TSS` : undefined } : null,
    a.hr ? { label: 'Pulso medio', value: `${a.hr} lpm`, sub: a.hrMax ? `máx. ${a.hrMax}` : undefined } : null,
    d?.elevGain ? { label: 'Desnivel', value: `${d.elevGain} m` } : null,
    a.cal ? { label: 'Calorías', value: `${int(a.cal)} kcal` } : null,
    a.trimp != null && a.loadSrc !== 'included' ? { label: 'Carga', value: `${a.loadSrc ? '≈ ' : ''}${int(a.trimp)}` } : null,
    a.vo2 != null ? { label: 'VO2max', value: dec1(a.vo2) } : null,
    a.cad && isRun ? { label: 'Cadencia', value: `${a.cad} ppm` } : null,
    a.rpm ? { label: 'Cadencia', value: `${a.rpm} rpm`, sub: 'pedaladas por minuto' } : null,
    a.swolf ? { label: 'SWOLF', value: int(a.swolf), sub: a.poolM ? `piscina de ${dec1(a.poolM).replace(',0', '')} m` : undefined } : null,
    a.sr ? { label: 'Brazadas', value: `${a.sr} /min`, sub: a.spl ? `${dec1(a.spl)} por largo` : undefined } : null,
  ].filter(Boolean) as { label: string; value: string; sub?: string }[];

  return (
    <Box>
      <Stack direction="row" sx={{ mb: 2, flexWrap: 'wrap', rowGap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
        <Button startIcon={<ArrowBackRounded />} onClick={back} sx={{ ml: -1 }}>Volver</Button>
        {/* Mientras actualiza solo se ve el indicador de siempre (cabecera / bolita de arriba): el botón se quita para no duplicarlo. */}
        {onRefresh && !refreshing && (
          <Button variant="outlined" onClick={onRefresh} startIcon={<SyncRounded />}>
            Actualizar con Garmin
          </Button>
        )}
      </Stack>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 3 }}>
        <IconBubble color={color} size={52}><SportIcon group={a.group} /></IconBubble>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 24, sm: 32 } }}>{a.name ?? a.group}</Typography>
          <Typography color="text.secondary">
            {dateLong(start).replace(/^\w/, (c) => c.toUpperCase())} · {time(start)}{d?.location ? ` · ${d.location}` : ''}
          </Typography>
        </Box>
      </Stack>

      <Card sx={{ ...CARD_SX, mb: 2 }}>
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: cols(2), sm: 'repeat(3, 1fr)', md: `repeat(${Math.min(stats.length, 5)}, 1fr)` } }}>
          {stats.map((s) => <Stat key={s.label} {...s} />)}
        </Box>
        {a.loadSrc && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>{LOAD_NOTE[a.loadSrc]}</Typography>}
        {ride?.badPower && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Los vatios de esta salida no cuadran con los tuyos (¿un potenciómetro sin calibrar o de otra persona?): no cuentan para tu FTP.</Typography>}
      </Card>

      {a.legs && a.legs.length > 1 && <Box sx={{ mb: 2, '& > div:first-of-type': { mt: 0 } }}><Legs legs={a.legs} /></Box>}
      {isBike && a.pw && !ride?.badPower && (
        <Card sx={{ ...CARD_SX, mb: 2 }}>
          <Typography variant="subtitle1" sx={{ mb: 1.5 }}>Tus mejores vatios en esta salida</Typography>
          <Best items={[['5', '5 s'], ['60', '1 min'], ['300', '5 min'], ['1200', '20 min'], ['3600', '1 h']].filter(([k]) => a.pw![k]).map(([k, l]) => ({ label: l, value: `${a.pw![k]} W` }))} />
        </Card>
      )}
      {isSwim && a.sb && Object.keys(a.sb).length > 0 && (
        <Card sx={{ ...CARD_SX, mb: 2 }}>
          <Typography variant="subtitle1" sx={{ mb: 1.5 }}>Lo más rápido de este nado</Typography>
          <Best items={Object.entries(a.sb).sort((x, y) => Number(x[0]) - Number(y[0])).map(([m, s]) => ({ label: `${int(Number(m))} m`, value: duration(s), sub: Number(m) === 100 ? '' : `${speedOf('Natación', (s / 60) / (Number(m) / 1000))!.v} /100 m` }))} />
        </Card>
      )}

      {d === undefined && <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box>}
      {d === null && !a.sets?.length && <Typography color="text.secondary">No hay detalle segundo a segundo para esta actividad.</Typography>}

      {d && (
        <>
          {d.track.length > 1 && (
            <Card sx={{ ...CARD_SX, p: 1, mb: 2 }}><RouteMap track={d.track} color={color} /></Card>
          )}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '1fr 1fr' },
            '& > :last-child:nth-child(odd)': { gridColumn: '1 / -1' } }}>
            {pick('hr').some((v) => v != null) && (
              <ChartCard title="Pulso" help="zones" subtitle={a.hr ? `Media ${a.hr} lpm${d.minHr ? ` · mínimo ${d.minHr}` : ''}` : undefined}>
                <LineChart height={220} sx={chartSx} grid={{ horizontal: true }} hideLegend xAxis={xAxis} yAxis={[{ ...yClean }]}
                  series={[{ data: pick('hr'), color: cat('heart'), showMark: false, area: true, curve: 'monotoneX', label: 'Pulso', valueFormatter: (v) => (v == null ? '–' : `${v} lpm`) }]} />
              </ChartCard>
            )}
            {watts.some((v) => v) && (
              <ChartCard title="Potencia" help="ftp" subtitle={a.np ? `Normalizada ${a.np} W${a.w ? ` · media ${a.w} W` : ''}` : undefined}>
                <LineChart height={220} sx={chartSx} grid={{ horizontal: true }} hideLegend xAxis={xAxis} yAxis={[{ ...yClean, min: 0 }]}
                  series={[{ data: watts, color, showMark: false, curve: 'monotoneX', label: 'Potencia', valueFormatter: (v) => (v == null ? '–' : `${int(v)} W`) }]} />
              </ChartCard>
            )}
            {isBike && paceS.some((v) => v != null) && (
              <ChartCard title="Velocidad" subtitle={mean ? `Media ${mean.v} km/h` : undefined}>
                <LineChart height={220} sx={chartSx} grid={{ horizontal: true }} hideLegend xAxis={xAxis} yAxis={[{ ...yClean, min: 0 }]}
                  series={[{ data: paceS, color: cat('recovery'), showMark: false, curve: 'monotoneX', label: 'Velocidad', valueFormatter: (v) => (v == null ? '–' : `${dec1(v)} km/h`) }]} />
              </ChartCard>
            )}
            {isSwim && paceS.some((v) => v != null) && (
              <ChartCard title="Ritmo" subtitle={mean ? `Medio ${mean.v} /100 m · más arriba = más rápido` : undefined}>
                <LineChart height={220} sx={chartSx} grid={{ horizontal: true }} hideLegend xAxis={xAxis}
                  yAxis={[{ ...yClean, reverse: true, valueFormatter: (v: number) => pace(v).replace(' /km', '') }]}
                  series={[{ data: paceS, color, showMark: false, curve: 'monotoneX', label: 'Ritmo', valueFormatter: (v) => (v == null ? '–' : pace(v).replace('/km', '/100 m')) }]} />
              </ChartCard>
            )}
            {isRun && paceS.some((v) => v != null) && (
              <ChartCard title="Ritmo" subtitle={a.pace ? `Medio ${pace(a.pace)} · más arriba = más rápido` : undefined}>
                <LineChart height={220} sx={chartSx} grid={{ horizontal: true }} hideLegend xAxis={xAxis}
                  yAxis={[{ ...yClean, reverse: true, valueFormatter: (v: number) => pace(v).replace(' /km', '') }]}
                  series={[{ data: paceS, color, showMark: false, curve: 'monotoneX', label: 'Ritmo', valueFormatter: (v) => pace(v) }]} />
              </ChartCard>
            )}
            {pick('alt').some((v) => v != null) && (
              <ChartCard title="Altitud" subtitle={d.elevGain ? `+${d.elevGain} m de desnivel` : undefined}>
                <LineChart height={220} sx={chartSx} grid={{ horizontal: true }} hideLegend xAxis={xAxis} yAxis={[{ ...yClean }]}
                  series={[{ data: pick('alt'), color: cat('activity'), showMark: false, area: true, curve: 'monotoneX', label: 'Altitud', valueFormatter: (v) => (v == null ? '–' : `${int(v)} m`) }]} />
              </ChartCard>
            )}
            {totalZ > 0 && (
              <ChartCard title="Tiempo en cada zona" help="zones">
                <ZoneBars values={d.zones} names={ZONE_NAMES} colors={ZONES[mode]} from={(i) => (d.zoneFloors?.[i] ? `desde ${d.zoneFloors[i]} lpm` : null)} />
              </ChartCard>
            )}
            {totalP > 1 && !ride?.badPower && (
              <ChartCard title="Tiempo por zona de potencia" help="ftp" subtitle="Con las zonas de tu reloj">
                <ZoneBars values={a.pz!} names={POWER_NAMES} colors={POWER_ZONES[mode]} />
              </ChartCard>
            )}
          </Box>

          {d.splits.length > 1 && (
            <>
              <SectionTitle>{splitKm > 1 ? `Parciales cada ${splitKm} km` : 'Parciales por kilómetro'}</SectionTitle>
              <Card sx={{ ...CARD_SX, p: 0, overflowX: 'auto' }}>
                <Table size="small" sx={TABLE_SX}>
                  <TableHead>
                    <TableRow>
                      {['Km', 'Tiempo', isBike ? 'Velocidad' : 'Ritmo', '', ...(splitW ? ['Vatios'] : []), ...(splitHr ? ['Pulso'] : []), ...(splitEl ? ['Desnivel'] : [])].map((h, i) => (
                        <TableCell key={i} align={i ? 'right' : 'left'} sx={{ color: 'text.secondary', fontWeight: 500, py: 1.5, ...(i === 3 ? { display: { xs: 'none', sm: 'table-cell' } } : {}) }}>{h}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(() => {
                      const ps = d.splits.map((s) => s.pace);
                      const fast = Math.min(...ps), slow = Math.max(...ps);
                      return d.splits.map((s) => {
                        const w = slow > fast ? 30 + 70 * ((slow - s.pace) / (slow - fast)) : 100;
                        return (
                          <TableRow key={s.km} hover>
                            <TableCell>{s.km}</TableCell>
                            <TableCell align="right">{duration(s.time)}</TableCell>
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{(() => { const v = speedOf(a.group, s.pace); return v ? `${v.v} ${v.u}` : '–'; })()}</TableCell>
                            <TableCell sx={{ width: { sm: 180 }, display: { xs: 'none', sm: 'table-cell' } }}>
                              <Box sx={{ height: 8, width: `${w}%`, borderRadius: 999, bgcolor: color, opacity: s.pace === fast ? 1 : 0.55 }} />
                            </TableCell>
                            {splitW && <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{s.w ? `${int(s.w)} W` : '–'}</TableCell>}
                            {splitHr && <TableCell align="right">{s.hr ?? '–'}</TableCell>}
                            {splitEl && <TableCell align="right">{s.elev == null ? '–' : `${s.elev > 0 ? '+' : ''}${s.elev} m`}</TableCell>}
                          </TableRow>
                        );
                      });
                    })()}
                  </TableBody>
                </Table>
              </Card>
            </>
          )}

          {(isRun || isBike || isSwim) && <Laps laps={d.laps} group={a.group} />}

          {a.sets && a.sets.length > 0 && (
            <>
              <SectionTitle>Ejercicios</SectionTitle>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '1fr 1fr' } }}>
                {Object.entries(a.sets.reduce<Record<string, typeof a.sets>>((m, s) => { (m[s.name ?? s.ex] ??= []).push(s); return m; }, {}))
                  .map(([ex, ss]) => {
                    const reps = ss!.reduce((t, s) => t + s.reps, 0);
                    const secs = ss!.reduce((t, s) => t + (s.reps ? 0 : s.dur ?? 0), 0);
                    const top = ss!.find((s) => s.kgMax)?.kgMax;
                    const clock = (v: number) => (v >= 60 ? `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}` : `${Math.round(v)} s`);
                    return (
                    <Card key={ex} sx={{ ...CARD_SX, py: 2 }}>
                      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}>
                        <Typography variant="subtitle1" sx={{ lineHeight: 1.25 }}>{ex}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                          {ss!.length} series · {reps ? `${reps} reps` : clock(secs)}
                        </Typography>
                      </Stack>
                      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                        {ss!.map((s, i) => (
                          <Box key={i} sx={{ px: 1.5, py: 0.5, borderRadius: R.control, fontSize: 14, fontWeight: 500,
                            bgcolor: alpha(color, mode === 'dark' ? 0.18 : 0.1) }}>
                            {s.reps ? `${s.reps}${s.kg ? ` × ${top ? '≈' : ''}${dec1(s.kg)} kg` : ' reps'}` : clock(s.dur ?? 0)}
                          </Box>
                        ))}
                      </Stack>
                      {top && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                          Garmin solo da el total de este ejercicio: se muestra el peso medio. Serie más pesada: {dec1(top)} kg.
                        </Typography>
                      )}
                    </Card>
                    );
                  })}
              </Box>
              {a.sets.every((s) => !s.kg) && a.sets.some((s) => s.reps) && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                  El reloj no guardó el peso de estas series. Si lo confirmas en el reloj al terminar cada serie, el coach podrá subir las cargas.
                </Typography>
              )}
            </>
          )}

          {isRun && (d.stride || d.gct || d.vertOsc) && (
            <>
              <SectionTitle>Técnica de carrera</SectionTitle>
              <Card sx={{ ...CARD_SX }}>
                <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: cols(2), md: 'repeat(4, 1fr)' } }}>
                  {a.cad ? <Stat label="Cadencia" value={`${a.cad} ppm`} sub="pasos por minuto" /> : null}
                  {d.stride ? <Stat label="Zancada" value={`${dec1(d.stride)} m`} /> : null}
                  {d.gct ? <Stat label="Contacto con el suelo" value={`${d.gct} ms`} sub="menos = más reactivo" /> : null}
                  {d.vertOsc ? <Stat label="Oscilación vertical" value={`${dec1(d.vertOsc)} cm`} sub="cuánto botas al correr" /> : null}
                </Box>
              </Card>
            </>
          )}
          <Box sx={{ mt: 2 }}><InfoTip k="trimp" /> <Typography component="span" variant="body2" color="text.secondary">Qué es la carga</Typography></Box>
        </>
      )}
    </Box>
  );
}
