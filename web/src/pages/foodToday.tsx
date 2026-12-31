// Comida, la parte que necesita «Hoy»: los tipos, los datos que se comparten con la página de Comida y la tarjeta pequeña.
// Va en su propio archivo para que al abrir la app no haya que bajar la página de Comida entera.
import { startTransition, useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import AddAPhotoRounded from '@mui/icons-material/AddAPhotoRounded';
import RestaurantRounded from '@mui/icons-material/RestaurantRounded';
import { call } from '../api';
import { dec1, int } from '../format';
import { useResolvedMode } from '../theme';
import { CARD_SX, IconBubble, press } from '../ui';
import { ABOVE_COVER, Cover } from '../useful';
import { waitFor } from '../early';

// ------------------------------------------------------------------ tipos (los manda /api/food)
export type Meal = 'desayuno' | 'comida' | 'merienda' | 'cena' | 'picoteo';
export interface FoodItem {
  id?: string; name: string; portion?: string; grams?: number; kcal?: number;
  protein?: number; carbs?: number; fat?: number; fiber?: number; sugar?: number; satFat?: number; sodium?: number;
}
interface Totals { kcal?: number; protein: number; carbs: number; fat: number; fiber: number }
export interface FoodEntry {
  id: string; date: string; time: string; meal: Meal; title: string; note: string; text: string; fromPhoto: boolean;
  status: 'ok' | 'manual' | 'error'; source: 'ai' | 'manual' | 'repeat'; items: FoodItem[]; totals: Totals;
  confidence?: 'alta' | 'media' | 'baja'; assumptions?: string[]; unclear?: string | null; fav?: boolean; edited?: boolean;
}
export interface DayRow { d: string; intakeKcal?: number | null; burnedKcal?: number | null; balanceKcal?: number | null;
  protein?: number | null; carbs?: number | null; fat?: number | null; fiber?: number | null; entries: number; partial: boolean }
interface Period { loggedDays: number; intakeKcalAvg?: number | null; burnedKcalAvg?: number | null; balanceKcalAvg?: number | null;
  proteinAvg?: number | null; carbsAvg?: number | null; fatAvg?: number | null; fiberAvg?: number | null; bmrKcal?: number | null; days?: DayRow[] }
interface Goal { mode: 'maintain' | 'lose' | 'gain'; pace: 'suave' | 'moderado' }
export interface FoodView {
  prefs: { enabled: boolean; hideCalories: boolean; goal: Goal | null };
  entries: FoodEntry[]; today: DayRow & { burnedActiveKcal?: number | null }; week: Period; month: Period; hasBurned: boolean;
  goal: (Goal & { targetKcal?: number; rangeKcal?: number[]; deltaKcal?: number; limited: boolean }) | null;
  protein: { weightKg: number; weightDate: string; gPerKgAvg7?: number | null; gPerKgToday?: number | null; refGPerKg: number[]; refG: number[] } | null;
  weights: { d: string; kg: number }[]; fuel: { when: string; session: string; text: string } | null;
  favorites: { id: string; title: string; meal: Meal; fav: boolean; totals: Totals; date: string }[];
  note: string; budget: { over: boolean }; entry?: FoodEntry;
}

export type Mode = 'light' | 'dark';
export const COL = {
  intake: { light: '#00838F', dark: '#78D9EC' }, burned: { light: '#188038', dark: '#81C995' },
  protein: { light: '#5B5BD6', dark: '#AFADFF' }, carbs: { light: '#E8710A', dark: '#FCAD70' },
  fat: { light: '#1A73E8', dark: '#8AB4F8' }, fiber: { light: '#188038', dark: '#81C995' },
};
export const g1 = (v?: number | null) => (v == null ? '–' : `${dec1(Math.round(v * 10) / 10)} g`);
export const kc = (v?: number | null) => (v == null ? '–' : `${int(v)} kcal`);

// ------------------------------------------------------------------ datos
const FOOD_ON = 'gs-food-on';

// Última vista recibida y petición en curso, compartidas por la tarjeta de Hoy y la página de Comida: al entrar
// en Comida se pinta al instante lo que ya se tiene y se refresca por detrás, sin repetir la misma petición.
// También se guarda en este dispositivo (localStorage): al abrir la app Comida sale pintada al instante con lo último
// que se vio y se refresca por detrás.
const FOOD_VIEW = 'gs-food-view';
const stored = (): FoodView | null => {
  try { const v = JSON.parse(localStorage.getItem(FOOD_VIEW) ?? 'null') as FoodView | null; return v?.prefs && v.entries ? v : null; } catch { return null; }
};
let lastView: FoodView | null = stored();
let got = false;
let inflight: Promise<FoodView> | null = null;
const remember = (x: FoodView) => {
  lastView = x;
  try {
    localStorage.setItem(FOOD_ON, x.prefs.enabled ? '1' : '0');
    localStorage.setItem(FOOD_VIEW, JSON.stringify(x));
  } catch { /* sin almacenamiento */ }
};
function fetchFood(): Promise<FoodView> {
  inflight ??= call<FoodView>('./api/food').then((x) => { got = true; remember(x); return x; }).finally(() => { inflight = null; });
  return inflight;
}
/** Trae Comida por adelantado (al abrir la app) para que la página salga ya pintada. */
export function prefetchFood() {
  if (got) return;  // se ha abierto la app en Comida: ya está
  try { if (localStorage.getItem(FOOD_ON) !== '1') return; } catch { return; }
  fetchFood().catch(() => { /* ya se reintentará al entrar */ });
}

export function useFood() {
  const [view, setView] = useState<FoodView | null>(lastView);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const v = await fetchFood(); startTransition(() => { setView(v); setError(null); }); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { waitFor(load()); }, [load]);
  /** POST a /api/food/...: la respuesta trae la vista completa. Lanza el Error del servidor. */
  const act = useCallback(async (path: string, body: unknown) => {
    const v = await call<FoodView>(`./api/food/${path}`, body);
    remember(v);
    setView(v);
    return v;
  }, []);
  return { view, error, load, act };
}

/** Tarjeta pequeña en Hoy (solo si tienes Comida activada en este navegador): lo comido hoy y un botón para añadir. */
export function FoodTodayCard({ go, mt = 2 }: { go: (k: string) => void; mt?: number }) {
  const mode = useResolvedMode() as Mode;
  const on = (() => { try { return localStorage.getItem(FOOD_ON) === '1'; } catch { return false; } })();
  const [v, setV] = useState<FoodView | null>(lastView);
  const [loaded, setLoaded] = useState(!on || !!lastView);
  useEffect(() => { if (on) fetchFood().then(setV).catch(() => setV(lastView)).finally(() => setLoaded(true)); }, [on]);
  if (!loaded) return null;
  if (!on || !v?.prefs.enabled) {
    // Sin el módulo activado: invitación amable en vez de un hueco vacío
    return (
      <Card sx={{ ...CARD_SX, position: 'relative', mt, display: 'flex', gap: 2, alignItems: { xs: 'flex-start', sm: 'center' }, flexWrap: 'wrap' }}>
        <Cover label="Apuntar comida con una foto" onClick={() => go('comida')} />
        <IconBubble color={COL.intake[mode]}><RestaurantRounded /></IconBubble>
        <Box sx={{ flex: { xs: '1 1 calc(100% - 56px)', sm: 1 }, minWidth: 0 }}>
          <Typography variant="subtitle1">Apunta lo que comes con una foto</Typography>
          <Typography variant="body2" color="text.secondary">
            La IA calcula calorías y proteína y lo compara con lo que gastas. Está apagado hasta que tú lo actives.
          </Typography>
        </Box>
        <Button variant="outlined" sx={{ ...ABOVE_COVER, flexShrink: 0, ml: { xs: 7, sm: 0 } }} onClick={() => go('comida')}>Probar</Button>
      </Card>
    );
  }
  const t = v.today;
  const hide = v.prefs.hideCalories;
  const addNow = () => { try { sessionStorage.setItem('food-add', '1'); } catch { /* sin almacenamiento */ } go('comida'); };
  return (
    <Card sx={{ ...CARD_SX, mt, display: 'flex', gap: 2, alignItems: { xs: 'flex-start', sm: 'center' }, flexWrap: 'wrap' }}>
      <IconBubble color={COL.intake[mode]}><RestaurantRounded /></IconBubble>
      <Box sx={{ flex: { xs: '1 1 calc(100% - 56px)', sm: 1 }, minWidth: 0, cursor: 'pointer' }} {...press(() => go('comida'))}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Comida de hoy</Typography>
        <Typography>
          {!t.entries ? 'Aún no has apuntado nada hoy. Haz una foto de tu próxima comida y listo.'
            : hide ? `Proteína ${g1(t.protein)} · hidratos ${g1(t.carbs)} · grasa ${g1(t.fat)}`
              : `Comido ${kc(t.intakeKcal)}${t.burnedKcal != null ? ` · gastado ${kc(t.burnedKcal)} (previsto)` : ''} · proteína ${g1(t.protein)}`}
        </Typography>
      </Box>
      <Button variant="contained" disableElevation startIcon={<AddAPhotoRounded />} onClick={addNow} sx={{ ml: { xs: 7, sm: 0 } }}>Añadir</Button>
    </Card>
  );
}
