// "Tu tiempo" (minutos que tienes cada día) y "El tiempo que hará" (ciudad y previsión) en la página del Plan.
// Guardar no llama a la IA: el plan se reajusta con el botón (o solo el lunes), así no se gasta en cada cambio.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { dateFmt } from '../format';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import { Tip as Tooltip } from '../later';
import Typography from '@mui/material/Typography';
import SearchRounded from '@mui/icons-material/SearchRounded';
import LocationOnRounded from '@mui/icons-material/LocationOnRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import { call } from '../api';
import { isoLocal, refreshData, toDate, type Availability, type CoachView, type Place, type WeatherBlock, type WeatherDay } from '../data';
import { R, useResolvedMode, fs, fsMax } from '../theme';
import { Label } from '../figures';
import { Seg } from '../liquid';
import { CARD_SX } from '../ui';
import { minLabel, minShort } from './planTags';
import { WX_COLOR, WeatherIcon } from './weather';

type Mode = 'light' | 'dark';
const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
/** Atajos: null = libre (el coach decide), 0 = nada. */
const QUICK: { v: number | null; label: string }[] = [
  { v: null, label: 'Libre' }, { v: 30, label: '30 min' }, { v: 45, label: '45 min' }, { v: 60, label: '1 h' },
  { v: 90, label: '1 h 30' }, { v: 120, label: '2 h' }, { v: 180, label: '3 h' }, { v: 0, label: 'Nada' },
];

const weekday = (iso: string) => (toDate(iso).getDay() + 6) % 7;  // 0 = lunes

/** Minutos de una fecha: el día concreto manda sobre la semana tipo. */
export function availFor(a: Availability | null | undefined, iso: string): number | null | undefined {
  if (!a) return undefined;
  if (iso in a.days) return a.days[iso];
  return a.weekly[String(weekday(iso))] ?? null;
}

// ------------------------------------------------------------------ "Tu tiempo"
function Tile({ top, bottom, short, selected, marked, onClick }: { top: ReactNode; bottom: string; short?: string; selected: boolean; marked?: boolean; onClick: () => void }) {
  return (
    <ButtonBase onClick={onClick} aria-pressed={selected} sx={{
      flexDirection: 'column', gap: 0.5, py: 1.25, px: 0.5, minWidth: 0, borderRadius: R.control, border: '1px solid',
      borderColor: selected ? 'primary.main' : 'var(--hair)',
      bgcolor: selected ? 'primary.main' : 'transparent',
      color: selected ? 'primary.contrastText' : 'text.primary', position: 'relative' }}>
      <Typography variant="caption" sx={{ fontWeight: 400, lineHeight: 1.1, color: selected ? 'inherit' : 'text.secondary', textTransform: 'capitalize' }}>{top}</Typography>
      <Typography sx={{ fontSize: short ? { xs: fsMax(13, 3.7), sm: 13 } : 13, fontWeight: 400, lineHeight: 1.2, whiteSpace: 'nowrap' }} aria-label={short ? bottom : undefined}>
        {short ? <><Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>{short}</Box>
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{bottom}</Box></> : bottom}
      </Typography>
      {marked && <Box sx={{ position: 'absolute', top: 5, right: 6, width: 6, height: 6, borderRadius: '50%', bgcolor: selected ? 'primary.contrastText' : 'primary.main' }} />}
    </ButtonBase>
  );
}

export function TimeEditor({ value, onSaved, onReplan, busy, warnings }: {
  value: Availability | null | undefined; onSaved: (a: Availability | null, coach?: CoachView) => void;
  onReplan: () => void; busy: boolean; warnings: number;
}) {
  const empty: Availability = { weekly: Object.fromEntries([...Array(7)].map((_, i) => [String(i), null])), days: {} };
  const [draft, setDraft] = useState<Availability>(value ?? empty);
  const [mode, setMode] = useState<'week' | 'days'>('week');
  const todayIso = isoLocal(new Date());
  const [sel, setSel] = useState<string[]>([String(weekday(todayIso))]);
  const [custom, setCustom] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setDraft(value ?? empty); }, [JSON.stringify(value)]);  // eslint-disable-line react-hooks/exhaustive-deps
  const next14 = useMemo(() => [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return isoLocal(d); }), [todayIso]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(value ?? empty);

  const pickMode = (m: 'week' | 'days') => { setMode(m); setSel(m === 'week' ? [String(weekday(todayIso))] : [todayIso]); setSaved(false); };
  const toggle = (k: string) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const apply = (v: number | null | 'default') => {
    setSaved(false); setErr(null);
    setDraft((d) => {
      const n: Availability = { weekly: { ...d.weekly }, days: { ...d.days } };
      for (const k of sel) {
        if (mode === 'week') n.weekly[k] = v === 'default' ? null : v;
        else if (v === 'default') delete n.days[k];
        else if (v === null) n.days[k] = 480;  // "libre" un día concreto: sin tope práctico
        else n.days[k] = v;
      }
      return n;
    });
  };
  const applyCustom = () => {
    const m = Math.round(Number(custom.replace(',', '.')));
    if (!custom.trim() || !Number.isFinite(m) || m < 0 || m > 480) { setErr('Pon entre 0 y 480 minutos.'); return; }
    apply(m); setCustom('');
  };
  const save = async () => {
    setSaving(true); setErr(null);
    try {
      const days: Record<string, number | null> = { ...draft.days };
      const r = await call<{ availability: Availability | null; coach?: CoachView }>('./api/settings/availability',
        { weekly: draft.weekly, days, replaceDays: true });
      onSaved(r.availability, r.coach); setSaved(true); refreshData();
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  };
  const selValue = (() => {
    if (!sel.length) return undefined;
    const vals = sel.map((k) => (mode === 'week' ? draft.weekly[k] ?? null : (k in draft.days ? draft.days[k] : 'default')));
    return vals.every((v) => v === vals[0]) ? vals[0] : undefined;
  })();
  const quick = mode === 'days' ? [{ v: 'default' as const, label: 'Como siempre' }, ...QUICK.filter((q) => q.v !== null)] : QUICK;

  return (
    <Card data-new="availability" sx={{ ...CARD_SX }}>
      <Label component="h2" sx={{ mb: 2.5 }}>Tiempo para entrenar</Label>
      <Seg fullWidth size="small" value={mode} onChange={(_, v) => v && pickMode(v)} sx={{ mb: 2.5, maxWidth: 420, '& .MuiToggleButton-root': { px: 1, fontSize: fsMax(14, 4.6) } }}>
        <ToggleButton value="week">Cada semana</ToggleButton>
        <ToggleButton value="days">Próximos días</ToggleButton>
      </Seg>
      {mode === 'week' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 1 }}>
          {LETTERS.map((l, i) => (
            <Tooltip key={l} title={DAY_NAMES[i]}><Box sx={{ display: 'grid', minWidth: 0 }}>
              <Tile top={l} bottom={minLabel(draft.weekly[String(i)])} short={minShort(draft.weekly[String(i)])} selected={sel.includes(String(i))} onClick={() => toggle(String(i))} />
            </Box></Tooltip>
          ))}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5, mx: -0.5, px: 0.5, scrollbarWidth: 'thin' }}>
          {next14.map((d) => (
            <Box key={d} sx={{ display: 'grid', flex: '0 0 auto', minWidth: 64 }}>
              <Tile top={d === todayIso ? 'hoy' : dateFmt(toDate(d), { weekday: 'short', day: 'numeric' }).replace('.', '')}
                bottom={minLabel(availFor(draft, d) ?? null)} marked={d in draft.days} selected={sel.includes(d)} onClick={() => toggle(d)} />
            </Box>
          ))}
        </Box>
      )}
      <Typography variant="body2" color="textSecondary" sx={{ mt: 2, mb: 1.5 }}>
        {sel.length ? (mode === 'week' ? 'Elige el tiempo para los días marcados.' : 'Cambia solo esas fechas; el punto marca los días que no son como siempre.')
          : 'Marca uno o varios días.'}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        {quick.map((q) => (
          <Chip key={q.label} label={q.label} disabled={!sel.length} onClick={() => apply(q.v)}
            color={selValue !== undefined && selValue === q.v ? 'primary' : 'default'}
            variant={selValue !== undefined && selValue === q.v ? 'filled' : 'outlined'} />
        ))}
        <TextField size="small" placeholder="Otro" value={custom} disabled={!sel.length} onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') applyCustom(); }} onBlur={() => custom && applyCustom()}
          slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': 'Otros minutos' }, input: { endAdornment: <InputAdornment position="end">min</InputAdornment> } }}
          sx={{ width: 'calc(4rem + 52px)', '& .MuiInputBase-root': { borderRadius: R.control, height: fs(36), fontSize: 16 } }} />
      </Stack>
      {err && <Alert severity="error" sx={{ mt: 1.5 }}>{err}</Alert>}
      <Stack direction="row" sx={{ mt: 2, gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <Button variant="contained" disableElevation disabled={!dirty || saving} onClick={save}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}>{saving ? 'Guardando…' : 'Guardar'}</Button>
        {dirty && <Button onClick={() => { setDraft(value ?? empty); setErr(null); }}>Deshacer</Button>}
      </Stack>
      {(saved || warnings > 0) && !dirty && (
        <Alert severity={warnings > 0 ? 'warning' : 'success'} sx={{ mt: 2, '& .MuiAlert-message': { width: '100%' } }}>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {warnings > 0 ? `${warnings === 1 ? 'Una sesión no cabe' : `${warnings} sesiones no caben`} en tu tiempo.` : 'Guardado.'}
            {' '}El plan se ajusta a tu tiempo el lunes; si quieres, el coach lo rehace ahora.
          </Typography>
          <Button size="small" variant="outlined" color="inherit" startIcon={<TuneRounded />} disabled={busy} onClick={onReplan}>
            Reajustar el plan con mi tiempo
          </Button>
        </Alert>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ "El tiempo que hará"
/** Lo único del día que cambia un entreno: tormenta, nieve, viento, calor o lluvia probable. Si no hay nada, nada. */
function dayNote(d: WeatherDay): string {
  const has = (f: string) => d.flags.includes(f);
  return has('storm') ? 'Tormenta' : has('snow') ? 'Nieve' : has('wind') ? 'Viento' : has('heat') ? 'Calor' : (d.rainProb ?? 0) >= 30 ? `${d.rainProb} %` : '';
}

/** Un día en una línea: cuándo, cielo, aviso y de la mínima a la máxima (la barra, sobre el rango de toda la semana). */
function DayRow({ d, lo, hi, mode }: { d: WeatherDay; lo: number; hi: number; mode: Mode }) {
  const today = d.date === isoLocal(new Date());
  const note = dayNote(d);
  const at = (t: number) => `${hi > lo ? ((t - lo) / (hi - lo)) * 100 : 0}%`;
  const temp = { fontSize: fsMax(15, 4.6), fontVariantNumeric: 'tabular-nums', lineHeight: 1.3 } as const;
  return (
    <Box component="li" sx={{ display: 'grid', alignItems: 'center', columnGap: 1.5, minHeight: 48,
      gridTemplateColumns: `${fsMax(36, 11)} ${fsMax(24, 7)} ${fsMax(62, 18)} ${fsMax(26, 8)} minmax(0, 1fr) ${fsMax(26, 8)}`,
      '@media (max-width: 359px)': { columnGap: 1, gridTemplateColumns: `${fsMax(34, 11)} ${fsMax(22, 7)} ${fsMax(54, 17)} ${fsMax(24, 8)} minmax(0, 1fr) ${fsMax(24, 8)}` } }}>
      <Typography component="span" sx={{ fontSize: fsMax(15, 4.6), lineHeight: 1.3, color: today ? 'text.primary' : 'text.secondary', textTransform: 'capitalize' }}>
        {today ? 'Hoy' : dateFmt(toDate(d.date), { weekday: 'short' }).replace('.', '')}
      </Typography>
      <Box role="img" aria-label={d.text} sx={{ display: 'flex', '& svg': { fontSize: `${fsMax(22, 6)} !important` } }}><WeatherIcon code={d.code} size={22} /></Box>
      <Typography component="span" sx={{ fontSize: fsMax(13, 4), lineHeight: 1.3, color: note.endsWith('%') ? WX_COLOR.rain[mode] : 'text.secondary', whiteSpace: 'nowrap' }}>{note}</Typography>
      <Typography component="span" sx={{ ...temp, color: 'text.secondary', textAlign: 'right' }}>{d.tmin ?? '–'}°</Typography>
      <Box aria-hidden sx={{ position: 'relative', height: 4, borderRadius: '2px', bgcolor: 'var(--hair)' }}>
        {d.tmin != null && d.tmax != null && <Box sx={{ position: 'absolute', inset: 0, left: at(d.tmin), right: `calc(100% - ${at(d.tmax)})`, minWidth: 4, borderRadius: '2px', bgcolor: 'text.primary', opacity: today ? 1 : 0.45 }} />}
      </Box>
      <Typography component="span" sx={{ ...temp, textAlign: 'right' }}>{d.tmax ?? '–'}°</Typography>
    </Box>
  );
}

interface GeoResult { name: string; label: string; lat: number; lon: number }

export function WeatherCard({ value, lastRun, onSaved }: {
  value: WeatherBlock | null | undefined; lastRun?: { lat: number; lon: number; date: string } | null;
  onSaved: (w: WeatherBlock | null, coach?: CoachView) => void;
}) {
  const mode = useResolvedMode() as Mode;
  const loc = value?.location ?? null;
  const [editing, setEditing] = useState(!loc);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setEditing(!loc); }, [loc?.name]);  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return; }
    const t = window.setTimeout(async () => {
      setSearching(true);
      try { setResults((await call<{ results: GeoResult[] }>(`./api/geo?q=${encodeURIComponent(q.trim())}`)).results); }
      catch (e) { setErr((e as Error).message); } finally { setSearching(false); }
    }, 350);
    return () => window.clearTimeout(t);
  }, [q]);
  const save = async (body: Partial<Place> & { clear?: boolean }) => {
    setBusy(true); setErr(null);
    try {
      const r = await call<{ weather: WeatherBlock | null; coach?: CoachView }>('./api/settings/location', body);
      onSaved(r.weather, r.coach); setQ(''); setResults(null); refreshData();
      if (!body.clear && !r.weather?.days?.length) setErr('Guardado, pero ahora no llega la previsión. Se volverá a intentar en la próxima actualización.');
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const days = (value?.days ?? []).slice(0, 7);
  const first = days[0];
  const now = new Date();
  const fromHour = now.getHours() + (now.getMinutes() >= 30 ? 1 : 0);
  const lo = Math.min(...days.map((d) => d.tmin ?? Infinity)), hi = Math.max(...days.map((d) => d.tmax ?? -Infinity));
  const todayWins = first && first.date === isoLocal(now) ? first.windows.filter((w) => Number(w.from.slice(0, 2)) >= fromHour) : [];
  const best = todayWins[0];

  return (
    <Card data-new="weather" sx={{ ...CARD_SX }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 2, mb: loc ? 1.5 : 2 }}>
        <Label component="h2">El tiempo que hará</Label>
        {loc && !editing && (
          <Button size="small" color="inherit" startIcon={<LocationOnRounded />} aria-label={`Cambiar de ciudad. Ahora, ${loc.name}`} onClick={() => setEditing(true)}
            sx={{ color: 'text.secondary', fontWeight: 400, minHeight: 44, my: -1.5, px: 0.5, mx: -0.5, minWidth: 0, maxWidth: '100%', '& .MuiButton-startIcon': { ml: '-2px', mr: 0.5, '@media (max-width: 359px)': { display: 'none' } } }}>{loc.name}</Button>
        )}
      </Box>
      {!loc && <Typography color="textSecondary" sx={{ mb: 2 }}>Elige tu ciudad y el coach tendrá en cuenta el calor, la lluvia y el viento.</Typography>}

      {editing && (
        <Box sx={{ mb: 2 }}>
          <TextField fullWidth size="small" placeholder="Busca tu ciudad (p. ej. Valencia)" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment>,
              endAdornment: searching ? <InputAdornment position="end"><CircularProgress size={16} /></InputAdornment> : undefined } }}
            sx={{ '& .MuiInputBase-root': { borderRadius: R.control } }} />
          {results && (
            <Stack sx={{ mt: 1 }}>
              {results.length === 0 && <Typography variant="body2" color="textSecondary" sx={{ px: 1 }}>No encuentro esa ciudad.</Typography>}
              {results.map((r) => (
                <ButtonBase key={`${r.lat},${r.lon}`} disabled={busy} onClick={() => save({ name: r.name, lat: r.lat, lon: r.lon })}
                  sx={{ justifyContent: 'flex-start', textAlign: 'left', gap: 1, px: 1, py: 1, borderRadius: R.box, '&:hover': { bgcolor: 'action.hover' } }}>
                  <LocationOnRounded fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
                  <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{r.label}</Typography>
                </ButtonBase>
              ))}
            </Stack>
          )}
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
            {lastRun && (
              <Button size="small" variant="outlined" startIcon={<LocationOnRounded />} disabled={busy}
                onClick={() => save({ name: 'Zona de tu última carrera', lat: lastRun.lat, lon: lastRun.lon })}>Usar la zona de mi última carrera</Button>
            )}
            {loc && <Button size="small" onClick={() => { setEditing(false); setQ(''); setResults(null); }}>Cancelar</Button>}
            {loc && <Button size="small" color="inherit" disabled={busy} onClick={() => save({ clear: true })} sx={{ color: 'text.secondary' }}>Quitar ciudad</Button>}
          </Stack>
        </Box>
      )}
      {err && <Alert severity="info" sx={{ mb: 2 }}>{err}</Alert>}

      {days.length > 0 && (
        <>
          {best && (
            <Box sx={{ mb: 3 }}>
              <Typography variant="h6" component="p">{`Hoy, mejor de ${best.from} a ${best.to}.`}</Typography>
              <Typography color="textSecondary" sx={{ mt: 0.5 }}>
                {[best.temp != null ? `${best.temp} °C` : null, todayWins[1] ? `también de ${todayWins[1].from} a ${todayWins[1].to}` : null].filter(Boolean).join(', ')}
              </Typography>
            </Box>
          )}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {days.map((d) => <DayRow key={d.date} d={d} lo={lo} hi={hi} mode={mode} />)}
          </Box>
          <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 2 }}>
            Previsión de Open-Meteo{value?.fetchedAt ? `, ${value.fetchedAt.slice(11, 16)}` : ''}
          </Typography>
        </>
      )}
    </Card>
  );
}
