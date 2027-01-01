import { startTransition, useCallback, useEffect, useRef, useState } from 'react';

export interface Day {
  d: string;
  steps?: number; stepGoal?: number; walkKm?: number; floors?: number; cal?: number; calActive?: number;
  rhr?: number; hrMin?: number; hrMax?: number; imMod?: number; imVig?: number;
  stress?: number; stressHighH?: number; stressRestH?: number;
  bbMax?: number; bbMin?: number; bbNow?: number; bbCharged?: number; bbDrained?: number; resp?: number; spo2?: number;
  sleepH?: number; deepH?: number; remH?: number; lightH?: number; awakeH?: number; sleepScore?: number;
  sleepNeedH?: number; bed?: number; wake?: number; sleepStress?: number;
  hrv?: number; hrvLow?: number; hrvHigh?: number;
  load?: number; atl?: number; ctl?: number; tsb?: number; acwr?: number; ready?: number;
}

export interface Activity {
  id: number; start: string; name?: string; type: string; group: string;
  km?: number; min?: number; pace?: number; hr?: number; hrMax?: number; trimp?: number;
  ef?: number; dec?: number; vo2?: number; cad?: number; elev?: number; cal?: number;
  z: number[]; pr?: boolean; swolf?: number; poolM?: number;
  /** De dónde sale la carga si no es del pulso: vatios, tu media de sesiones parecidas o contada en otra grabación. */
  loadSrc?: 'power' | 'estimate' | 'included';
  /** Bici: potencia normalizada y media (W), pedaleo (rpm), mejores vatios por duración (s) y minutos por zona de potencia. */
  np?: number; w?: number; rpm?: number; pw?: Record<string, number>; pz?: number[];
  /** Natación: mejores tiempos (s) por distancia (m) dentro del nado, brazadas por minuto y por largo. */
  sb?: Record<string, number>; sr?: number; spl?: number;
  /** Triatlón, duatlón…: cada tramo con su tiempo. */
  legs?: Leg[];
  sets?: { ex: string; name?: string; reps: number; kg?: number | null; kgMax?: number; dur?: number | null }[] | null;
}

export type LegKind = 'swim' | 'bike' | 'run' | 'transition' | 'other';
export interface Leg { leg: LegKind; s: number; km?: number; hr?: number; hrMax?: number }

export interface Prediction {
  distance: string; predicted: number; pace?: number; best?: number; bestDate?: string; best90?: number;
}

export interface Relation { a: string; b: string; rho?: number; n: number; strength: string }

export interface GoalOdds {
  goal: string; goalTime: string; goalS: number; raceDate: string; daysLeft: number; pct: number;
  predictedS: number; nowS: number; vdot?: number; needVdot?: number; gain?: number; adherence: number | null;
  source?: string; history?: { d: string; pct: number }[];
}
export interface Readiness {
  date: string; score: number; label: string; message: string;
  parts: { key: string; label: string; score: number; detail: string }[];
}
export interface Alert { id: string; date: string; category: AiCategory; level: 'info' | 'attention'; title: string; body: string }
export interface WeekStats {
  start: string; end: string; daysWorn: number; sleepH?: number | null; sleepScore?: number | null; steps?: number | null;
  rhr?: number | null; hrv?: number | null; stress?: number | null; bbMax?: number | null; intensity?: number | null;
  sessions: number; hours?: number | null; runKm?: number | null; bikeKm?: number | null; swimKm?: number | null; load?: number | null; nightsUnder7?: number | null;
}
export interface Weekly {
  week: string; title?: string; went_well?: string[]; worse?: string[]; goal?: string; generatedAt?: string;
  last: WeekStats; previous: WeekStats;
}
export interface RecordItem {
  group: string; label: string; value: number; kind: 'time' | 'km' | 'm' | 'kmh' | 'watts' | 'vo2' | 'steps' | 'score' | 'bpm' | 'ms'; date: string; activityId?: number;
}
export interface ActivityDetail {
  id: number; cols: string[]; series: (number | null)[][]; track: [number, number][];
  splits: { km: number; time: number; pace: number; hr?: number; elev?: number | null; w?: number | null }[];
  laps: { time: number; dist: number; hr?: number; speed?: number; ascent?: number; power?: number; stroke?: string }[];
  zones: number[]; zoneFloors?: number[]; elevGain?: number; minHr?: number; recoveryHr?: number;
  stride?: number; gct?: number; vertOsc?: number; power?: number; location?: string; teLabel?: string;
}

export type SessionType = 'easy' | 'long' | 'tempo' | 'intervals' | 'race' | 'strength' | 'swim' | 'bike' | 'brick' | 'cross' | 'rest';
export type PaceRef = 'easy' | 'marathon' | 'half' | '10k' | '5k' | 'threshold' | 'interval' | 'repetition';
export interface WorkoutStep {
  kind: 'warmup' | 'active' | 'recovery' | 'cooldown' | 'rest';
  duration: 'distance' | 'time' | 'open'; value?: number | null;
  target: 'pace' | 'hr' | 'power' | 'open'; pace_fast?: string | null; pace_slow?: string | null;
  hr_low?: number | null; hr_high?: number | null; name: string;
  pace_ref?: PaceRef | null; pace_ref_offset_s?: number | null;
  /** Bici: % de tu FTP (los vatios se calculan con tu FTP de ahora). */
  power_low_pct?: number | null; power_high_pct?: number | null;
}
export interface WorkoutBlock { repeat: number; steps: WorkoutStep[] }
export interface StrengthItem {
  label: string; category_id: number | null; name_id: number | null; sets: number; reps: number;
  seconds?: number | null; weight_kg?: number | null; rest_s: number;
}
export interface Compliance {
  distRatio?: number; timeRatio?: number; paceDeltaS?: number; setsDone?: number; setsPlanned?: number; setsRatio?: number;
}
export interface PlanSession {
  date: string; type: SessionType; title: string; distance_km?: number | null; duration_min?: number | null;
  target: string; description: string;
  status: 'done' | 'partial' | 'missed' | 'today' | 'upcoming' | 'rest' | 'moved';
  /** 'Hacerlo hoy': el original lleva moved_to (a qué día pasó) y la copia de hoy redo_from (de qué día viene). */
  moved_to?: string | null; redo_from?: string | null;
  actual?: { id: number; km: number; min: number; pace?: number; hr?: number; name?: string; group?: string } | null;
  feedback?: { rating: number; note: string } | null;
  compliance?: Compliance | null;
  workout?: WorkoutBlock[] | null; strength?: StrengthItem[] | null;
  /** Nota del coach por la previsión ("31 °C por la tarde: sal antes de las 9") y la mejor franja ("07:00-09:00"). */
  weather_note?: string | null; best_time?: string | null;
  /** Minutos que tienes ese día (null = sin límite) y aviso si lo previsto no cabe. Solo si has puesto tu tiempo. */
  availMin?: number | null; timeWarn?: { avail: number; planned: number } | null;
}
export interface PlanWeek { start: string; focus: string; sessions: PlanSession[]; plannedKm: number; actualKm: number; plannedMin?: number; actualMin?: number; compliance?: number | null }
export interface Plan {
  goal: string; raceDate: string; goalTime?: string | null; daysPerWeek: number; longRunDay: string; notes?: string;
  gymDays?: number; bodyGoal?: string | null; ambition?: 'realista' | 'exigente';
  createdAt: string; updatedAt: string; summary: string; weeks: PlanWeek[];
  memory: (string | { topic: string; title: string; detail: string })[];
  history: { at: string; kind: 'create' | 'adapt'; message: string; changes?: string[]; cost: number }[];
}
export interface CoachView {
  plan: Plan | null;
  today: { session: PlanSession; tip?: string | null; weatherTip?: string | null; weather?: Partial<WeatherDay> | null; bestWindow?: WeatherWindow | null } | null;
  job?: { status: 'running' | 'done' | 'error' | 'cancelled'; action: string; error?: string; at: number; cancel?: boolean } | null;
}

export type AiCategory = 'activity' | 'heart' | 'sleep' | 'stress' | 'recovery' | 'energy' | 'training';
export interface AiCard { category: AiCategory; tone: 'positive' | 'neutral' | 'attention'; title: string; body: string }
export interface AiInsights {
  model: string; generatedAt: string; headline: string; today: AiCard[];
  sleep: string[]; heart: string[]; activity: string[]; training: string[]; weekly_focus: string;
  analysis?: string[]; data_note?: string; last_workout?: string; last_workout_id?: number | null;
}

export interface AiUsage {
  model: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number;
  first?: string | null; last?: string | null; avgCostUsd?: number | null; maxCallsPerDay: number;
  byDay: { day: string; calls: number; cost: number }[];
  byKind?: { kind: string; calls: number; cost: number; model: string }[];
  monthCostUsd?: number; monthlyBudgetUsd?: number; safeLimitUsd?: number;
}

/** Lo último que ha mandado el reloj hoy (Body Battery actual, curvas y la hora del último dato). */
export interface Live {
  date: string; asOf?: string; bbNow?: number; bbMax?: number; bbMin?: number; bbCharged?: number; bbDrained?: number;
  bbSeries?: [string, number][]; bbFeedback?: string; hrLast?: number; hrLastAt?: string; hrSeries?: [string, number][]; respNow?: number;
}
export interface PaceZone { zone: number; name: string; fast: number; slow: number }
export interface Paces {
  vdot: number; source: 'race' | 'recent' | 'watch'; sourceLabel: string; sourceDate?: string | null; stale: boolean;
  others: { kind: string; vdot: number; label: string }[];
  refs: Record<PaceRef, number>; easyRange: [number, number];
  list: { key: PaceRef; label: string; use: string; sec: number }[];
  zones: PaceZone[]; races: { distance: string; time: number }[];
  test?: { distance_m: number; time_s: number; date: string } | null;
}
export interface SwimSession { id: number; d: string; m: number; min?: number; pace?: number | null; swolf?: number | null; pool?: number | null; open?: boolean;
  sr?: number | null; spl?: number | null; hr?: number | null }
export interface Swim {
  css?: number | null; cssSource?: 'test' | 'splits' | 'estimate' | null; test?: { t400_s: number; t200_s: number; date: string } | null;
  poolM: number; zones: PaceZone[]; weeks: { start: string; m: number; sessions: number }[]; sessions: SwimSession[];
  best?: { d: string; m: number; pace: number; id: number } | null; longest?: SwimSession | null;
  /** Nado del que sale el CSS cuando se calcula con tus parciales, y tus mejores tiempos por distancia. */
  from?: { css: number; m: number; s: number; d: string; id: number } | null;
  bests?: { m: number; s: number; d: string; id: number; s90?: number | null }[];
  totals: { sessions: number; km: number; sessions90: number; km90: number };
}
export interface PowerZone { zone: number; name: string; lo: number; hi: number | null; use: string }
export interface BikeSession {
  id: number; d: string; name?: string | null; km?: number | null; min?: number | null; kmh?: number | null; hr?: number | null; rpm?: number | null;
  np?: number | null; w?: number | null; trimp?: number | null; elev?: number | null; indoor?: boolean; if?: number | null; tss?: number | null; badPower?: boolean;
}
export interface Bike {
  ftp?: { w: number; source: 'test' | 'watch' | 'effort'; label: string; date?: string | null; since?: string | null; stale: boolean;
    others: { kind: string; w: number; label: string }[] } | null;
  kg?: number | null; wkg?: number | null; zones: PowerZone[];
  curve: { s: number; label: string; w: number; d: string; id: number; w90?: number | null }[];
  weeks: { start: string; km: number; h: number; sessions: number }[]; sessions: BikeSession[];
  fastest?: { id: number; d: string; km: number; kmh: number } | null; longest?: { id: number; d: string; km: number; min?: number } | null;
  test?: { ftp_w: number; p20_w?: number | null; date: string } | null; powerMin90?: number[] | null; badPower?: number;
  totals: { sessions: number; km: number; h: number; sessions90: number; km90: number; h90: number };
}
export type TriSport = 'swim' | 'bike' | 'run' | 'gym';
export interface TriPrediction {
  key: 'sprint' | 'olympic' | 'half' | 'full'; name: string; km: { swim: number; bike: number; run: number }; trans: number;
  missing: ('swim' | 'bike' | 'run')[]; short: { leg: 'swim' | 'bike' | 'run'; have: number; need: number }[];
  swim?: number | null; bike?: number | null; run?: number | null; total?: number | null; lo?: number | null; hi?: number | null; bikeW?: number | null;
}
export interface Tri {
  sessions365: { swim: number; bike: number; run: number };
  balance: {
    weeks: ({ start: string } & Record<TriSport, { km: number; h: number; load: number }>)[];
    ctl: Record<TriSport, { now: number; trend: number[] }>; hoursWeek4: number; share4: { swim: number; bike: number; run: number };
  };
  races: { id: number; d: string; name?: string | null; total: number; legs: Leg[]; kind: string; transitions?: number | null }[];
  bricks: { d: string; bikeId: number; runId: number; bikeMin: number; bikeKm?: number | null; runKm?: number | null; runMin: number; pace?: number | null; gap: number }[];
  bricksYear: number; predictions: TriPrediction[]; calibration?: Partial<Record<'swim' | 'bike' | 'run', number>> | null;
  basis?: { css?: number | null; ftp?: number | null; vdot?: number | null; kg?: number | null; roadKmh?: number | null };
}
export interface GymRecord {
  ex: string; muscle?: string | null; label: string; sets: number; maxReps: number; last?: string;
  best?: { e1rm: number; kg: number; reps: number; d: string; id: number } | null;
  maxKg?: { kg: number; reps: number; d: string; id: number } | null;
  trend: { d: string; e1rm: number }[];
}
export interface Gym {
  weeks: { start: string; sessions: number; sets: number; kg: number; muscles: Record<string, number> }[];
  records: GymRecord[]; muscleAvg4w: { muscle: string; label: string; sets: number }[];
  muscles: { key: string; label: string }[]; totals: { sessions: number; withSets: number; sets: number };
}
/** Tu tiempo disponible: semana tipo ("0" = lunes … "6" = domingo) y días concretos. null = sin límite, 0 = nada. */
export interface Availability { weekly: Record<string, number | null>; days: Record<string, number> }
export interface WeatherWindow { from: string; to: string; temp?: number | null; feels?: number | null; rain?: number | null; wind?: number | null; dark?: boolean }
export interface WeatherDay {
  date: string; code?: number | null; text: string; tmin?: number | null; tmax?: number | null; feelsMax?: number | null;
  rainProb?: number | null; rainMm?: number | null; windMax?: number | null; gustMax?: number | null; humidity?: number | null;
  sunrise?: string | null; sunset?: string | null; windows: WeatherWindow[]; flags: string[];
}
export interface Place { name: string; lat: number; lon: number }
export interface WeatherBlock { location: Place | null; fetchedAt?: string | null; days: WeatherDay[] }
export interface WellnessDay { d: string; mood?: number; soreness?: number; note?: string }
export interface Injury { id: string; area: string; severity: number; start: string; end?: string | null; notes?: string }
export interface Wellness { today?: WellnessDay | null; recent: WellnessDay[]; injuries: Injury[] }

export interface GarminData {
  generatedAt: string;
  /** Viene de first.js: solo los últimos meses de `days` y `activities`; el resto está al llegar data.js. */
  partial?: boolean;
  /** Solo en first.js: lo que Entreno y Gimnasio suman de todo el último año (o de siempre, las series sin peso). */
  whole?: { sessions: number; min: number; km: Record<string, number>; noKg: number };
  lastSync?: string;
  period: { start: string; end: string };
  profile: { max_hr?: number; rest_hr?: number; age?: number; fitness_age?: number;
    achievable_fitness_age?: number; zones?: number[];
    /** El pulso máximo del reloj parece bajo: cuántas sesiones del último año lo pasan de sobra y hasta dónde llegan. */
    hrCheck?: { max: number; seen: number; n: number; of: number } | null };
  days: Day[];
  activities: Activity[];
  insights: Record<'datos' | 'sueno' | 'corazon' | 'entreno' | 'carrera' | 'relaciones' | 'acciones', string[]>;
  relations: Relation[];
  predictions: Prediction[];
  ai?: AiInsights | null;
  appBuild?: string;
  aiUsage?: AiUsage;
  coverage?: { month: string; worn: number; days: number }[];
  readiness?: Readiness | null;
  alerts?: Alert[];
  weeks?: { current: WeekStats; last: WeekStats; previous: WeekStats };
  weekly?: Weekly | null;
  records?: RecordItem[];
  coach?: CoachView;
  weights?: { d: string; kg: number; fat?: number; muscle?: number }[];
  push?: { vapidPublicKey?: string | null } | null;
  live?: Live | null;
  paces?: Paces | null;
  swim?: Swim | null;
  bike?: Bike | null;
  tri?: Tri | null;
  gym?: Gym | null;
  wellness?: Wellness | null;
  availability?: Availability | null;
  weather?: WeatherBlock | null;
  /** Probabilidad de llegar al tiempo objetivo del plan (se recalcula en cada sincronización). */
  goalOdds?: GoalOdds | null;
  /** Zona (redondeada) de tu última carrera al aire libre, para sugerirla como ciudad. */
  lastRunArea?: { lat: number; lon: number; date: string } | null;
}

export function emptyGarminData(): GarminData {
  const today = isoLocal(new Date());
  return {
    generatedAt: new Date().toISOString(),
    period: { start: today, end: today },
    profile: {},
    days: [],
    activities: [],
    insights: { datos: [], sueno: [], corazon: [], entreno: [], carrera: [], relaciones: [], acciones: [] },
    relations: [],
    predictions: [],
  };
}

/** La sesión de hoy. El servidor la calcula al sincronizar: pasada la medianoche aún trae la de ayer, así que se busca en el plan. */
export function sessionToday(coach?: CoachView | null): CoachView['today'] {
  const t = coach?.today, iso = isoLocal(new Date());
  if (t?.session.date === iso) return t;
  const session = coach?.plan?.weeks?.flatMap((w) => w.sessions).find((s) => s.date === iso);
  return session ? { session } : null;
}

/** Pide a la app que vuelva a leer data.js (la API ya lo ha actualizado tras un cambio). */
export const refreshData = () => window.dispatchEvent(new Event('gs-refresh'));

/** s → "m:ss". */
export const mmss = (sec?: number | null) => {
  if (sec == null || !isFinite(sec)) return '–';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Vatios de un paso de bici (mínimo, máximo) con tu FTP de ahora; null si no va por potencia o no hay FTP. */
export function stepWatts(st: WorkoutStep, ftp?: number | null): [number, number] | null {
  if (st.target !== 'power' || !st.power_low_pct || !st.power_high_pct || !ftp) return null;
  const r = (pct: number) => Math.round((ftp * pct) / 100);
  return [r(Math.min(st.power_low_pct, st.power_high_pct)), r(Math.max(st.power_low_pct, st.power_high_pct))];
}

/** Referencias para pintar y exportar un entreno: tus ritmos de carrera (s/km) y tu FTP de bici (W). */
export type Refs = (Partial<Record<PaceRef, number>> & { ftp?: number }) | null | undefined;
export function planRefs(data: Pick<GarminData, 'paces' | 'bike'>): Refs {
  const ftp = data.bike?.ftp?.w;
  return data.paces?.refs || ftp ? { ...data.paces?.refs, ...(ftp ? { ftp } : {}) } : null;
}

/** Rango de ritmo (rápido, lento) en s/km de un paso: con su ritmo de referencia (si lo tiene) y tus ritmos actuales. */
export function stepPace(st: WorkoutStep, refs?: Partial<Record<PaceRef, number>> | null): [number, number] | null {
  if (st.pace_ref && refs?.[st.pace_ref]) {
    const base = refs[st.pace_ref]! + (st.pace_ref_offset_s ?? 0);
    const m = st.pace_ref === 'easy' ? 12 : 5;
    return [base - m, base + m];
  }
  const sec = (p?: string | null) => {
    if (!p || !p.includes(':')) return null;
    const [m, s] = p.split(':').map(Number);
    return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : null;
  };
  const f = sec(st.pace_fast), s = sec(st.pace_slow);
  return f && s ? [Math.min(f, s), Math.max(f, s)] : null;
}

declare global {
  interface Window { __READY__?: Promise<unknown>; __API__?: Record<string, Promise<Response | void>>; __GARMIN__?: GarminData; __ACTS__?: Record<number, ActivityDetail> }
}

/** Versión de esta página (la pone vite.config.ts). Se lee del HTML para que los demás archivos no cambien si el código no cambia. */
const BUILD_ID = Number(document.querySelector<HTMLMetaElement>('meta[name="app-build"]')?.content ?? 0);

/**
 * Lee window.__GARMIN__ (cargado por data.js) y mira cada `intervalMs`, y al volver a la pestaña, si hay datos nuevos.
 * Primero pregunta solo por la versión del archivo (HEAD, unos bytes) y lo descarga si ha cambiado: medio mega por minuto
 * con la app abierta gastaba datos y batería para nada. Si no se puede preguntar (file://, sin ETag) lo descarga siempre.
 */
export function useGarminData(intervalMs = 60_000) {
  const [data, setData] = useState<GarminData | undefined>(() => window.__GARMIN__);
  const [checking, setChecking] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [lastCheck, setLastCheck] = useState(() => new Date());
  const current = useRef(data?.generatedAt);

  const etag = useRef<string | null>(null);

  const check = useCallback(async () => {
    startTransition(() => setChecking(true));
    const tag = await fetch('./data.js', { method: 'HEAD', cache: 'no-store' })
      .then((r) => (r.ok ? r.headers.get('etag') : null)).catch(() => null);
    const same = !!tag && tag === etag.current && !!window.__GARMIN__;
    return new Promise<GarminData | undefined>((resolve) => {
      const s = document.createElement('script');
      s.src = `./data.js?t=${Date.now()}`;
      const done = () => {
        s.remove();
        startTransition(() => { setChecking(false); setLastCheck(new Date()); });
        const d = window.__GARMIN__;
        // Hay una versión MÁS NUEVA de la página: recargar para usarla. Nunca hacia atrás y como mucho una
        // vez cada 5 minutos, para que no pueda entrar en bucle si los datos aún no conocen la versión nueva.
        if (d?.appBuild && Number(d.appBuild) > BUILD_ID) {
          let last = 0;
          try { last = Number(sessionStorage.getItem('gs-reload') ?? 0); } catch { /* sin almacenamiento */ }
          if (Date.now() - last > 5 * 60_000) {
            try { sessionStorage.setItem('gs-reload', String(Date.now())); } catch { /* sin almacenamiento */ }
            window.location.reload();
            resolve(d);
            return;
          }
        }
        if (d && d.generatedAt !== current.current) {
          const first = current.current === undefined;
          current.current = d.generatedAt;
          setData(d);
          if (!first) setFresh(true);
        } else if (d) startTransition(() => setData(d));  // los mismos datos, ya con todo el historial (o nada nuevo)
        resolve(d);
      };
      if (same) { done(); return; }
      // La versión se apunta solo si la descarga ha ido bien: si falla, a la siguiente se vuelve a intentar.
      s.onload = () => { etag.current = tag; done(); };
      s.onerror = done;
      document.head.appendChild(s);
    });
  }, []);

  useEffect(() => {
    const id = window.setInterval(check, intervalMs);
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [check, intervalMs]);

  return { data, checking, fresh, clearFresh: () => setFresh(false), check, lastCheck };
}

/** Re-render cada `ms` para textos tipo "hace 5 min". */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

// ------------------------------------------------------------------ utilidades de series
export type Range = '7d' | '30d' | '90d' | '1y' | 'all';
export const RANGES: { value: Range; label: string; days: number }[] = [
  { value: '7d', label: '7 días', days: 7 },
  { value: '30d', label: '30 días', days: 30 },
  { value: '90d', label: '3 meses', days: 90 },
  { value: '1y', label: '1 año', days: 365 },
  { value: 'all', label: 'Todo', days: 100_000 },
];

export const toDate = (iso: string) => new Date(`${iso}T00:00:00`);
/** Fecha local AAAA-MM-DD (toISOString usaría UTC y movería el día). */
export const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function sliceRange<T extends { d: string }>(rows: T[], range: Range, endIso?: string): T[] {
  const days = RANGES.find((r) => r.value === range)!.days;
  const end = toDate(endIso ?? rows[rows.length - 1]?.d ?? isoLocal(new Date()));
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  return rows.filter((r) => toDate(r.d) >= start && toDate(r.d) <= end);
}

/** Media móvil de n días (ignora vacíos; necesita al menos minP valores). */
export function rolling(values: (number | undefined | null)[], n: number, minP = Math.ceil(n / 3)) {
  return values.map((_, i) => {
    const w = values.slice(Math.max(0, i - n + 1), i + 1).filter((v): v is number => v != null);
    return w.length >= minP ? w.reduce((a, b) => a + b, 0) / w.length : null;
  });
}

/** Agrupa por semana (lunes) y calcula la media o la suma de cada campo. */
export function weekly<T extends { d: string }>(
  rows: T[], fields: (keyof T)[], how: 'mean' | 'sum' = 'mean',
): { d: string; [k: string]: number | string | null }[] {
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const dt = toDate(r.d);
    const monday = new Date(dt);
    monday.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
    const k = isoLocal(monday);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, rs]) => {
    const out: { d: string; [k: string]: number | string | null } = { d };
    for (const f of fields) {
      const v = rs.map((r) => r[f] as unknown as number | undefined).filter((x): x is number => x != null);
      out[f as string] = v.length ? (how === 'sum' ? v.reduce((a, b) => a + b, 0) : v.reduce((a, b) => a + b, 0) / v.length) : null;
    }
    return out;
  });
}

export function mean(values: (number | undefined | null)[]) {
  const v = values.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
}

export function lastWith<T>(rows: T[], pick: (r: T) => unknown): T | undefined {
  for (let i = rows.length - 1; i >= 0; i--) if (pick(rows[i]) != null) return rows[i];
  return undefined;
}

/** Carga el detalle de una actividad (site/acts/<id>.js) con <script>, válido también en file://. */
export function loadActivity(id: number, force = false): Promise<ActivityDetail | null> {
  const have = window.__ACTS__?.[id];
  if (have && !force) return Promise.resolve(have);
  if (force && window.__ACTS__) delete window.__ACTS__[id];
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = `./acts/${id}.js?t=${Date.now()}`;
    s.onload = () => { s.remove(); resolve(window.__ACTS__?.[id] ?? null); };
    s.onerror = () => { s.remove(); resolve(null); };
    document.head.appendChild(s);
  });
}

/** Rachas de días seguidos que cumplen `ok` (los días sin datos rompen la racha, salvo hoy). */
export function streaks(days: Day[], ok: (d: Day) => boolean | null) {
  let best = 0, run = 0;
  for (const d of days) {
    const v = ok(d);
    if (v) { run += 1; best = Math.max(best, run); } else run = 0;
  }
  // racha actual: desde el final hacia atrás, ignorando el último día si aún no tiene dato
  let cur = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const v = ok(days[i]);
    if (v == null && i === days.length - 1) continue;
    if (v) cur += 1; else break;
  }
  return { current: cur, best };
}
