// Las ventanas de Comida: añadir, editar, repetir y ajustes.
import { useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { alpha, useTheme } from '@mui/material/styles';
import AddAPhotoRounded from '@mui/icons-material/AddAPhotoRounded';
import PhotoLibraryRounded from '@mui/icons-material/PhotoLibraryRounded';
import RestaurantRounded from '@mui/icons-material/RestaurantRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import StarBorderRounded from '@mui/icons-material/StarBorderRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { isoLocal, toDate } from '../data';
import { dateShort, dec1, int } from '../format';
import { R, room } from '../theme';
import { type FoodEntry, type FoodItem, type FoodView, type Meal } from './foodToday';
import { CLAMP2, MEALS, MEAL_LABEL, defaultMeal } from './Food';

// En móvil ocupa toda la pantalla: deja sitio a la hora/batería arriba y a la barra de inicio abajo.
export const DIALOG_PAPER = { borderRadius: { xs: 0, sm: R.dialog }, pt: { xs: 'env(safe-area-inset-top)', sm: 0 }, pb: { xs: 'env(safe-area-inset-bottom)', sm: 0 } } as const;

export const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
// ------------------------------------------------------------------ foto: se reduce en el navegador
/** Lado largo 1024 px y JPEG 0,8 (baja la calidad si aún pesa mucho). Devuelve un data URL. */
export async function compressPhoto(file: File): Promise<string> {
  const max = 1024;
  let src: CanvasImageSource, w: number, h: number;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    src = bmp; w = bmp.width; h = bmp.height;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      src = img; w = img.naturalWidth; h = img.naturalHeight;
    } catch { throw new Error('No he podido leer esta foto. Prueba con otra (JPEG o PNG).'); } finally { URL.revokeObjectURL(url); }
  }
  const s = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
  canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height);
  let q = 0.8, out = canvas.toDataURL('image/jpeg', q);
  while (out.length > 1_400_000 && q > 0.35) { q -= 0.15; out = canvas.toDataURL('image/jpeg', q); }
  return out;
}

/** Botones "Hacer foto" y "Galería" con la vista previa (solo en esta pantalla: no se guarda). */
export function PhotoPicker({ photo, onPhoto, onError }: { photo: string | null; onPhoto: (p: string | null) => void; onError: (m: string) => void }) {
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    try { onPhoto(await compressPhoto(f)); } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  };
  const input = (ref: typeof cam, capture: boolean) => (
    <input ref={ref} type="file" accept="image/*" hidden {...(capture ? { capture: 'environment' } : {})}
      onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
  );
  if (photo) {
    return (
      <Box sx={{ position: 'relative', borderRadius: R.card, overflow: 'hidden', bgcolor: 'action.hover' }}>
        <Box component="img" src={photo} alt="Tu comida" sx={{ display: 'block', width: '100%', maxHeight: 280, objectFit: 'cover' }} />
        <IconButton aria-label="Quitar la foto" onClick={() => onPhoto(null)}
          sx={{ position: 'absolute', top: 8, right: 8, bgcolor: 'rgba(0,0,0,.55)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,.7)' } }}>
          <CloseRounded />
        </IconButton>
      </Box>
    );
  }
  return (
    <Stack direction="row" spacing={1}>
      {input(cam, true)}{input(gal, false)}
      <Button fullWidth variant="contained" disableElevation startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <AddAPhotoRounded />}
        disabled={busy} onClick={() => cam.current?.click()} sx={{ py: 1.5 }}>Hacer foto</Button>
      <Button fullWidth variant="outlined" startIcon={<PhotoLibraryRounded />} disabled={busy} onClick={() => gal.current?.click()}
        sx={{ py: 1.5 }}>Galería</Button>
    </Stack>
  );
}

// ------------------------------------------------------------------ piezas
export function MealChips({ value, onChange }: { value: Meal; onChange: (m: Meal) => void }) {
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
      {MEALS.map((m) => (
        <Chip key={m.v} label={m.label} onClick={() => onChange(m.v)} color={m.v === value ? 'primary' : 'default'}
          variant={m.v === value ? 'filled' : 'outlined'} sx={{ fontWeight: m.v === value ? 600 : 400 }} />
      ))}
    </Stack>
  );
}

// ------------------------------------------------------------------ editar alimentos
export type Row = FoodItem & { _orig?: FoodItem };
export const NUM_KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'satFat', 'sodium'] as const;

export function scaleRow(r: Row, grams: number | undefined): Row {
  const o = r._orig;
  if (!o || !o.grams || grams == null) return { ...r, grams };
  const k = grams / o.grams;
  const out: Row = { ...r, grams };
  for (const key of NUM_KEYS) if (o[key] != null) out[key] = Math.round(o[key]! * k * (key === 'kcal' || key === 'sodium' ? 1 : 10)) / (key === 'kcal' || key === 'sodium' ? 1 : 10);
  return out;
}

export function NumField({ label, value, onChange, unit, width = 84 }: { label: string; value?: number | null; onChange: (v: number | undefined) => void; unit?: string; width?: number }) {
  const [txt, setTxt] = useState(value == null ? '' : String(value).replace('.', ','));
  useEffect(() => { setTxt(value == null ? '' : String(value).replace('.', ',')); }, [value]);
  return (
    <TextField size="small" label={label} value={txt} sx={{ width }}
      onChange={(e) => setTxt(e.target.value)}
      onBlur={() => { const n = parseFloat(txt.replace(',', '.')); onChange(Number.isFinite(n) && n >= 0 ? n : undefined); }}
      slotProps={{ htmlInput: { inputMode: 'decimal' }, input: unit ? { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> } : undefined }} />
  );
}

export function ItemsEditor({ rows, setRows, hide }: { rows: Row[]; setRows: (r: Row[]) => void; hide: boolean }) {
  const set = (i: number, r: Row) => setRows(rows.map((x, j) => (j === i ? r : x)));
  return (
    <Stack spacing={1.5}>
      {rows.map((r, i) => (
        <Box key={r.id ?? `n${i}`} sx={{ p: 1.5, borderRadius: R.box, bgcolor: 'action.hover' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <TextField size="small" fullWidth label="Alimento" value={r.name} onChange={(e) => set(i, { ...r, name: e.target.value })} />
            <IconButton aria-label={`Quitar ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}><DeleteOutlineRounded /></IconButton>
          </Stack>
          {r.portion && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{r.portion}</Typography>}
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1 }}>
            <NumField label="Gramos" value={r.grams} unit="g" width={110} onChange={(g) => set(i, scaleRow(r, g))} />
            {!hide && <NumField label="kcal" value={r.kcal} width={90} onChange={(v) => set(i, { ...r, kcal: v })} />}
            <NumField label="Proteína" value={r.protein} unit="g" onChange={(v) => set(i, { ...r, protein: v })} width={100} />
            <NumField label="Hidratos" value={r.carbs} unit="g" onChange={(v) => set(i, { ...r, carbs: v })} width={100} />
            <NumField label="Grasa" value={r.fat} unit="g" onChange={(v) => set(i, { ...r, fat: v })} width={100} />
            <NumField label="Fibra" value={r.fiber} unit="g" onChange={(v) => set(i, { ...r, fiber: v })} width={92} />
          </Stack>
        </Box>
      ))}
      <Button startIcon={<AddRounded />} onClick={() => setRows([...rows, { name: '', grams: undefined }])} sx={{ alignSelf: 'flex-start' }}>
        Añadir alimento
      </Button>
    </Stack>
  );
}

export const toRows = (items: FoodItem[]): Row[] => items.map((i) => ({ ...i, _orig: { ...i } }));
export const fromRows = (rows: Row[]) => rows.filter((r) => r.name.trim()).map(({ _orig, ...r }) => r);  // eslint-disable-line @typescript-eslint/no-unused-vars

export function useFullScreen() {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.down('sm'));
}

// ------------------------------------------------------------------ añadir
export function AddDialog({ open, onClose, v, act, onSaved }: {
  open: boolean; onClose: () => void; v: FoodView; act: (p: string, b: unknown) => Promise<FoodView>; onSaved: (e: FoodEntry) => void;
}) {
  const full = useFullScreen();
  const [photo, setPhoto] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [meal, setMeal] = useState<Meal>(defaultMeal());
  const [day, setDay] = useState(isoLocal(new Date()));
  const [time, setTime] = useState(hhmm());
  const [manual, setManual] = useState(false);
  const [rows, setRows] = useState<Row[]>([{ name: '' }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const now = new Date();
    setPhoto(null); setText(''); setNote(''); setMeal(defaultMeal(now)); setDay(isoLocal(now)); setTime(hhmm(now));
    setManual(v.budget.over); setRows([{ name: '' }]); setErr(v.budget.over ? 'Has llegado al tope de IA de este mes: apunta los alimentos a mano.' : null);
  }, [open, v.budget.over]);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body = manual ? { analyze: false, items: fromRows(rows), title: text, note, meal, date: day, time }
        : { photo: photo ?? undefined, text, note, meal, date: day, time };
      const out = await act('add', body);
      if (out.entry) onSaved(out.entry);
    } catch (e) {
      const m = (e as Error).message;
      setErr(m);
      if (/tope de IA/.test(m)) setManual(true);
    } finally { setBusy(false); }
  };
  const canSave = manual ? fromRows(rows).length > 0 : !!photo || !!text.trim();
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullScreen={full} fullWidth maxWidth="sm" slotProps={{ paper: { sx: DIALOG_PAPER } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1 }}>
        <Box sx={{ flex: 1 }}>Añadir comida</Box>
        <IconButton aria-label="Cerrar" onClick={onClose} disabled={busy}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          {!manual && (
            <>
              <PhotoPicker photo={photo} onPhoto={setPhoto} onError={setErr} />
              <TextField label={photo ? 'Qué es (opcional)' : '¿Qué has comido?'} placeholder="Café con leche y tostada con tomate"
                value={text} onChange={(e) => setText(e.target.value)} multiline minRows={photo ? 1 : 2} fullWidth />
            </>
          )}
          {manual && (
            <>
              <TextField label="Nombre (opcional)" placeholder="Desayuno de casa" value={text} onChange={(e) => setText(e.target.value)} fullWidth />
              <ItemsEditor rows={rows} setRows={setRows} hide={v.prefs.hideCalories} />
            </>
          )}
          <TextField label="Nota (opcional)" placeholder="Sin aceite, media ración, con 2 cucharadas de aceite…" value={note}
            onChange={(e) => setNote(e.target.value)} fullWidth />
          <MealChips value={meal} onChange={setMeal} />
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 2 }}>
            <TextField type="date" label="Día" value={day} onChange={(e) => setDay(e.target.value)} size="small"
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: isoLocal(new Date()) } }} sx={{ flex: room(150, 5) }} />
            <TextField type="time" label="Hora" value={time} onChange={(e) => setTime(e.target.value)} size="small"
              slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 'calc(120px + (1rem - 16px) * 5)' }} />
          </Stack>
          {err && <Alert severity={v.budget.over ? 'info' : 'warning'}>{err}</Alert>}
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <LockOutlined sx={{ fontSize: 18, color: 'text.secondary' }} />
            <Typography variant="caption" color="text.secondary">
              {manual ? 'Sin IA: se guarda lo que pongas.' : 'La foto no se guarda: la IA la analiza y solo quedan los datos. Es una estimación (±20-30 %).'}
            </Typography>
          </Stack>
          <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => { setManual(!manual); setErr(null); }} disabled={busy || (manual && v.budget.over)}>
              {manual ? 'Estimar con IA' : 'Apuntar a mano'}
            </Button>
            <Button variant="contained" disableElevation onClick={save} disabled={busy || !canSave} sx={{ px: 3 }}
              startIcon={busy ? <CircularProgress size={18} color="inherit" /> : manual ? undefined : <AutoAwesomeRounded />}>
              {busy ? (manual ? 'Guardando…' : 'Analizando…') : err && !manual ? 'Reintentar' : manual ? 'Guardar' : 'Analizar'}
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ editar una comida
export function EditDialog({ entry, onClose, v, act }: { entry: FoodEntry | null; onClose: () => void; v: FoodView; act: (p: string, b: unknown) => Promise<FoodView> }) {
  const full = useFullScreen();
  const [rows, setRows] = useState<Row[]>([]);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [meal, setMeal] = useState<Meal>('comida');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [fav, setFav] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => {
    if (!entry) return;
    setRows(toRows(entry.items)); setTitle(entry.title); setNote(entry.note); setMeal(entry.meal); setDay(entry.date);
    setTime(entry.time); setFav(!!entry.fav); setPhoto(null); setErr(null); setConfirmDel(false);
  }, [entry]);
  if (!entry) return null;
  const hide = v.prefs.hideCalories;
  const run = async (what: string, fn: () => Promise<unknown>, close = true) => {
    setBusy(what); setErr(null);
    try { await fn(); if (close) onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  const save = () => run('save', () => act('update', { id: entry.id, items: fromRows(rows), title, note, meal, date: day, time, fav }));
  const reanalyze = () => run('ai', async () => {
    const out = await act('reanalyze', { id: entry.id, note, photo: photo ?? undefined });
    if (out.entry) { setRows(toRows(out.entry.items)); setTitle(out.entry.title); setPhoto(null); }
  }, false);
  const scaleAll = (k: number) => setRows(rows.map((r) => scaleRow({ ...r, _orig: { ...r } }, r.grams != null ? Math.round(r.grams * k) : undefined)));
  const t = rows.reduce((a, r) => ({ kcal: a.kcal + (r.kcal ?? 0), protein: a.protein + (r.protein ?? 0), carbs: a.carbs + (r.carbs ?? 0), fat: a.fat + (r.fat ?? 0) }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  return (
    <Dialog open={!!entry} onClose={busy ? undefined : onClose} fullScreen={full} fullWidth maxWidth="sm" slotProps={{ paper: { sx: DIALOG_PAPER } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pr: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>{MEAL_LABEL[meal]} · {dateShort(toDate(day || entry.date))}</Box>
        <IconButton aria-label={fav ? 'Quitar de favoritas' : 'Marcar como favorita'} onClick={() => setFav(!fav)} sx={{ color: fav ? '#F6AE2D' : 'text.secondary' }}>
          {fav ? <StarRounded /> : <StarBorderRounded />}
        </IconButton>
        <IconButton aria-label="Cerrar" onClick={onClose} disabled={!!busy}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField label="Nombre" value={title} onChange={(e) => setTitle(e.target.value)} fullWidth size="small" />
          <Typography variant="h6" sx={{ fontSize: 18 }}>
            {!hide && `${int(t.kcal)} kcal · `}P {dec1(Math.round(t.protein * 10) / 10)} g · H {dec1(Math.round(t.carbs * 10) / 10)} g · G {dec1(Math.round(t.fat * 10) / 10)} g
          </Typography>
          {(entry.assumptions?.length || entry.unclear) && (
            <Box sx={{ p: 1.5, borderRadius: R.box, bgcolor: (th) => alpha(th.palette.primary.main, 0.07) }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                Estimado con IA{entry.confidence ? ` · confianza ${entry.confidence}` : ''}{entry.edited ? ' · editado por ti' : ''}
              </Typography>
              {entry.assumptions?.map((a) => <Typography key={a} variant="body2" color="text.secondary">· {a}</Typography>)}
              {entry.unclear && <Typography variant="body2" color="text.secondary">· {entry.unclear}</Typography>}
            </Box>
          )}
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>Toda la ración:</Typography>
            {[0.5, 0.75, 1.5, 2].map((k) => <Chip key={k} label={k === 0.5 ? '½' : k === 0.75 ? '¾' : `×${String(k).replace('.', ',')}`} onClick={() => scaleAll(k)} variant="outlined" />)}
          </Stack>
          <ItemsEditor rows={rows} setRows={setRows} hide={hide} />
          <Divider />
          <MealChips value={meal} onChange={setMeal} />
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 2 }}>
            <TextField type="date" label="Día" value={day} onChange={(e) => setDay(e.target.value)} size="small"
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: isoLocal(new Date()) } }} sx={{ flex: room(150, 5) }} />
            <TextField type="time" label="Hora" value={time} onChange={(e) => setTime(e.target.value)} size="small"
              slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 'calc(120px + (1rem - 16px) * 5)' }} />
          </Stack>
          <TextField label="Nota" placeholder="Sin aceite, media ración…" value={note} onChange={(e) => setNote(e.target.value)} fullWidth size="small" />
          {!v.budget.over && (
            <Box sx={{ p: 1.5, borderRadius: R.box, border: 1, borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Volver a estimar con la IA: usa estos alimentos y tu nota. La foto no se guardó; si quieres que mire otra, añádela.
              </Typography>
              <Stack spacing={1}>
                <PhotoPicker photo={photo} onPhoto={setPhoto} onError={setErr} />
                <Button onClick={reanalyze} disabled={!!busy} variant="outlined"
                  startIcon={busy === 'ai' ? <CircularProgress size={18} /> : <ReplayRounded />}>
                  {busy === 'ai' ? 'Estimando…' : 'Volver a estimar'}
                </Button>
              </Stack>
            </Box>
          )}
          {err && <Alert severity="warning">{err}</Alert>}
          <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between' }}>
            {confirmDel ? (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography variant="body2">¿Borrar esta comida?</Typography>
                <Button color="error" onClick={() => run('del', () => act('delete', { id: entry.id }))} disabled={!!busy}>Borrar</Button>
                <Button onClick={() => setConfirmDel(false)}>Cancelar</Button>
              </Stack>
            ) : (
              <Button color="error" startIcon={<DeleteOutlineRounded />} onClick={() => setConfirmDel(true)} disabled={!!busy}>Borrar</Button>
            )}
            <Button variant="contained" disableElevation onClick={save} disabled={!!busy} sx={{ px: 3 }}
              startIcon={busy === 'save' ? <CircularProgress size={18} color="inherit" /> : undefined}>Guardar</Button>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ repetir una comida
export function RepeatDialog({ open, onClose, v, act }: { open: boolean; onClose: () => void; v: FoodView; act: (p: string, b: unknown) => Promise<FoodView> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const go = async (id: string) => {
    setBusy(id); setErr(null);
    try { await act('repeat', { id, meal: defaultMeal(), time: hhmm(), date: isoLocal(new Date()) }); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)' } } }}>
      <DialogTitle>Repetir una comida</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Se apunta ahora, igual que la otra vez y sin gastar IA. Luego puedes cambiarla.</Typography>
        {!v.favorites.length && <Typography color="text.secondary">Aún no hay comidas apuntadas.</Typography>}
        <Stack spacing={1}>
          {v.favorites.map((f) => (
            <Box key={f.id} component="button" onClick={() => go(f.id)} disabled={!!busy}
              sx={{ textAlign: 'left', font: 'inherit', color: 'inherit', border: 1, borderColor: 'divider', borderRadius: R.box, p: 1.5, bgcolor: 'transparent', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                {f.fav ? <StarRounded sx={{ color: '#F6AE2D', fontSize: 20 }} /> : <RestaurantRounded sx={{ color: 'text.secondary', fontSize: 20 }} />}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 500, ...CLAMP2 }}>{f.title}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {MEAL_LABEL[f.meal]}{!v.prefs.hideCalories && f.totals.kcal != null ? ` · ${int(f.totals.kcal)} kcal` : ''} · P {dec1(f.totals.protein)} g
                  </Typography>
                </Box>
                {busy === f.id && <CircularProgress size={18} />}
              </Stack>
            </Box>
          ))}
        </Stack>
        {err && <Alert severity="warning" sx={{ mt: 2 }}>{err}</Alert>}
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ ajustes
export function SettingsDialog({ open, onClose, v, act }: { open: boolean; onClose: () => void; v: FoodView; act: (p: string, b: unknown) => Promise<FoodView> }) {
  const [err, setErr] = useState<string | null>(null);
  const set = async (body: unknown) => { setErr(null); try { await act('prefs', body); } catch (e) { setErr((e as Error).message); } };
  const g = v.prefs.goal;
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)' } } }}>
      <DialogTitle>Ajustes de Comida</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5}>
          <FormControlLabel control={<Switch checked={v.prefs.hideCalories} onChange={(e) => set({ hideCalories: e.target.checked })} />}
            label={<Box><Typography>Ocultar calorías</Typography><Typography variant="caption" color="text.secondary">Ves solo alimentos, raciones y macros.</Typography></Box>} />
          <Box>
            <Typography sx={{ mb: 1 }}>Tu objetivo (opcional)</Typography>
            <ToggleButtonGroup exclusive size="small" value={g?.mode ?? 'none'}
              onChange={(_, m) => m && set({ goal: m === 'none' ? null : { mode: m, pace: g?.pace ?? 'suave' } })}>
              <ToggleButton value="none">Ninguno</ToggleButton>
              <ToggleButton value="maintain">Mantener</ToggleButton>
              <ToggleButton value="lose">Bajar peso</ToggleButton>
              <ToggleButton value="gain">Subir peso</ToggleButton>
            </ToggleButtonGroup>
            {g && g.mode !== 'maintain' && (
              <ToggleButtonGroup exclusive size="small" value={g.pace} sx={{ mt: 2 }}
                onChange={(_, p) => p && set({ goal: { mode: g.mode, pace: p } })}>
                <ToggleButton value="suave">Poco a poco</ToggleButton>
                <ToggleButton value="moderado">Moderado</ToggleButton>
              </ToggleButtonGroup>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Es una referencia orientativa a partir de lo que gastas según tu reloj. Por tu salud y tu entreno, nunca baja más de un 20 % de tu gasto
              ni por debajo de lo que gastas en reposo. Los días de entreno fuerte, come para rendir.
            </Typography>
          </Box>
          <Divider />
          <Button color="inherit" onClick={async () => { await set({ enabled: false }); onClose(); }} sx={{ alignSelf: 'flex-start', ml: -1, my: -1 }}>
            Desactivar Comida
          </Button>
          <Typography variant="caption" color="text.secondary" sx={{ mt: -1 }}>Se oculta y el coach deja de verlo. Lo apuntado no se borra.</Typography>
          {err && <Alert severity="warning">{err}</Alert>}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
