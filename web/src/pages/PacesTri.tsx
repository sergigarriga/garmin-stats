// Ritmos → Triatlón: qué harías hoy en cada distancia, cómo repartes el tiempo entre las tres disciplinas,
// tu forma en cada una, tus carreras tramo a tramo y tus transiciones entrenadas.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { BarChart } from '@mui/x-charts/BarChart';
import { type GarminData, toDate, type Tri, type TriPrediction, type TriSport } from '../data';
import { dateShort, dec1, duration, hmShort, int, pace, speedOf } from '../format';
import { SPORTS, useResolvedMode } from '../theme';
import { bandAxis, yClean } from '../charts';
import { CARD_SX, InfoTip, PillTabs, SectionTitle, chartSx } from '../ui';

const SPORT: Record<TriSport, { label: string; group: string; verb: string }> = {
  swim: { label: 'Natación', group: 'Natación', verb: 'a nadar' }, bike: { label: 'Bici', group: 'Bici', verb: 'a la bici' },
  run: { label: 'Carrera', group: 'Correr', verb: 'a correr' }, gym: { label: 'Fuerza', group: 'Fuerza', verb: 'a la fuerza' },
};
const LEGS = ['swim', 'bike', 'run'] as const;
/** Reparto habitual del tiempo de entreno en triatlón (%). */
const USUAL = { swim: [15, 25], bike: [45, 55], run: [25, 35] } as const;
const SHORT: Record<TriPrediction['key'], string> = { sprint: 'Sprint', olympic: 'Olímpico', half: '70.3', full: 'Ironman' };
const NEEDS = { swim: 'el test de natación (pestaña Natación)', bike: 'tu FTP o alguna salida en carretera (pestaña Bici)', run: 'una marca de carrera (pestaña Carrera)' };
const listEs = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0] ?? '');

function Prediction({ tri }: { tri: Tri }) {
  const mode = useResolvedMode();
  const [key, setKey] = useState<TriPrediction['key']>('olympic');
  const p = tri.predictions.find((x) => x.key === key) ?? tri.predictions[0];
  if (!p) return null;
  const rows = LEGS.map((l) => {
    const s = p[l], km = p.km[l], v = s ? speedOf(SPORT[l].group, s / 60 / km) : null;
    return { l, s, dist: l === 'swim' ? `${int(km * 1000)} m` : `${dec1(km).replace(',0', '')} km`, v: v ? `${v.v} ${v.u}` : '–' };
  });
  return (
    <Card data-new="tri" sx={{ ...CARD_SX, mb: 2 }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 1.5 }}><Typography variant="subtitle1">Lo que harías hoy</Typography><InfoTip k="triPrediction" /></Stack>
      <PillTabs label="Distancia" value={p.key} onChange={setKey} items={tri.predictions.map((x) => ({ value: x.key, label: SHORT[x.key] }))} sx={{ mb: 2 }} />
      {p.total ? (
        <>
          <Typography variant="caption" color="text.secondary">{p.name}</Typography>
          <Typography sx={{ fontSize: 38, fontWeight: 500, lineHeight: 1.1, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{duration(p.total)}</Typography>
          <Typography variant="body2" color="text.secondary">Entre {hmShort(p.lo! / 3600)} y {hmShort(p.hi! / 3600)}, según el día y el recorrido</Typography>
          <Box sx={{ display: 'flex', gap: '3px', mt: 2 }} aria-hidden>
            {rows.map(({ l, s }, i) => [
              i ? <Box key={`t${l}`} sx={{ flexGrow: p.trans / 2 / p.total!, flexBasis: 0, minWidth: 4, height: 16, borderRadius: 999, bgcolor: SPORTS.Otros[mode] }} /> : null,
              <Box key={l} sx={{ flexGrow: (s ?? 0) / p.total!, flexBasis: 0, minWidth: 4, height: 16, borderRadius: 999, bgcolor: SPORTS[SPORT[l].group][mode] }} />,
            ])}
          </Box>
          <Box sx={{ mt: 1.5 }}>
            {[...rows.map((r) => ({ key: r.l as string, label: SPORT[r.l].label, color: SPORTS[SPORT[r.l].group][mode], dist: r.dist, v: r.l === 'bike' && p.bikeW ? `${r.v} · ${p.bikeW} W` : r.v, s: r.s })),
              { key: 'trans', label: 'Transiciones', color: SPORTS.Otros[mode], dist: '', v: 'T1 + T2', s: p.trans }].map((r, i) => (
              <Stack key={r.key} direction="row" spacing={1.25} sx={{ py: 0.9, borderTop: i ? 1 : 0, borderColor: 'divider', alignItems: 'center', fontVariantNumeric: 'tabular-nums' }}>
                <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: r.color, flexShrink: 0 }} />
                <Box sx={{ flex: 1, minWidth: 0 }}><Typography variant="body2" sx={{ fontWeight: 500 }}>{r.label}</Typography>
                  <Typography variant="caption" color="text.secondary">{[r.dist, r.v].filter(Boolean).join(' · ')}</Typography></Box>
                <Typography sx={{ fontWeight: 600 }}>{duration(r.s)}</Typography>
              </Stack>
            ))}
          </Box>
          {p.short.length > 0 && (
            <Typography variant="body2" sx={{ mt: 1.5, p: 1.5, borderRadius: '14px', bgcolor: 'action.hover' }}>
              <b>Te falta fondo</b> para asegurar ese tiempo. En los últimos 2 meses, lo más largo ha sido {listEs(p.short.map((x) => (x.leg === 'swim'
                ? `${int(x.have * 1000)} m nadando (lo ideal, ${int(x.need * 1000)})` : `${dec1(x.have).replace(',0', '')} km ${x.leg === 'bike' ? 'en bici' : 'corriendo'} (lo ideal, ${int(x.need)})`)))}.
            </Typography>
          )}
        </>
      ) : <Typography color="text.secondary">Para calcularlo falta {listEs(p.missing.map((m) => NEEDS[m]))}.</Typography>}
    </Card>
  );
}

function Trend({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const hi = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${27 - (v / hi) * 24}`).join(' ');
  return <svg width="100%" height={30} viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden style={{ display: 'block', marginTop: 6 }}>
    <polyline points={pts} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

export default function PacesTri({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const mode = useResolvedMode();
  const tri = data.tri;
  if (!tri) return null;
  const { balance: b } = tri;
  const sports = (['swim', 'bike', 'run', 'gym'] as TriSport[]).filter((k) => b.weeks.some((w) => w[k].h > 0) || b.ctl[k].now >= 1);
  // La disciplina que se pasa de lo habitual y la que más lejos queda de su punto medio
  const mid = (l: typeof LEGS[number]) => b.share4![l] / ((USUAL[l][0] + USUAL[l][1]) / 2);
  const high = b.share4 ? LEGS.find((l) => b.share4![l] > USUAL[l][1] + 3) : undefined;
  const scarce = b.share4 ? [...LEGS].sort((x, y) => mid(x) - mid(y))[0] : 'swim';
  const low = b.share4 ? LEGS.filter((l) => b.share4![l] < USUAL[l][0] - 3) : [];
  return (
    <>
      <Prediction tri={tri} />

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Card sx={CARD_SX}>
          <Typography variant="subtitle1">Cómo repartes el tiempo</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Últimas 4 semanas completas: {dec1(b.hoursWeek4)} h por semana entre las tres</Typography>
          {b.share4 ? LEGS.map((l) => (
            <Box key={l} sx={{ mb: 1.5 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>{SPORT[l].label}</Typography>
                <Typography variant="body2" color="text.secondary"><Box component="b" sx={{ color: 'text.primary' }}>{b.share4![l]} %</Box> · lo habitual {USUAL[l][0]}-{USUAL[l][1]} %</Typography>
              </Stack>
              <Box sx={{ position: 'relative', height: 10, borderRadius: 999, bgcolor: 'action.hover' }}>
                <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${b.share4![l]}%`, borderRadius: 999, bgcolor: SPORTS[SPORT[l].group][mode] }} />
                {/* marcas de lo habitual */}
                {USUAL[l].map((x) => <Box key={x} sx={{ position: 'absolute', top: -3, bottom: -3, left: `${x}%`, width: 2, borderRadius: 1, bgcolor: 'text.primary', opacity: 0.45 }} />)}
              </Box>
            </Box>
          )) : <Typography variant="body2" color="text.secondary">Sin entrenos de las tres disciplinas en las últimas 4 semanas.</Typography>}
          {b.share4 && <Typography variant="body2" color="text.secondary">{low.length ? `Dale algo más de tiempo ${listEs(low.map((l) => SPORT[l].verb))}: es donde más vas a notar cada hora.`
            : high ? `Vas algo cargado de ${SPORT[high].label.toLowerCase()}: pasar parte de ese tiempo ${SPORT[scarce].verb} te daría más.` : 'Reparto equilibrado para triatlón.'}</Typography>}
        </Card>

        <Card sx={CARD_SX}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}><Typography variant="subtitle1">Tu forma en cada disciplina</Typography><InfoTip k="ctlSport" /></Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Carga media de 42 días; la línea son los últimos 6 meses</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            {sports.map((k) => {
              const t = b.ctl[k].trend, before = t.length > 4 ? t[t.length - 5] : null, d = before != null ? b.ctl[k].now - before : 0;
              return (
                <Box key={k} sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary">{SPORT[k].label}</Typography>
                  <Typography sx={{ fontSize: 22, fontWeight: 600, lineHeight: 1.15 }}>{int(b.ctl[k].now)}
                    <Box component="span" sx={{ fontSize: 12, fontWeight: 500, color: 'text.secondary', ml: 0.75 }}>{Math.abs(d) < 1 ? 'estable' : `${d > 0 ? '▲' : '▼'} ${int(Math.abs(d))} en 4 sem.`}</Box></Typography>
                  <Trend values={t} color={SPORTS[SPORT[k].group][mode]} />
                </Box>
              );
            })}
          </Box>
        </Card>

        <Card sx={{ ...CARD_SX, gridColumn: { md: '1 / -1' } }}>
          <Typography variant="subtitle1" sx={{ mb: 1 }}>Horas por semana</Typography>
          <BarChart height={240} sx={chartSx} grid={{ horizontal: true }} borderRadius={4}
            xAxis={[bandAxis(b.weeks.map((w) => w.start), { weekly: true })]} yAxis={[{ ...yClean, width: 32 }]}
            series={sports.map((k) => ({ data: b.weeks.map((w) => w[k].h), label: SPORT[k].label, stack: 'h', color: SPORTS[SPORT[k].group][mode],
              valueFormatter: (v: number | null) => (v ? `${dec1(v)} h` : null) }))} />
        </Card>
      </Box>

      {tri.races.length > 0 && (
        <>
          <SectionTitle>Tus carreras</SectionTitle>
          <Card sx={{ ...CARD_SX, py: 1 }}>
            {tri.races.map((r, i) => (
              <Box key={r.id} role="button" onClick={() => go(`act-${r.id}`)} sx={{ py: 1.5, borderTop: i ? 1 : 0, borderColor: 'divider', cursor: 'pointer' }}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1.5, alignItems: 'baseline' }}>
                  <Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600 }}>{r.name ?? r.kind}</Typography>
                    <Typography variant="caption" color="text.secondary">{r.kind} · {dateShort(toDate(r.d))} {toDate(r.d).getFullYear()}</Typography></Box>
                  <Typography sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{duration(r.total)}</Typography>
                </Stack>
                <Box sx={{ display: 'flex', gap: '3px', mt: 1 }} aria-hidden>
                  {r.legs.map((l, j) => <Box key={j} sx={{ flexGrow: l.s / r.total, flexBasis: 0, minWidth: 3, height: 8, borderRadius: 999,
                    bgcolor: SPORTS[l.leg === 'transition' || l.leg === 'other' ? 'Otros' : SPORT[l.leg].group][mode] }} />)}
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75, fontVariantNumeric: 'tabular-nums' }}>
                  {r.legs.filter((l) => l.leg !== 'transition' && l.leg !== 'other').map((l) => `${SPORT[l.leg as TriSport].label} ${duration(l.s)}`).join(' · ')}
                </Typography>
              </Box>
            ))}
          </Card>
        </>
      )}

      <SectionTitle help="transition">Transiciones entrenadas</SectionTitle>
      <Card sx={{ ...CARD_SX, py: tri.bricks.length ? 1 : undefined }}>
        {tri.bricks.length ? tri.bricks.map((x, i) => (
          <Stack key={x.runId} direction="row" spacing={1.5} role="button" onClick={() => go(`act-${x.runId}`)}
            sx={{ py: 1.1, borderTop: i ? 1 : 0, borderColor: 'divider', cursor: 'pointer', alignItems: 'baseline', fontVariantNumeric: 'tabular-nums' }}>
            <Typography variant="body2" color="text.secondary" sx={{ width: 52, flexShrink: 0 }}>{dateShort(toDate(x.d))}</Typography>
            <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>{x.bikeKm ? `${dec1(x.bikeKm)} km` : `${x.bikeMin} min`} de bici + {x.runKm ? `${dec1(x.runKm)} km` : `${x.runMin} min`} corriendo</Typography>
            {x.pace ? <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{pace(x.pace)}</Typography> : null}
          </Stack>
        )) : <Typography color="text.secondary">Ninguna en el último año. Correr 10-20 minutos nada más bajar de la bici, una vez cada una o dos semanas, es lo que más ayuda el día de la carrera.</Typography>}
      </Card>
      {tri.bricks.length > 0 && <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>{tri.bricksYear} en los últimos 12 meses. Cuenta correr menos de una hora después de bajar de la bici.</Typography>}
    </>
  );
}
