// Ritmos → Bici: tu FTP y de dónde sale, tus zonas de potencia, tus mejores vatios, los km por semana y las últimas salidas.
import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { BarChart } from '@mui/x-charts/BarChart';
import DirectionsBikeRounded from '@mui/icons-material/DirectionsBikeRounded';
import { call } from '../account';
import { isoLocal, refreshData, toDate, type Bike, type GarminData } from '../data';
import { dateShort, dec1, int, monthShort } from '../format';
import { POWER_ZONES, SPORTS, useResolvedMode } from '../theme';
import { bandAxis, yClean } from '../charts';
import { CARD_SX, IconBubble, InfoTip, chartSx } from '../ui';
import { DIALOG, ZoneRow, online } from './pacesParts';

/** Test de 20 minutos (FTP = 95 % de los vatios medios) o el FTP directo si ya lo sabes. */
function FtpDialog({ open, onClose, hasTest }: { open: boolean; onClose: () => void; hasTest: boolean }) {
  const [kind, setKind] = useState<'p20_w' | 'ftp_w'>('p20_w');
  const [watts, setWatts] = useState('');
  const [date, setDate] = useState(isoLocal(new Date()));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setErr(null); setWatts(''); setDate(isoLocal(new Date())); } }, [open]);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    try { await call('./api/settings/bike', body); refreshData(); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const w = Number(watts.replace(',', '.'));
  const save = () => {
    if (!w) { setErr('Escribe los vatios, por ejemplo 210.'); return; }
    send({ [kind]: w, date });
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth slotProps={DIALOG}>
      <DialogTitle sx={{ pb: 1 }}>Tu FTP en bici</DialogTitle>
      <DialogContent>
        <ToggleButtonGroup exclusive fullWidth size="small" value={kind} onChange={(_, v) => v && setKind(v)}
          sx={{ mb: 2, p: 0.5, borderRadius: 999, bgcolor: 'action.hover', '& .MuiToggleButton-root': { border: 0, borderRadius: '999px !important', py: 0.75 },
            '& .MuiToggleButton-root.Mui-selected': { bgcolor: 'var(--mui-palette-background-paper) !important', color: 'primary.main', fontWeight: 600, boxShadow: '0 1px 3px rgba(0,0,0,.18)' } }}>
          <ToggleButton value="p20_w">Test de 20 min</ToggleButton>
          <ToggleButton value="ftp_w">Ya sé mi FTP</ToggleButton>
        </ToggleButtonGroup>
        {kind === 'p20_w' ? (
          <Typography component="ol" color="text.secondary" sx={{ pl: 2.5, mt: 0, mb: 2, '& li': { mb: 0.5 } }}>
            <li>Calienta 20 minutos con 3 acelerones de 1 minuto.</li>
            <li>Pedalea <b>5 minutos fuerte</b> y luego 10 suaves.</li>
            <li>Haz <b>20 minutos a tope</b>, lo más constante que puedas (rodillo o una subida).</li>
            <li>Apunta los vatios medios de esos 20 minutos.</li>
          </Typography>
        ) : (
          <Typography color="text.secondary" sx={{ mb: 2 }}>Los vatios que podrías aguantar una hora a tope. Ponlo si lo tienes de otro test o de tu rodillo.</Typography>
        )}
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5}>
            <TextField label={kind === 'p20_w' ? 'Vatios medios' : 'FTP (W)'} placeholder="210" value={watts} onChange={(e) => setWatts(e.target.value)} sx={{ flex: 1 }}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
            <TextField label="Fecha" type="date" value={date} onChange={(e) => setDate(e.target.value)} sx={{ flex: 1.2 }}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: isoLocal(new Date()) } }} />
          </Stack>
          {kind === 'p20_w' && w >= 53 && w <= 526 && <Typography variant="body2" color="text.secondary">Tu FTP sería de <b>{Math.round(w * 0.95)} W</b> (el 95 %).</Typography>}
          {err && <Alert severity="error" sx={{ borderRadius: '14px' }}>{err}</Alert>}
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {hasTest && <Button color="error" disabled={busy} onClick={() => send({ clear: true })} sx={{ borderRadius: 999, mr: 'auto' }}>Quitar</Button>}
            <Button onClick={onClose} sx={{ borderRadius: 999 }}>Cancelar</Button>
            <Button variant="contained" disableElevation disabled={busy || !online} onClick={save} sx={{ borderRadius: 999 }}>{busy ? 'Guardando…' : 'Guardar'}</Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

function sourceText(f: NonNullable<Bike['ftp']>) {
  if (f.source === 'watch') return `El de tu cuenta de Garmin${f.since ? `, sin cambios desde ${monthShort(toDate(f.since))}` : ''}`;
  return `${f.label}${f.date ? ` · ${dateShort(toDate(f.date))}` : ''}`;
}

export default function PacesBike({ data, go }: { data: GarminData; go: (k: string) => void }) {
  const mode = useResolvedMode();
  const [open, setOpen] = useState(false);
  const color = SPORTS.Bici[mode];
  const b = data.bike;
  const f = b?.ftp;
  const max = Math.max(1, ...(b?.curve ?? []).map((c) => c.w));
  return (
    <>
      <Card sx={{ ...CARD_SX, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
            <IconBubble color={color} size={48}><DirectionsBikeRounded /></IconBubble>
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}><Typography variant="caption" color="text.secondary">Tu potencia umbral (FTP)</Typography><InfoTip k="ftp" /></Stack>
              {f ? (
                <>
                  <Typography sx={{ fontSize: 34, fontWeight: 500, lineHeight: 1.1 }}>{int(f.w)}<Box component="span" sx={{ fontSize: 16, color: 'text.secondary', fontWeight: 400 }}> W{b?.wkg ? ` · ${b.wkg.toFixed(1).replace('.', ',')} W/kg` : ''}</Box></Typography>
                  <Typography variant="body2" color="text.secondary">{sourceText(f)}</Typography>
                </>
              ) : <Typography variant="body2" color="text.secondary">{b ? 'Tus salidas no llevan vatios. Con un rodillo o un potenciómetro, haz el test y tendrás tus zonas; mientras tanto, guíate por el pulso.' : 'Con el test de 20 minutos salen tus zonas de potencia y el coach puede programarte bici por vatios.'}</Typography>}
            </Box>
          </Stack>
          <Button variant={f?.source === 'test' && !f.stale ? 'outlined' : 'contained'} disableElevation onClick={() => setOpen(true)} disabled={!online}
            sx={{ borderRadius: 999, alignSelf: { xs: 'flex-start', sm: 'center' }, flexShrink: 0 }}>{f?.source === 'test' ? 'Repetir el test' : 'Poner mi test'}</Button>
        </Stack>
        {f?.stale && <Alert severity="info" sx={{ borderRadius: '14px', mt: 2 }}>{f.source === 'watch'
          ? 'Garmin lleva más de un año sin cambiar este número: puede que ya no sea el tuyo. Un test de 20 minutos lo aclara.'
          : 'Tu test tiene más de 4 meses: repítelo para que las zonas sean las de ahora.'}</Alert>}
        {!!f?.others.length && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Otras pistas: {f.others.map((o) => `${o.label.replace(/^(Tu|FTP)/, (t) => (t === 'Tu' ? 'tu' : t))} → ${o.w} W`).join(' · ')}.</Typography>}
      </Card>

      {b && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
          {b.zones.length > 0 && (
            <Card sx={CARD_SX}>
              <Typography variant="subtitle1" sx={{ mb: 1.5 }}>Zonas de potencia</Typography>
              <Stack spacing={1}>
                {b.zones.map((z) => <ZoneRow key={z.zone} n={z.zone} color={POWER_ZONES[mode][z.zone - 1]} name={z.name} sub={z.use}
                  value={z.lo === 0 ? `hasta ${z.hi}` : z.hi ? `${z.lo}–${z.hi}` : `más de ${z.lo}`} unit="W" />)}
              </Stack>
            </Card>
          )}
          <Stack spacing={2}>
            {b.curve.length > 0 && (
              <Card sx={CARD_SX}>
                <Typography variant="subtitle1">Tus mejores vatios</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Barra clara: tu mejor marca. Barra fuerte: últimos 90 días.</Typography>
                <Stack spacing={1.25}>
                  {b.curve.map((c) => (
                    <Box key={c.s} onClick={() => go(`act-${c.id}`)} role="button" sx={{ cursor: 'pointer' }}>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 0.5, gap: 1 }}>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>{c.label}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {c.w90 ? <><Box component="b" sx={{ color: 'text.primary' }}>{c.w90} W</Box> · </> : null}{c.w90 === c.w ? 'tu mejor marca' : `récord ${c.w} W (${monthShort(toDate(c.d))})`}
                        </Typography>
                      </Stack>
                      <Box sx={{ position: 'relative', height: 8, borderRadius: 999, bgcolor: 'action.hover', overflow: 'hidden' }}>
                        <Box sx={{ position: 'absolute', inset: 0, width: `${(c.w / max) * 100}%`, borderRadius: 999, bgcolor: color, opacity: 0.3 }} />
                        {c.w90 ? <Box sx={{ position: 'absolute', inset: 0, width: `${(c.w90 / max) * 100}%`, borderRadius: 999, bgcolor: color }} /> : null}
                      </Box>
                    </Box>
                  ))}
                </Stack>
              </Card>
            )}
            {(b.longest || b.fastest) && (
              <Card sx={CARD_SX}>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                  {b.longest && <Box role="button" onClick={() => go(`act-${b.longest!.id}`)} sx={{ cursor: 'pointer' }}>
                    <Typography variant="caption" color="text.secondary">Salida más larga</Typography>
                    <Typography sx={{ fontWeight: 600 }}>{dec1(b.longest.km)} km</Typography>
                    <Typography variant="caption" color="text.secondary">{monthShort(toDate(b.longest.d))}</Typography></Box>}
                  {b.fastest && <Box role="button" onClick={() => go(`act-${b.fastest!.id}`)} sx={{ cursor: 'pointer' }}>
                    <Typography variant="caption" color="text.secondary">Más rápida (20 km o más)</Typography>
                    <Typography sx={{ fontWeight: 600 }}>{dec1(b.fastest.kmh)} km/h</Typography>
                    <Typography variant="caption" color="text.secondary">{dec1(b.fastest.km)} km · {monthShort(toDate(b.fastest.d))}</Typography></Box>}
                </Box>
              </Card>
            )}
          </Stack>
          <Card sx={{ ...CARD_SX, gridColumn: { md: '1 / -1' } }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="subtitle1">Kilómetros por semana</Typography>
              <Typography variant="caption" color="text.secondary">{b.totals.sessions90 ? `90 días: ${b.totals.sessions90} ${b.totals.sessions90 === 1 ? 'salida' : 'salidas'} · ${int(b.totals.km90)} km · ${int(b.totals.h90)} h` : 'Sin salidas en los últimos 90 días'}</Typography>
            </Stack>
            {b.weeks.some((w) => w.km) && <BarChart height={200} sx={chartSx} grid={{ horizontal: true }} borderRadius={5} hideLegend
              xAxis={[bandAxis(b.weeks.map((w) => w.start), { weekly: true })]} yAxis={[{ ...yClean, width: 44 }]}
              series={[{ data: b.weeks.map((w) => w.km), label: 'Km', color, valueFormatter: (v) => `${dec1(v)} km` }]} />}
            <Box sx={{ mt: 1 }}>
              {b.sessions.slice(-6).reverse().map((s, i) => (
                <Stack key={s.id} direction="row" spacing={1.5} role="button" onClick={() => go(`act-${s.id}`)}
                  sx={{ py: 0.9, borderTop: i ? 1 : 0, borderColor: 'divider', cursor: 'pointer', alignItems: 'baseline', fontSize: 14, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                  <Box sx={{ width: 52, flexShrink: 0 }}>{dateShort(toDate(s.d))}</Box>
                  <Box sx={{ flex: 1, minWidth: 0, color: 'text.primary' }}>{s.km ? `${dec1(s.km)} km` : `${int(s.min)} min`}{s.indoor ? <Box component="span" sx={{ color: 'text.secondary' }}> · rodillo</Box> : null}</Box>
                  <Box sx={{ whiteSpace: 'nowrap' }}>{s.kmh ? `${dec1(s.kmh)} km/h` : ''}</Box>
                  <Box sx={{ width: 56, textAlign: 'right', whiteSpace: 'nowrap' }}>{s.np ? `${s.np} W` : s.hr ? `${s.hr} lpm` : '–'}</Box>
                  {s.tss != null && <Box sx={{ width: 60, textAlign: 'right', display: { xs: 'none', sm: 'block' } }}>{s.tss} TSS</Box>}
                </Stack>
              ))}
            </Box>
            {!!b.badPower && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{b.badPower === 1 ? 'Una salida tiene' : `${b.badPower} salidas tienen`} vatios imposibles para ti (potenciómetro mal calibrado o de otra persona) y no cuentan.</Typography>}
          </Card>
        </Box>
      )}
      <FtpDialog open={open} onClose={() => setOpen(false)} hasTest={!!b?.test} />
    </>
  );
}
