// El titular de cada página (la conclusión en una frase) y sus 2-3 cifras. Filas limpias: rótulo, cifra y una nota corta que se
// tiñe de verde (bien) o terracota (ojo): el color solo dice eso. Todo sale de los datos (sin IA).
import { dateShort, dec1, hm, int } from './format';
import { isoLocal, mean, mmss, toDate, type Day, type GarminData } from './data';
import type { Category } from './theme';
import { Stats } from './figures';

type Tone = 'good' | 'watch' | 'neutral';
export interface Fact { cat: Category; label: string; value: string; unit?: string; note: string; tone: Tone }
/** Titular de una página: `label` dónde estás y de cuándo es el dato, `title` la conclusión y `note` el porqué. */
export interface Head { label: string; title: string; note?: string; tone: Tone }

const ORDER: Record<Tone, number> = { watch: 0, good: 1, neutral: 2 };

/** Hasta tres cifras en una fila, sin caja. `sort`: primero lo que pide atención. */
export function KeyFacts({ facts, sort = false, sx }: { facts: (Fact | null)[]; sort?: boolean; sx?: object }) {
  const all = facts.filter((f): f is Fact => !!f);
  const list = (sort ? all.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]) : all).slice(0, 3);
  return <Stats items={list} wide={Math.max(3, list.length)} sx={{ mb: 5, ...sx }} />;
}

// ---------------------------------------------------------------- datos de cada página

const lastWith = (days: Day[], k: keyof Day) => [...days].reverse().find((d) => d[k] != null);
/** Último día completo (hoy va a medias): el último con pasos que no sea hoy. */
const lastFull = (days: Day[]) => {
  const today = isoLocal(new Date());
  return [...days].reverse().find((d) => d.d < today && d.steps != null);
};
/** «de ayer» solo si el dato es de ayer; si no, «último». */
const isYesterday = (d?: string) => { const y = new Date(); y.setDate(y.getDate() - 1); return d === isoLocal(y); };
const isToday = (d?: string) => d === isoLocal(new Date());
const avgOf = (days: Day[], k: keyof Day, n: number, skip = 0) =>
  mean(days.slice(Math.max(0, days.length - n - skip), days.length - skip).map((d) => d[k] as number | undefined));

/** «anoche», «ayer» o la fecha: de cuándo es el dato. */
const when = (d: string | undefined, today: string, yesterday = 'ayer') => (isToday(d) ? today : isYesterday(d) ? yesterday : d ? dateShort(toDate(d)) : '');
const hours = (v?: number) => hm(v).replace(' min', '');

export function sleepHead(data: GarminData): Head {
  const night = lastWith(data.days, 'sleepH'), h = night?.sleepH ?? 0;
  return { label: `Sueño · ${when(night?.d, 'anoche', 'noche de ayer')}`, tone: h >= 7 ? 'good' : 'watch',
    title: h >= 7 ? 'Dormiste lo que necesitabas.' : h >= 6 ? 'Te faltó un poco de sueño.' : 'Dormiste poco.' };
}

export function sleepFacts(data: GarminData): (Fact | null)[] {
  const days = data.days;
  const night = lastWith(days, 'sleepH');
  const last7 = days.slice(-7).filter((d) => d.sleepH != null);
  const avg7 = mean(last7.map((d) => d.sleepH));
  const under = last7.filter((d) => (d.sleepH ?? 0) < 7).length;
  const score7 = mean(last7.map((d) => d.sleepScore));
  return [
    night ? { cat: 'sleep', label: isToday(night.d) ? 'Anoche' : 'Última noche', value: hours(night.sleepH), tone: (night.sleepH ?? 0) >= 7 ? 'good' : 'watch',
      note: night.sleepScore ? `nota ${night.sleepScore}` : 'de 7 h' } : null,
    avg7 != null ? { cat: 'sleep', label: 'Últimas 7 noches', value: hours(avg7), tone: under >= 4 ? 'watch' : under <= 1 ? 'good' : 'neutral',
      note: under ? `${under} de ${last7.length} con menos de 7 h` : 'todas con 7 h o más' } : null,
    score7 != null ? { cat: 'sleep', label: 'Calidad media', value: int(score7), tone: score7 >= 80 ? 'good' : score7 < 65 ? 'watch' : 'neutral',
      note: score7 >= 80 ? 'de 100, buena' : score7 < 65 ? 'de 100, baja' : 'de 100, correcta' } : null,
  ];
}

/** Pulso en reposo frente al del último mes, y la última HRV frente a tu rango. */
function recovery(days: Day[]) {
  const r = lastWith(days, 'rhr'), rhr30 = avgOf(days, 'rhr', 30, 1), h = lastWith(days, 'hrv');
  const dr = r?.rhr != null && rhr30 != null ? r.rhr - rhr30 : null;
  return { r, rhr30, dr, h, low: h?.hrv != null && h.hrvLow != null && h.hrv < h.hrvLow };
}

export function heartHead(data: GarminData): Head {
  const { r, dr, h, low } = recovery(data.days);
  const high = dr != null && dr >= 3;
  return { label: `Corazón · ${when(r?.d ?? h?.d, 'hoy')}`, tone: high || low ? 'watch' : 'good',
    title: low ? 'Tu cuerpo pide calma.' : high ? 'Tu pulso está alto.' : dr != null && dr <= -1 ? 'Estás recuperando bien.' : 'Todo en tu normal.',
    note: high && low ? 'Pulso por encima de tu normal y HRV por debajo de tu rango: cansancio, poco sueño o algo que se incuba.'
      : high ? 'Cansancio, poco sueño o algo que se incuba.' : low ? 'Tu HRV está por debajo de tu rango.' : undefined };
}

/** El pulso en reposo va en grande (`rhrHero`); aquí, lo demás. */
export function heartFacts(data: GarminData): (Fact | null)[] {
  const days = data.days;
  const { r, rhr30, dr, h, low } = recovery(days);
  const full = lastFull(days);
  return [
    r && dr != null ? { cat: 'heart', label: 'Pulso en reposo', value: int(r.rhr), unit: 'lpm', tone: dr >= 3 ? 'watch' : dr <= -1 ? 'good' : 'neutral',
      note: `tu normal, ${int(rhr30)}` } : null,
    h?.hrv != null ? { cat: 'recovery', label: isToday(h.d) ? 'HRV de anoche' : 'Última HRV', value: int(h.hrv), unit: 'ms',
      tone: low ? 'watch' : h.hrvLow != null ? 'good' : 'neutral',
      note: h.hrvLow != null && h.hrvHigh != null ? `tu rango, ${int(h.hrvLow)}-${int(h.hrvHigh)}` : 'compárala solo contigo' } : null,
    full?.stress != null ? { cat: 'stress', label: isYesterday(full.d) ? 'Estrés de ayer' : 'Último estrés', value: int(full.stress), tone: full.stress >= 50 ? 'watch' : full.stress <= 30 ? 'good' : 'neutral',
      note: full.stress >= 50 ? 'de 100, alto' : full.stress <= 30 ? 'de 100, tranquilo' : 'de 100, moderado' } : null,
  ];
}

export function activityHead(data: GarminData): Head {
  const full = lastFull(data.days), goal = full?.stepGoal ?? 10000, n = full?.steps ?? 0;
  return { label: `Actividad · ${when(full?.d, 'hoy')}`, tone: n >= goal ? 'good' : n < goal * 0.6 ? 'watch' : 'neutral',
    title: n >= goal ? 'Objetivo de pasos cumplido.' : n < goal * 0.6 ? 'Un día de pocos pasos.' : 'Cerca de tu objetivo.',
    note: n >= goal ? undefined : `Te faltaron ${int(goal - n)} pasos.` };
}

export function activityFacts(data: GarminData): (Fact | null)[] {
  const days = data.days;
  const full = lastFull(days);
  const goal = full?.stepGoal ?? 10000;
  const im = days.slice(-7).reduce((s, d) => s + (d.imMod ?? 0) + 2 * (d.imVig ?? 0), 0);
  const steps7 = avgOf(days, 'steps', 7, 1);
  return [
    full?.steps != null ? { cat: 'activity', label: isYesterday(full.d) ? 'Pasos de ayer' : 'Últimos pasos', value: int(full.steps), tone: full.steps >= goal ? 'good' : full.steps < goal * 0.6 ? 'watch' : 'neutral',
      note: `de ${int(goal)}` } : null,
    { cat: 'activity', label: 'Intensidad', value: int(im), unit: 'min', tone: im >= 150 ? 'good' : im < 75 ? 'watch' : 'neutral', note: 'de 150 en 7\u00a0días' },
    steps7 != null ? { cat: 'activity', label: 'Pasos al día', value: int(steps7), tone: 'neutral', note: 'media de 7 días' } : null,
  ];
}

/** Sesiones y distancia de los últimos 7 días. */
function week7(data: GarminData) {
  const since = Date.now() - 7 * 864e5;
  const week = data.activities.filter((a) => new Date(a.start).getTime() >= since);
  const km = (...g: string[]) => week.reduce((s, a) => s + (g.includes(a.group) ? a.km ?? 0 : 0), 0);
  const run = km('Correr', 'Cinta'), bike = km('Bici'), swim = km('Natación');
  return { n: week.length, dist: [run ? `${dec1(run)}\u00a0km a pie` : null, bike ? `${dec1(bike)}\u00a0km en bici` : null, swim ? `${int(swim * 1000)}\u00a0m nadando` : null].filter(Boolean).join(' · ') };
}

export function trainingHead(data: GarminData): Head {
  const a = lastWith(data.days, 'acwr')?.acwr, { n } = week7(data);
  const label = 'Entreno · últimos 7 días';
  if (!n) return { label, tone: 'watch', title: 'Una semana sin entrenar.', note: 'Vuelve con algo corto y suave.' };
  if (a == null) return { label, tone: 'neutral', title: n === 1 ? 'Un entreno esta semana.' : `${n} entrenos esta semana.` };
  return a > 1.5 ? { label, tone: 'watch', title: 'Has subido muy de golpe.', note: 'Mete un día suave antes de seguir.' }
    : a > 1.3 ? { label, tone: 'neutral', title: 'Vas subiendo.', note: 'Vigila el cansancio estos días.' }
      : a >= 0.8 ? { label, tone: 'good', title: 'Vas a buen ritmo.', note: 'Estás en la zona segura para progresar.' }
        : { label, tone: 'neutral', title: 'Tienes margen.', note: 'Puedes subir poco a poco.' };
}

export function trainingFacts(data: GarminData): (Fact | null)[] {
  const load = lastWith(data.days, 'acwr');
  const { n, dist } = week7(data);
  // Solo carrera: caminar o el gimnasio dan estimaciones de VO2max que no valen
  const vo2s = data.activities.filter((a) => a.vo2 != null && (a.group === 'Correr' || a.group === 'Cinta'));
  const vo2 = vo2s[vo2s.length - 1];
  const old = vo2s.filter((a) => new Date(a.start).getTime() <= Date.now() - 60 * 864e5).pop();
  const dv = vo2?.vo2 != null && old?.vo2 != null ? vo2.vo2 - old.vo2 : null;
  const a = load?.acwr;
  return [
    a != null ? { cat: 'training', label: 'Carga', value: dec1(a), unit: '×', tone: a > 1.5 ? 'watch' : a >= 0.8 && a <= 1.3 ? 'good' : 'neutral', note: 'tu media del mes' } : null,
    { cat: 'training', label: 'Últimos 7 días', value: String(n), unit: n === 1 ? 'sesión' : 'sesiones', tone: n ? 'neutral' : 'watch',
      note: n ? (dist || 'fuerza u otros') : 'ningún entreno' },
    vo2?.vo2 != null ? { cat: 'energy', label: 'VO2max', value: dec1(vo2.vo2), tone: dv != null && dv >= 0.5 ? 'good' : dv != null && dv <= -1 ? 'watch' : 'neutral',
      note: dv == null ? 'según el reloj' : dv >= 0.5 ? `+${dec1(dv)} en 2 meses` : dv <= -1 ? `${dec1(dv)} en 2 meses` : 'estable' } : null,
  ];
}

const RUN = (g: string) => g === 'Correr' || g === 'Cinta';
const daysAgo = (n: number) => Date.now() - n * 864e5;

/** Parte del tiempo corriendo en zonas 1-2 en las dos últimas semanas (null si has corrido menos de media hora). */
function easyShare(data: GarminData) {
  const runs = data.activities.filter((a) => RUN(a.group) && new Date(a.start).getTime() >= daysAgo(14));
  const total = runs.reduce((s, a) => s + a.z.reduce((x, v) => x + v, 0), 0);
  return total >= 30 ? (runs.reduce((s, a) => s + (a.z[0] ?? 0) + (a.z[1] ?? 0), 0) / total) * 100 : null;
}

export function pacesHead(data: GarminData): Head {
  const p = data.paces, pct = easyShare(data), low = data.profile.hrCheck;  // con el máximo mal puesto, las zonas engañan
  const label = 'Ritmos y zonas';
  if (p?.stale) return { label, tone: 'watch', title: 'Te falta una marca reciente.', note: 'La tuya tiene más de 6 meses: con una nueva, los ritmos afinan.' };
  if (pct != null && pct < 75 && low) return { label, tone: 'neutral', title: 'Revisa tu pulso máximo.', note: `El del reloj (${low.max}) parece bajo: con él, las zonas engañan.` };
  if (pct != null && pct >= 75) return { label, tone: 'good', title: 'Ruedas suave de verdad.', note: 'Así se gana fondo.' };
  if (pct != null && pct < 60) return { label, tone: 'watch', title: 'Los rodajes, más lentos.', note: 'Pasas mucho tiempo en zonas altas.' };
  return { label, tone: 'neutral', title: p ? 'Tus ritmos, al día.' : 'Tus ritmos.' };
}

export function swimHead(data: GarminData): Head {
  const s = data.swim, test = s?.cssSource === 'test';
  return { label: 'Ritmos · natación', tone: 'neutral', title: !s?.css ? 'Un test y a nadar con zonas.' : test ? 'Tus zonas de natación, al día.' : 'Un test afinaría tus zonas.' };
}
export function bikeHead(data: GarminData): Head {
  const f = data.bike?.ftp;
  return { label: 'Ritmos · bici', tone: 'neutral', title: !f ? 'Ponle vatios a tu bici.' : f.stale ? 'Tu potencia necesita otro test.' : 'Tus vatios, al día.' };
}

export function pacesFacts(data: GarminData): (Fact | null)[] {
  const p = data.paces, pct = easyShare(data), low = data.profile.hrCheck;
  return [
    p ? { cat: 'training', label: 'Rodaje', value: `${mmss(p.easyRange[0])}`, unit: '/km', tone: 'neutral', note: `a ${mmss(p.easyRange[1])}` } : null,
    p ? { cat: 'training', label: 'Umbral', value: mmss(p.refs.threshold), unit: '/km', tone: 'neutral', note: 'tempo y series largas' } : null,
    pct != null ? { cat: 'heart', label: 'Tiempo suave', value: int(pct), unit: '%', tone: pct >= 75 ? 'good' : pct < 60 && !low ? 'watch' : 'neutral', note: 'ideal, un 80 %' } : null,
  ];
}

/** La semana de gimnasio que toca enseñar: el lunes va a cero, y entonces se enseña la pasada. */
function gymWeek(g: NonNullable<GarminData['gym']>) {
  const last = g.weeks[g.weeks.length - 1];
  const usePrev = !!last && last.sets === 0 && g.weeks.length > 1;
  const end = g.weeks.length - (usePrev ? 1 : 0);
  const prev = g.weeks.slice(Math.max(0, end - 5), end - 1);
  return { w: g.weeks[end - 1], usePrev, avg: prev.length ? prev.reduce((s, x) => s + x.sets, 0) / prev.length : null };
}

export function gymHead(data: GarminData): Head & { sets: number; note2: string } {
  const g = data.gym!;
  const { w, usePrev, avg } = gymWeek(g);
  const low = [...g.muscleAvg4w].filter((m) => m.sets < 6).sort((a, b) => a.sets - b.sets)[0];
  const rec = g.records.filter((r) => r.best && new Date(r.best.d).getTime() >= daysAgo(30)).sort((a, b) => (b.best!.d).localeCompare(a.best!.d))[0];
  const sets = w?.sets ?? 0;
  return { label: `Gimnasio · ${usePrev ? 'semana pasada' : 'esta semana'}`, tone: rec ? 'good' : low ? 'watch' : 'neutral', sets,
    title: rec?.best ? `Récord en ${rec.label.toLowerCase()}.` : avg != null && sets >= avg ? 'Buena semana de fuerza.' : sets ? 'Semana tranquila de fuerza.' : 'Aún sin fuerza esta semana.',
    note: rec?.best ? `${int(rec.best.e1rm)} kg de 1RM estimado, con ${dec1(rec.best.kg).replace(',0', '')} kg × ${rec.best.reps}.`
      : low ? `Lo que menos trabajas: ${low.label.toLowerCase()}, ${dec1(low.sets)} series a la semana.` : undefined,
    note2: avg != null ? `${sets === 1 ? 'serie' : 'series'}, tu media ${int(avg)}` : sets === 1 ? 'serie' : 'series' };
}

/** «Tu día»: manda lo primero que pida atención. */
export function dayHead(data: GarminData): Head {
  const has = (k: keyof Day) => data.days.some((d) => d[k] != null);
  const all = [has('sleepH') && sleepHead(data), has('rhr') && heartHead(data), has('steps') && activityHead(data)].filter((x): x is Head => !!x);
  const h = all.find((x) => x.tone === 'watch');
  return h ? { ...h, label: 'Tu día' } : { label: 'Tu día', tone: 'good', title: all.length ? 'Todo en orden.' : 'Aún sin datos de hoy.' };
}

/** La última HRV, los últimos pasos… para la cifra grande de cada página. */
export const lastDay = lastWith;
export const lastFullDay = lastFull;
