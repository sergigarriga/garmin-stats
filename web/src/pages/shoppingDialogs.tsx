// Las ventanas de la compra: ajustes del menú y cambiar un producto.
import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import { int } from '../format';
import { R } from '../theme';
import { type MealKey, type Line, type ShoppingView, MEALS, DIETS, money, num, fmtLabel, amountLabel, unitPrice, qtyLabel } from './Shopping';

// ------------------------------------------------------------------ ajustes
export function SettingsDialog({ open, onClose, v, act }: { open: boolean; onClose: () => void; v: ShoppingView; act: (p: string, b: unknown) => Promise<ShoppingView> }) {
  const p = v.prefs;
  const [err, setErr] = useState<string | null>(null);
  const [allergies, setAllergies] = useState(p.allergies);
  const [budget, setBudget] = useState(p.budget ? String(p.budget) : '');
  useEffect(() => { if (open) { setAllergies(p.allergies); setBudget(p.budget ? String(p.budget) : ''); setErr(null); } }, [open, p.allergies, p.budget]);
  const set = async (body: unknown) => { setErr(null); try { await act('prefs', body); return true; } catch (e) { setErr((e as Error).message); return false; } };
  const toggleMeal = (m: MealKey) => {
    const next = p.meals.includes(m) ? p.meals.filter((x) => x !== m) : [...p.meals, m];
    if (next.length) set({ meals: next });
  };
  const save = async () => {
    const b = budget.trim() ? Number(budget.replace(',', '.')) : null;
    if (b != null && !Number.isFinite(b)) { setErr('Escribe el presupuesto en euros, p. ej. 60.'); return; }
    if (await set({ allergies, budget: b })) onClose();
  };
  return (
    <Dialog open={open} onClose={save} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)' } } }}>
      <DialogTitle>Tu menú semanal</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5}>
          <Box>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>Personas</Typography>
            <ToggleButtonGroup exclusive size="small" value={p.people} onChange={(_, n) => n && set({ people: n })}>
              {[1, 2, 3, 4].map((n) => <ToggleButton key={n} value={n}>{n}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
          <Box>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>Comidas que planificar</Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {MEALS.map((m) => {
                const on = p.meals.includes(m.v);
                return <Chip key={m.v} label={m.label} onClick={() => toggleMeal(m.v)} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} />;
              })}
            </Stack>
          </Box>
          <Box>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>Preferencias</Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {DIETS.map((d) => {
                const on = p.diet[d.k];
                return <Chip key={d.k} label={d.label} onClick={() => set({ diet: { ...p.diet, [d.k]: !on } })} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} />;
              })}
            </Stack>
          </Box>
          <TextField label="Qué no comes" value={allergies} onChange={(e) => setAllergies(e.target.value)} size="small"
            placeholder="Alergias, gustos…" slotProps={{ htmlInput: { maxLength: 160 }, inputLabel: { shrink: true } }} />
          <Box>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>Tiempo para cocinar</Typography>
            <ToggleButtonGroup exclusive size="small" value={p.cooking} onChange={(_, c) => c && set({ cooking: c })}>
              <ToggleButton value="rapido">Rápido (≤ 30 min)</ToggleButton>
              <ToggleButton value="normal">Normal</ToggleButton>
            </ToggleButtonGroup>
          </Box>
          <TextField label="Presupuesto" placeholder="Opcional" value={budget} onChange={(e) => setBudget(e.target.value)} size="small" inputMode="decimal"
            slotProps={{ inputLabel: { shrink: true }, input: { endAdornment: <InputAdornment position="end">€/semana</InputAdornment> } }} />
          <Typography variant="caption" color="textSecondary" sx={{ mt: -1.5 }}>
            Las calorías salen de tu objetivo de Comida (con sus límites) y de lo que gastas según el reloj; los días de tirada larga o calidad, más hidratos.
            Los cambios valen para el próximo menú.
          </Typography>
          {err && <Alert severity="warning">{err}</Alert>}
          <Divider />
          <Button color="inherit" onClick={async () => { if (await set({ enabled: false })) onClose(); }} sx={{ alignSelf: 'flex-start', ml: -1.5, my: -1 }}>
            Desactivar el menú semanal
          </Button>
          <Typography variant="caption" color="textSecondary" sx={{ mt: -1.5 }}>Se oculta; tu último menú y tu lista no se borran.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" size="large" fullWidth onClick={save}>Hecho</Button>
      </DialogActions>
    </Dialog>
  );
}

export function LineDialog({ l, onClose, act }: { l: Line | null; onClose: () => void; act: (p: string, b: unknown) => Promise<ShoppingView> }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const theme = useTheme();
  const full = useMediaQuery(theme.breakpoints.down('sm'));
  useEffect(() => setErr(null), [l?.key]);
  if (!l) return null;
  const run = async (body: Record<string, unknown>, close = true) => {
    setBusy(true); setErr(null);
    try { await act('item', { key: l.key, ...body }); if (close) onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const p = l.product;
  return (
    <Dialog open onClose={onClose} fullScreen={full} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { borderRadius: { xs: 0, sm: R.dialog }, pt: { xs: 'env(safe-area-inset-top)', sm: 0 }, pb: { xs: 'env(safe-area-inset-bottom)', sm: 0 } } } }}>
      <DialogTitle sx={{ pr: 6 }}>{l.name.charAt(0).toUpperCase() + l.name.slice(1)} · {amountLabel(l)}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {p ? (
            <Card sx={{ p: 2.5 }}>
              <Typography variant="caption" color="textSecondary" sx={{ fontWeight: 400 }}>{l.swapped ? 'Elegido por ti' : 'Recomendado'}</Typography>
              <Typography sx={{ fontWeight: 400 }}>{p.name}</Typography>
              <Typography variant="body2" color="textSecondary">
                {qtyLabel(l)} {l.byWeight ? '' : fmtLabel(p.fmt)} · {money(l.cost)}{unitPrice(p) ? ` · ${unitPrice(p)}` : ''}
              </Typography>
              {!!l.leftover && l.leftoverUnit && (
                <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>
                  Sobra ≈ {l.leftoverUnit === 'ud' ? `${int(l.leftover)} ud` : `${num(l.leftover >= 1000 ? l.leftover / 1000 : l.leftover)} ${l.leftover >= 1000 ? (l.leftoverUnit === 'g' ? 'kg' : 'l') : l.leftoverUnit}`} para otra semana.
                </Typography>
              )}
              {l.approx && <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>Peso aproximado: el precio final puede variar un poco.</Typography>}
              {p.url && <Link href={p.url} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                Ver en Mercadona <OpenInNewRounded sx={{ fontSize: 16 }} /></Link>}
            </Card>
          ) : (
            <Alert severity="info">
              No he encontrado un producto que encaje. <Link href={l.searchUrl} target="_blank" rel="noopener noreferrer">Búscalo en Mercadona</Link>.
            </Alert>
          )}
          {l.alternatives.length > 0 && (
            <Box>
              <Typography variant="overline" color="textSecondary" component="h3" sx={{ display: 'block', mb: 1 }}>Cambiar por</Typography>
              <Stack sx={{ '& > *': { borderTop: '1px solid var(--hair)' } }}>
                {l.alternatives.map((a) => (
                  <ButtonBase key={a.id} disabled={busy} onClick={() => run({ productId: a.id })}
                    sx={{ display: 'flex', gap: 1.5, alignItems: 'center', py: 1.75, textAlign: 'left', '&:hover': { color: 'primary.main' } }}>
                    <SwapHorizRounded color="action" />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 400, overflowWrap: 'anywhere' }}>{a.name}</Typography>
                      <Typography variant="caption" color="textSecondary">{qtyLabel(a)} {a.byWeight ? '' : fmtLabel(a.fmt)}{unitPrice(a) ? ` · ${unitPrice(a)}` : ''}</Typography>
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 400, flexShrink: 0 }}>{money(a.cost)}</Typography>
                  </ButtonBase>
                ))}
              </Stack>
            </Box>
          )}
          {err && <Alert severity="warning">{err}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        {l.swapped && <Button disabled={busy} onClick={() => run({ productId: null })}>Volver al recomendado</Button>}
        {l.pantry && <Button disabled={busy} onClick={() => run({ need: l.skip })}>{l.skip ? 'Lo necesito' : 'Ya lo tengo'}</Button>}
        <Button color={l.removed ? 'primary' : 'inherit'} disabled={busy} onClick={() => run({ removed: !l.removed })}>
          {l.removed ? 'Volver a añadir' : 'Quitar de la lista'}
        </Button>
        <Button variant="contained" disableElevation onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}
