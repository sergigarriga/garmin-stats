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
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import Typography from '@mui/material/Typography';
import TuneRounded from '@mui/icons-material/TuneRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import IosShareRounded from '@mui/icons-material/IosShareRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { call } from '../api';
import { toDate } from '../data';
import { dateFmt, int } from '../format';
import { R } from '../theme';
import { Seg } from '../liquid';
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
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start', py: 1, opacity: off ? 0.78 : 1 }}>
      <Checkbox checked={l.checked} disabled={off || !p} onChange={(e) => onCheck(e.target.checked)} sx={{ mt: -0.5, ml: -1 }}
        slotProps={{ input: { 'aria-label': `Ya lo tengo: ${l.name}` } }} />
      <ButtonBase onClick={onOpen} sx={{ flex: 1, minWidth: 0, textAlign: 'left', display: 'block', borderRadius: R.box }}>
        <Typography sx={{ fontWeight: 500, textDecoration: l.checked || l.removed ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>
          {p ? p.name : l.name}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
          {p ? `${qtyLabel(l)} ${l.byWeight ? '' : fmtLabel(p.fmt)}${unitPrice(p) ? ` · ${unitPrice(p)}` : ''}` : 'Sin producto en el catálogo'}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
          Para el menú: {l.also?.length ? [`${l.name} ${amountLabel({ ...l, amount: l.amount - l.also.reduce((a, x) => a + x.amount, 0) })}`,
            ...l.also.map((x) => `${x.name} ${amountLabel({ ...l, amount: x.amount })}`)].join(' + ') : `${l.name} ${amountLabel(l)}`}
          {l.swapped ? ' · elegido por ti' : ''}{l.removed ? ' · quitado' : ''}{l.skip ? ' · ya lo tienes' : ''}
        </Typography>
        {l.warning && <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>{l.warning}</Typography>}
      </ButtonBase>
      <Stack sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <Typography sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{p ? money(l.cost) : ''}</Typography>
        {p?.url ? (
          <IconButton size="small" href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Ver ${p.name} en Mercadona`}>
            <OpenInNewRounded fontSize="small" />
          </IconButton>
        ) : (
          <IconButton size="small" href={l.searchUrl ?? ''} target="_blank" rel="noopener noreferrer" aria-label={`Buscar ${l.name} en Mercadona`}>
            <SearchRounded fontSize="small" />
          </IconButton>
        )}
      </Stack>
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
  if (!v) return <Box sx={{ py: 6, minHeight: '100vh', display: 'grid', justifyItems: 'center', alignContent: 'start' }}><CircularProgress /></Box>;
  const back = (
    <Button size="small" startIcon={<ChevronLeftRounded />} onClick={() => go('comida')} sx={{ mb: 1, ml: -1 }}>Comida</Button>
  );
  const header = <PageHeader title="Menú y compra" subtitle="Tu semana de comidas y la lista del súper" />;
  const attribution = (
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 3 }}>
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
  return (
    <Box>
      {back}
      <PageHeader title="Menú y compra" subtitle="Tu semana de comidas y la lista del súper"
        corner={<IconButton aria-label="Ajustes del menú semanal" onClick={() => setSettings(true)}><TuneRounded /></IconButton>} />
      {!v.catalog.available && <Alert severity="info" sx={{ mb: 2 }}>El catálogo de productos no está disponible ahora: verás el menú, pero la lista sin precios.</Alert>}
      {running && (
        <Card sx={{ ...CARD_SX, mb: 2 }}>
          <Typography sx={{ fontWeight: 600 }}>Preparando tu menú…</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>El coach mira tu plan y tu objetivo. Tarda menos de un minuto; puedes salir y volver.</Typography>
          <LinearProgress sx={{ borderRadius: 999 }} />
        </Card>
      )}
      {job?.status === 'error' && !running && <Alert severity="warning" sx={{ mb: 2 }}>{job.error ?? 'No se ha podido preparar el menú.'}</Alert>}
      {!plan && !running && <Generate v={v} act={act} />}
      {plan && list && (
        <>
          <Card sx={{ ...CARD_SX, mb: 2 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap' }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Semana del {dShort(plan.start)} al {dShort(plan.end)} · {plan.people} {plan.people === 1 ? 'persona' : 'personas'}
                </Typography>
                <Typography data-new="shopping" variant="h4" component="p" sx={{ fontWeight: 600, fontSize: { xs: 28, sm: 32 } }}>{money(list.total)}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {list.items} productos{list.checkedTotal ? ` · en el carro ${money(list.checkedTotal)}` : ''}{list.unmatched ? ` · ${list.unmatched} sin producto` : ''}
                </Typography>
                {list.usedTotal > 0 && list.usedTotal < list.total - 0.5 && (
                  <Typography variant="body2" color="text.secondary">
                    El menú usa unos {money(list.usedTotal)} esta semana; lo demás (arroz, aceite, frutos secos…) te dura para otras.
                  </Typography>
                )}
              </Box>
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" startIcon={<ContentCopyRounded />} data-t="compra-copiar" onClick={copy}>Copiar</Button>
                {canShare && <IconButton aria-label="Compartir la lista" data-t="compra-compartir" onClick={share}><IosShareRounded /></IconButton>}
              </Stack>
            </Stack>
            {list.budget && (list.budget.over ? (
              <Alert severity="warning" sx={{ mt: 1.5 }}>
                Te pasas {money(list.total - list.budget.target)} de tu presupuesto ({money(list.budget.target)}).
                {list.budget.mode === 'ahorro' ? ' Ya he elegido lo más barato.' : ''} Lo que más pesa: {list.budget.biggest.map((b) => `${b.name} (${money(b.cost)})`).join(', ')}.
                Puedes cambiar o quitar productos, o pedir un menú nuevo.
              </Alert>
            ) : (
              <Typography variant="body2" sx={{ mt: 1, color: 'success.main' }}>
                Dentro de tu presupuesto ({money(list.budget.target)}){list.budget.mode === 'ahorro' ? ', eligiendo lo más barato' : ''}.
              </Typography>
            ))}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{plan.summary}</Typography>
          </Card>
          {plan.warnings?.length > 0 && (
            <Alert severity="info" sx={{ mb: 2 }}>{plan.warnings.join(' ')}</Alert>
          )}
          <Seg fullWidth value={tab} onChange={(_, t) => t && setTab(t)} size="small"
            sx={{ mb: 2, maxWidth: 480 }}>
            <ToggleButton value="lista">Lista</ToggleButton>
            <ToggleButton value="menu">Menú</ToggleButton>
            <ToggleButton value="nutricion">Nutrición</ToggleButton>
          </Seg>

          {tab === 'lista' && (
            <Stack spacing={2}>
              <Steps size={2}>
              {list.groups.map((g) => (
                <Card key={g.aisle} sx={{ ...CARD_SX, py: { xs: 1.5, sm: 2 } }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 600 }}>{g.aisle}</Typography>
                  {g.aisle.startsWith('Despensa') && (
                    <Typography variant="caption" color="text.secondary">No cuenta en el total. Toca el que necesites y pulsa «Lo necesito».</Typography>
                  )}
                  {g.items.map((l, i) => (
                    <Box key={l.key}>
                      {i > 0 && <Divider />}
                      <LineRow l={l} onOpen={() => setOpen(l.key)} onCheck={(c) => act('item', { key: l.key, checked: c }).catch((e) => setToast((e as Error).message))} />
                    </Box>
                  ))}
                </Card>
              ))}
              </Steps>
              {list.checkedTotal > 0 && (
                <Button color="inherit" onClick={() => act('item', { action: 'uncheck-all' })} sx={{ alignSelf: 'flex-start' }}>Desmarcar todo</Button>
              )}
            </Stack>
          )}
          {tab === 'menu' && (
            <>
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

