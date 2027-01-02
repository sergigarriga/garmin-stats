// Menú y compra de la semana: el coach propone un menú de 7 días según tu entreno y tu objetivo de Comida, y la
// lista de la compra sale con productos reales de Mercadona (con su permiso): envases, precio, total y enlace a cada
// ficha. Se puede cambiar de producto, quitar líneas, marcar lo que ya está en el carro y copiar o compartir la lista.
import { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import Typography from '@mui/material/Typography';
import TuneRounded from '@mui/icons-material/TuneRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import IosShareRounded from '@mui/icons-material/IosShareRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import { call } from '../api';
import { toDate } from '../data';
import { dateFmt, int } from '../format';
import { R } from '../theme';
import { Seg } from '../liquid';
import { Hero, Label, TONE } from '../figures';
import { CARD_SX, PageHeader, SectionTitle } from '../ui';
import { after, Steps, waitFor } from '../early';

// Las ventanas llegan con la página ya a la vista.
export const Alert = after(() => import('@mui/material/Alert').then((m) => m.default));
const Snackbar = after(() => import('@mui/material/Snackbar').then((m) => m.default));
const LinearProgress = after(() => import('@mui/material/LinearProgress').then((m) => m.default), 4);
const SettingsDialog = after(() => import('./shoppingDialogs').then((m) => m.SettingsDialog));
const MenuDays = after(() => import('./shoppingViews').then((m) => m.MenuDays), 600);
const NutritionCard = after(() => import('./shoppingViews').then((m) => m.NutritionCard), 300);
const Intro = after(() => import('./shoppingViews').then((m) => m.Intro), 400);
const Generate = after(() => import('./shoppingViews').then((m) => m.Generate), 200);
const LineDialog = after(() => import('./shoppingDialogs').then((m) => m.LineDialog));

// ------------------------------------------------------------------ tipos (los manda /api/shopping)
export type MealKey = 'desayuno' | 'comida' | 'cena' | 'snacks';
type Diet = { vegetariano: boolean; sinLactosa: boolean; sinGluten: boolean; noPescado: boolean };
interface Prefs { enabled: boolean; people: number; meals: MealKey[]; diet: Diet; allergies: string; budget: number | null; cooking: 'rapido' | 'normal' }
interface Product { id: string; name: string; brand?: string; fmt?: string; pack?: string; price?: number | null; perKgL?: number | null;
  perUnit?: 'kg' | 'l' | null; unitPrice?: number | null; unitPriceUnit?: string | null; url?: string; aisle?: string }
interface Alt extends Product { packs?: number | null; cost: number; byWeight?: boolean; qty?: number | null }
export interface Line {
  key: string; name: string; amount: number; unit: 'g' | 'ml' | 'ud'; aisle: string; pantry: boolean; product: Product | null;
  packs: number | null; cost: number | null; alternatives: Alt[]; warning: string | null; searchUrl?: string; matchedBy?: string;
  byWeight?: boolean; qty?: number | null; leftover?: number; leftoverUnit?: string; approx?: boolean; swapped?: boolean;
  removed: boolean; checked: boolean; skip: boolean; usedCost?: number; also?: { key: string; name: string; amount: number }[];
}
interface Dish { meal: MealKey; dish: string; portion: string; note?: string | null }
interface Day { date: string; weekday: string; focus?: string | null; meals: Dish[]; kcal_per_person?: number; protein_g_per_person: number;
  sessions: { type: string; title?: string; km?: number | null; min?: number | null }[] }
export interface Plan { start: string; end: string; generatedAt: string; summary: string; days: Day[]; tips: string[]; warnings: string[]; people: number;
  meals: MealKey[]; cost: number }
interface ShoppingList { groups: { aisle: string; items: Line[] }[]; total: number; usedTotal: number; items: number; unmatched: number; checkedTotal: number;
  budget: { target: number; over: boolean; mode: 'normal' | 'ahorro'; biggest: { name: string; cost: number }[] } | null }
export interface Nutrition { kcalDay?: number | null; proteinDay?: number | null; carbsDay?: number | null; fatDay?: number | null; coverage: number;
  aiKcalDay?: number | null; aiProteinDay?: number | null; targetKcalDay?: number | null; targetMealsKcalDay?: number | null;
  proteinRefG?: number[] | null; mealsShare: number; linesWithData: number; lines: number }
export interface ShoppingView {
  prefs: Prefs; job: { status: 'running' | 'done' | 'error'; at: number; error?: string } | null; hideCalories: boolean;
  catalog: { available: boolean; date?: string; postcode: string; count?: number };
  attribution: { products: string; nutrition: string; allergy: string };
  plan: Plan | null; list: ShoppingList | null; nutrition: Nutrition | null; text?: string; budgetOver: boolean;
}

export const MEALS: { v: MealKey; label: string }[] = [
  { v: 'desayuno', label: 'Desayuno' }, { v: 'comida', label: 'Comida' }, { v: 'cena', label: 'Cena' }, { v: 'snacks', label: 'Snacks' },
];
export const MEAL_LABEL = Object.fromEntries(MEALS.map((m) => [m.v, m.label])) as Record<MealKey, string>;
export const DIETS: { k: keyof Diet; label: string }[] = [
  { k: 'vegetariano', label: 'Vegetariano' }, { k: 'sinLactosa', label: 'Sin lactosa' }, { k: 'sinGluten', label: 'Sin gluten' },
  { k: 'noPescado', label: 'Sin pescado' },
];
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
export const money = (v?: number | null) => (v == null ? '–' : eur.format(v));
const nf2 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
export const num = (v: number) => nf2.format(v);
export const fmtLabel = (f?: string | null) => (f ?? '').replace(/(\d)\.(\d)/g, '$1,$2');
const dShort = (iso: string) => dateFmt(toDate(iso), { day: 'numeric', month: 'short' }).replace('.', '');
export const amountLabel = (l: Line) => `${l.unit === 'ud' ? int(l.amount) : num(l.amount >= 1000 ? l.amount / 1000 : l.amount)} ${l.unit === 'ud' ? 'ud' : l.amount >= 1000 ? (l.unit === 'g' ? 'kg' : 'l') : l.unit}`;
export const SESSION: Record<string, string> = { long: 'Tirada larga', tempo: 'Ritmo', intervals: 'Series', race: 'Carrera', easy: 'Rodaje', strength: 'Fuerza',
  swim: 'Natación', bike: 'Bici', brick: 'Bici + carrera', cross: 'Cruzado' };

export function unitPrice(p: Product) {
  if (p.perKgL != null && p.perUnit) return `${money(p.perKgL)}/${p.perUnit}`;
  if (p.unitPrice != null && p.unitPriceUnit) return `${money(p.unitPrice)}/${p.unitPriceUnit === 'dc' || p.unitPriceUnit === 'dz' ? 'docena' : p.unitPriceUnit}`;
  return '';
}
/** 70.73 → «70,73» */
const num2 = (v: number) => v.toFixed(2).replace('.', ',');
export function qtyLabel(l: { byWeight?: boolean; qty?: number | null; packs?: number | null; approx?: boolean }) {
  if (l.byWeight) return `≈ ${num((l.qty ?? 0) / 1000)} kg a peso`;
  return `${l.packs ?? 1} ×`;
}

// ------------------------------------------------------------------ datos
export function useShopping() {
  const [view, setView] = useState<ShoppingView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const v = await call<ShoppingView>('./api/shopping');
      startTransition(() => { setView(v); setError(null); });  // la lista es larga: se prepara a trocitos
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { waitFor(load()); }, [load]);
  const act = useCallback(async (path: string, body: unknown) => {
    const v = await call<ShoppingView>(`./api/shopping/${path}`, body);
    setView(v);
    return v;
  }, []);
  // Mientras se prepara el menú, se pregunta cada 4 s
  const running = view?.job?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(load, 4000);
    return () => window.clearInterval(id);
  }, [running, load]);
  return { view, error, load, act };
}

// ------------------------------------------------------------------ una línea de la lista
function LineRow({ l, onOpen, onCheck }: { l: Line; onOpen: () => void; onCheck: (v: boolean) => void }) {
  const p = l.product;
  const off = l.removed || l.skip;
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start', py: 1.5, color: off ? 'text.secondary' : 'text.primary' }}>
      <Checkbox checked={l.checked} disabled={off || !p} onChange={(e) => onCheck(e.target.checked)} sx={{ mt: '-10px', ml: '-12px' }}
        slotProps={{ input: { 'aria-label': `Ya lo tengo: ${l.name}` } }} />
      <ButtonBase onClick={onOpen} sx={{ flex: 1, minWidth: 0, my: -1, py: 1, textAlign: 'left', display: 'block', borderRadius: R.box }}>
        <Typography sx={{ lineHeight: 1.35, textDecoration: l.checked || l.removed ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>
          {p ? p.name : l.name}
        </Typography>
        <Typography variant="caption" color="textSecondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
          {p ? `${qtyLabel(l)} ${l.byWeight ? '' : fmtLabel(p.fmt)}`.trim() : 'Sin producto en el catálogo'} · usas {amountLabel(l)}
          {l.swapped ? ' · elegido por ti' : ''}{l.removed ? ' · quitado' : ''}
        </Typography>
        {l.warning && <Typography variant="caption" color="warning" sx={{ display: 'block' }}>{l.warning}</Typography>}
      </ButtonBase>
      <Typography color="textSecondary" sx={{ flexShrink: 0, lineHeight: 1.35, pl: 1, fontVariantNumeric: 'tabular-nums' }}>{p ? money(l.cost) : ''}</Typography>
    </Stack>
  );
}

// ------------------------------------------------------------------ página
export default function Shopping({ go }: { go: (k: string) => void }) {
  const { view: v, error, act } = useShopping();
  const [settings, setSettings] = useState(false);
  const [tab, setTab] = useState<'lista' | 'menu' | 'nutricion'>('lista');
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const lines = useMemo(() => (v?.list?.groups ?? []).flatMap((g) => g.items), [v]);
  const line = lines.find((l) => l.key === open) ?? null;
  if (error && !v) return <Alert severity="warning">{error}</Alert>;
  const back = (
    <Button size="small" startIcon={<ChevronLeftRounded />} onClick={() => go('comida')} sx={{ mb: 1, ml: -1 }}>Comida</Button>
  );
  const header = <PageHeader label="Menú y compra" title="La compra, según tu plan." />;
  if (!v) return <>{back}<PageHeader label="Menú y compra" title="Tu compra de la semana." corner={<IconButton aria-label="Ajustes" disabled><TuneRounded /></IconButton>} /><Box sx={{ py: 6, minHeight: '100vh', display: 'grid', justifyItems: 'center', alignContent: 'start' }}><CircularProgress /></Box></>;
  const attribution = (
    <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 3 }}>
      {v.attribution.products} · Precios del {v.catalog.date ? new Intl.DateTimeFormat('es-ES').format(toDate(v.catalog.date)) : '–'}, CP {v.catalog.postcode}
      {' · '}{v.attribution.nutrition}. {v.attribution.allergy}
    </Typography>
  );
  if (!v.prefs.enabled) {
    return (
      <Box>
        {back}{header}
        <Intro onEnable={async () => { await act('prefs', { enabled: true }); setSettings(true); }} />
        <SettingsDialog open={settings} onClose={() => setSettings(false)} v={v} act={act} />
      </Box>
    );
  }
  const { plan, list, nutrition, job } = v;
  const hide = v.hideCalories;
  const copy = async () => {
    if (!v.text) return;
    try { await navigator.clipboard.writeText(v.text); setToast('Lista copiada'); } catch { setToast('No he podido copiar la lista'); }
  };
  const share = async () => {
    if (!v.text) return;
    try { await navigator.share({ title: 'Lista de la compra', text: v.text }); } catch { /* cancelado */ }
  };
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  const running = job?.status === 'running';
  const toBuy = lines.filter((l) => l.product && !l.removed && !l.skip), left = toBuy.filter((l) => !l.checked).length;
  const title = running ? 'Preparando tu menú.' : !plan || !list ? 'La compra, según tu plan.' : toBuy.length && !left ? 'Todo en el carro.'
    : left < toBuy.length ? `${left === 1 ? 'Te falta' : 'Te faltan'} ${left} ${left === 1 ? 'producto' : 'productos'}.` : 'Tu compra, lista.';
  return (
    <Box>
      {back}
      <PageHeader label={plan ? `Compra · del ${dShort(plan.start)} al ${dShort(plan.end)}` : 'Menú y compra'} title={title}
        corner={<IconButton aria-label="Ajustes del menú semanal" onClick={() => setSettings(true)}><TuneRounded /></IconButton>} />
      {!v.catalog.available && <Alert severity="info" sx={{ mb: 2 }}>El catálogo de productos no está disponible ahora: verás el menú, pero la lista sin precios.</Alert>}
      {running && (
        <Card sx={{ ...CARD_SX, mb: 3 }}>
          <Typography sx={{ mb: 2 }}>Tarda menos de un minuto; puedes salir y volver.</Typography>
          <LinearProgress sx={{ borderRadius: 999 }} />
        </Card>
      )}
      {job?.status === 'error' && !running && <Alert severity="warning" sx={{ mb: 2 }}>{job.error ?? 'No se ha podido preparar el menú.'}</Alert>}
      {!plan && !running && <Generate v={v} act={act} />}
      {plan && list && (
        <>
          <Box sx={{ mb: 5 }}>
            <Box data-new="shopping"><Hero value={num2(list.total)} label={money(list.total)} note={<>euros, {list.items} productos<br />para {plan.people} {plan.people === 1 ? 'persona' : 'personas'}</>} /></Box>
            <Typography variant="body2" color="textSecondary" sx={{ mt: 2, textWrap: 'pretty' }}>
              {[list.usedTotal > 0 && list.usedTotal < list.total - 0.5 ? `${money(list.usedTotal)} son para esta semana; el resto te dura para otras.` : '',
                list.checkedTotal ? `En el carro, ${money(list.checkedTotal)}.` : '', list.unmatched ? `${list.unmatched} sin producto.` : ''].filter(Boolean).join(' ')}
            </Typography>
            {list.budget && (list.budget.over ? (
              <Alert severity="warning" sx={{ mt: 2 }}>
                Te pasas {money(list.total - list.budget.target)} de tu presupuesto ({money(list.budget.target)}).
                {list.budget.mode === 'ahorro' ? ' Ya he elegido lo más barato.' : ''} Lo que más pesa: {list.budget.biggest.map((b) => `${b.name} (${money(b.cost)})`).join(', ')}.
                Puedes cambiar o quitar productos, o pedir un menú nuevo.
              </Alert>
            ) : (
              <Typography variant="body2" sx={{ mt: 1, color: TONE.good }}>
                Dentro de tu presupuesto ({money(list.budget.target)}){list.budget.mode === 'ahorro' ? ', eligiendo lo más barato' : ''}.
              </Typography>
            ))}
            <Stack direction="row" spacing={1} sx={{ mt: 2.5 }}>
              <Button variant="outlined" startIcon={<ContentCopyRounded />} data-t="compra-copiar" onClick={copy}>Copiar la lista</Button>
              {canShare && <IconButton aria-label="Compartir la lista" data-t="compra-compartir" onClick={share} sx={{ width: 44, height: 44, border: '1px solid var(--hair)', bgcolor: 'var(--seg-chip)' }}><IosShareRounded /></IconButton>}
            </Stack>
          </Box>
          {plan.warnings?.length > 0 && (
            <Alert severity="info" sx={{ mb: 2 }}>{plan.warnings.join(' ')}</Alert>
          )}
          <Seg fullWidth value={tab} onChange={(_, t) => t && setTab(t)} size="small"
            sx={{ mb: 4, maxWidth: 480 }}>
            <ToggleButton value="lista">Lista</ToggleButton>
            <ToggleButton value="menu">Menú</ToggleButton>
            <ToggleButton value="nutricion">Nutrición</ToggleButton>
          </Seg>

          {tab === 'lista' && (
            <Stack spacing={5}>
              <Steps size={2}>
              {list.groups.map((g) => (
                <Box key={g.aisle}>
                  <Label component="h2" sx={{ pb: 1.5, borderBottom: '1px solid var(--hair)' }}>{g.aisle.startsWith('Despensa') ? 'Despensa' : g.aisle}</Label>
                  {g.aisle.startsWith('Despensa') && (
                    <Typography variant="body2" color="textSecondary" sx={{ pt: 1.5 }}>No cuenta en el total. Toca lo que te falte.</Typography>
                  )}
                  {g.items.map((l, i) => (
                    <Box key={l.key} sx={i ? { borderTop: '1px solid var(--hair)' } : undefined}>
                      <LineRow l={l} onOpen={() => setOpen(l.key)} onCheck={(c) => act('item', { key: l.key, checked: c }).catch((e) => setToast((e as Error).message))} />
                    </Box>
                  ))}
                </Box>
              ))}
              </Steps>
              {list.checkedTotal > 0 && (
                <Button color="inherit" onClick={() => act('item', { action: 'uncheck-all' })} sx={{ alignSelf: 'flex-start' }}>Desmarcar todo</Button>
              )}
            </Stack>
          )}
          {tab === 'menu' && (
            <>
              <Typography color="textSecondary" sx={{ mb: 2 }}>{plan.summary}</Typography>
              <MenuDays plan={plan} hide={hide} />
              {plan.tips?.length > 0 && (
                <>
                  <SectionTitle>Para organizarte</SectionTitle>
                  <Stack component="ul" spacing={1} sx={{ pl: 2.5, m: 0 }}>
                    {plan.tips.map((t) => <li key={t}><Typography>{t}</Typography></li>)}
                  </Stack>
                </>
              )}
            </>
          )}
          {tab === 'nutricion' && nutrition && <NutritionCard n={nutrition} hide={hide} people={plan.people} />}

          <Box sx={{ mt: 3 }}>
            {again ? <Generate v={v} act={async (p, b) => { const r = await act(p, b); setAgain(false); return r; }} again /> : (
              <Button variant="outlined" startIcon={<AutoAwesomeRounded />} onClick={() => setAgain(true)} disabled={running}>Nuevo menú</Button>
            )}
          </Box>
        </>
      )}
      {attribution}
      <SettingsDialog open={settings} onClose={() => setSettings(false)} v={v} act={act} />
      <LineDialog l={line} onClose={() => setOpen(null)} act={act} />
      <Snackbar open={!!toast} autoHideDuration={2500} onClose={() => setToast(null)} message={toast} />
    </Box>
  );
}

