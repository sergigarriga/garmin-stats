// Ficha de un entreno del plan: perfil de intensidad, cada parte bien marcada (calentamiento, series, recuperaciones,
// vuelta a la calma) con ritmos, pulso y duración, lo que hiciste y el botón "Hacerlo hoy".
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { mmss, stepPace, stepWatts, type Refs, type PlanSession, type SessionType, type WorkoutStep } from './data';
import { dec1 } from './format';
import { fs, inkOf, useResolvedMode } from './theme';
import { DIGITS } from './figures';

export type { Refs };

export const SESSION_TYPE: Record<SessionType, { label: string; light: string; dark: string }> = {
  easy: { label: 'Suave', light: '#188038', dark: '#81C995' },
  long: { label: 'Tirada larga', light: '#1A73E8', dark: '#8AB4F8' },
  tempo: { label: 'Ritmo', light: '#E8710A', dark: '#FCAD70' },
  intervals: { label: 'Series', light: '#D93025', dark: '#F28B82' },
  race: { label: 'Carrera', light: '#5B5BD6', dark: '#AFADFF' },
  strength: { label: 'Fuerza', light: '#9334E6', dark: '#D7AEFB' },
  swim: { label: 'Natación', light: '#00838F', dark: '#78D9EC' },
  bike: { label: 'Bici', light: '#0B57A4', dark: '#7CB7F5' },
  brick: { label: 'Bici + carrera', light: '#AD1457', dark: '#F48FB1' },
  cross: { label: 'Cruzado', light: '#00838F', dark: '#78D9EC' },
  rest: { label: 'Descanso', light: '#80868B', dark: '#9AA0A6' },
};

const KIND_LABEL: Record<WorkoutStep['kind'], string> = {
  warmup: 'Calentamiento', active: 'Esfuerzo', recovery: 'Recuperación', cooldown: 'Vuelta a la calma', rest: 'Descanso',
};
const REF_NAME: Record<string, string> = {
  easy: 'suave', marathon: 'de maratón', half: 'de media', '10k': 'de 10K', '5k': 'de 5K', threshold: 'umbral',
  interval: 'de series', repetition: 'de repeticiones',
};
/** Intensidad de 1 (muy suave) a 5 (máxima) según el ritmo de referencia del paso. */
const REF_LEVEL: Record<string, number> = { easy: 1.6, marathon: 2.4, half: 2.8, '10k': 3.3, threshold: 3.3, '5k': 3.8, interval: 4.2, repetition: 4.8 };

interface Flat { st: WorkoutStep; sec: number; km: number; level: number; rep?: { i: number; n: number } }

/** Segundos por km de un paso: su rango de ritmo, o tu ritmo suave si va por pulso o libre. */
function stepSecKm(st: WorkoutStep, refs: Refs): number | null {
  const r = stepPace(st, refs);
  if (r) return (r[0] + r[1]) / 2;
  return refs?.easy ?? null;
}

function level(st: WorkoutStep, refs: Refs): number {
  if (st.kind === 'recovery' || st.kind === 'rest') return 0.8;
  if (st.kind === 'warmup' || st.kind === 'cooldown') return 1.2;
  if (st.target === 'power' && st.power_high_pct) {  // 55 % del FTP = muy suave, 100 % = umbral, 120 % = casi a tope
    const pct = ((st.power_low_pct ?? st.power_high_pct) + st.power_high_pct) / 2;
    return Math.max(1.2, Math.min(5, 1.4 + ((pct - 55) / 65) * 3.2));
  }
  if (st.pace_ref) return REF_LEVEL[st.pace_ref] ?? 3;
  const r = stepPace(st, refs);
  if (r && refs?.easy && refs?.interval) {
    const p = (r[0] + r[1]) / 2;
    return Math.max(1.4, Math.min(4.8, 1.6 + ((refs.easy - p) / (refs.easy - refs.interval)) * 2.6));
  }
  if (st.target === 'hr' && st.hr_high) return st.hr_high >= 165 ? 4 : st.hr_high >= 150 ? 3 : 1.8;
  return 2.5;
}

function flatten(s: PlanSession, refs: Refs): Flat[] {
  const out: Flat[] = [];
  const bike = s.type === 'bike';  // en bici no se pueden pasar minutos a km con el ritmo de carrera
  for (const b of s.workout ?? []) {
    const n = Math.max(1, b.repeat || 1);
    for (let i = 0; i < n; i++) {
      for (const st of b.steps) {
        const sk = bike ? null : stepSecKm(st, refs);
        let sec = 0, km = 0;
        if (st.duration === 'time' && st.value) { sec = st.value * 60; km = sk ? sec / sk : 0; }
        else if (st.duration === 'distance' && st.value) { km = st.value; sec = sk ? km * sk : km * (bike ? 130 : 360); }
        else { sec = 300; km = sk ? sec / sk : 0; }  // "hasta pulsar vuelta": se cuenta como 5 min
        out.push({ st, sec, km, level: level(st, refs), rep: n > 1 ? { i, n } : undefined });
      }
    }
  }
  return out;
}

const fmtMin = (sec: number) => {
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
};
const fmtWhat = (st: WorkoutStep) =>
  st.duration === 'distance' && st.value ? (st.value >= 1 ? `${dec1(st.value).replace(',0', '')} km` : `${Math.round(st.value * 1000)} m`)
    : st.duration === 'time' && st.value ? (st.value < 1 ? `${Math.round(st.value * 60)} s` : `${dec1(st.value).replace(',0', '')} min`)
      : 'hasta pulsar vuelta';

/** Perfil del entreno: una barra por paso, ancho = tiempo, alto = intensidad (como el gráfico del reloj). */
function Profile({ flat, color }: { flat: Flat[]; color: string }) {
  const total = flat.reduce((a, f) => a + f.sec, 0) || 1;
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: 76, pb: '1px', borderBottom: '1px solid var(--hair)' }}
      role="img" aria-label="Perfil de intensidad del entreno">
      {flat.map((f, i) => {
        const hard = f.st.kind === 'active';
        return (
          <Box key={i} sx={{ flexGrow: f.sec / total, flexBasis: 0, minWidth: 3, height: `${Math.round((f.level / 5) * 100)}%`,
            borderRadius: '4px 4px 0 0', bgcolor: hard ? color : alpha(color, f.st.kind === 'recovery' || f.st.kind === 'rest' ? 0.22 : 0.4) }} />
        );
      })}
    </Box>
  );
}

function StepRow({ st, refs, color, n }: { st: WorkoutStep; refs: Refs; color: string; n?: number }) {
  const ink = inkOf(color, useResolvedMode());
  const rng = st.target === 'pace' ? stepPace(st, refs) : null;
  const watts = stepWatts(st, refs?.ftp);
  const pct = st.target === 'power' && st.power_low_pct && st.power_high_pct ? `${st.power_low_pct}-${st.power_high_pct} % del FTP` : null;
  const hard = st.kind === 'active';
  const label = st.name && st.name.toLowerCase() !== KIND_LABEL[st.kind].toLowerCase() ? st.name : KIND_LABEL[st.kind];
  const ref = st.pace_ref && refs?.[st.pace_ref]
    ? `ritmo ${REF_NAME[st.pace_ref]}${st.pace_ref_offset_s ? ` ${st.pace_ref_offset_s > 0 ? '+' : '−'}${Math.abs(st.pace_ref_offset_s)} s` : ''}` : null;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5, rowGap: 0.5, py: 1.5 }}>
      <Box sx={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, bgcolor: hard ? color : alpha(color, st.kind === 'recovery' || st.kind === 'rest' ? 0.3 : 0.5) }} />
      <Box sx={{ flex: `1 1 ${fs(104)}`, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: hard ? 500 : 400 }}>{n ? `${label}` : label}</Typography>
        <Typography variant="caption" color="textSecondary" sx={{ display: 'block', lineHeight: 1.35 }}>
          {[ref, rng && st.target === 'hr' && st.hr_low && st.hr_high ? `pulso ${st.hr_low}-${st.hr_high} lpm` : null,
            pct, !rng && !pct && st.target !== 'hr' ? 'a sensaciones' : null].filter(Boolean).join(' · ') || ' '}
        </Typography>
      </Box>
      <Box sx={{ textAlign: 'right', flexShrink: 0, ml: 'auto' }}>
        <Typography sx={{ fontWeight: 400, fontVariantNumeric: 'tabular-nums', fontSize: 14, color: hard ? ink : 'text.primary' }}>{fmtWhat(st)}</Typography>
        {rng && <Typography variant="caption" sx={{ display: 'block', fontVariantNumeric: 'tabular-nums', color: 'text.secondary' }}>{mmss(rng[0])}-{mmss(rng[1])} /km</Typography>}
        {watts && <Typography variant="caption" sx={{ display: 'block', fontVariantNumeric: 'tabular-nums', color: 'text.secondary' }}>{watts[0]}-{watts[1]} W</Typography>}
        {!rng && st.target === 'hr' && st.hr_low && st.hr_high && <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>{st.hr_low}-{st.hr_high} lpm</Typography>}
      </Box>
    </Box>
  );
}

/** El entreno por partes: perfil arriba, totales y cada bloque (las series agrupadas con su × N). */
export function WorkoutView({ s, refs }: { s: PlanSession; refs: Refs }) {
  const mode = useResolvedMode();
  const color = SESSION_TYPE[s.type][mode];
  if (s.workout?.length) {
    const flat = flatten(s, refs);
    const total = flat.reduce((a, f) => a + f.sec, 0);
    const km = flat.reduce((a, f) => a + f.km, 0);
    const hard = flat.filter((f) => f.st.kind === 'active').reduce((a, f) => a + f.sec, 0);
    return (
      <Box sx={{ mt: 2 }}>
        {/* Con una sola parte, el perfil sería una barra lisa y los totales repetirían lo que ya dice la cabecera */}
        {flat.length > 1 && <Profile flat={flat} color={color} />}
        {flat.length > 1 && <Stack direction="row" sx={{ mt: 2.5, mb: 1.5, flexWrap: 'wrap', columnGap: 3, rowGap: 1 }}>
          {[['Duración', `≈ ${fmtMin(total)}`], ...(s.type === 'bike' && !km ? [] : [['Distancia', km ? `≈ ${dec1(km)} km` : '–']]), ['Parte principal', hard ? fmtMin(hard) : '–']].map(([l, v]) => (
            <Box key={l}><Typography variant="caption" color="textSecondary">{l}</Typography>
              <Typography sx={{ ...DIGITS, fontSize: 20, lineHeight: 1.25 }}>{v}</Typography></Box>
          ))}
        </Stack>}
        {s.workout.map((b, i) => b.repeat > 1 ? (
          <Box key={i} sx={{ pl: 2, pt: 1.5, borderTop: i ? '1px solid var(--hair)' : 0, boxShadow: `inset 2px 0 0 ${color}` }}>
            <Typography variant="caption" sx={{ fontWeight: 400, color: inkOf(color, mode), }}>Repite {b.repeat} veces</Typography>
            {b.steps.map((st, j) => <Box key={j} sx={{ borderTop: j ? '1px solid var(--hair)' : 0 }}><StepRow st={st} refs={refs} color={color} n={b.repeat} /></Box>)}
          </Box>
        ) : b.steps.map((st, j) => (
          <Box key={`${i}-${j}`} sx={{ borderTop: i || j ? '1px solid var(--hair)' : 0 }}><StepRow st={st} refs={refs} color={color} /></Box>
        )))}
      </Box>
    );
  }
  if (s.strength?.length) {
    const sets = s.strength.reduce((a, x) => a + x.sets, 0);
    return (
      <Box sx={{ mt: 2 }}>
        <Typography variant="caption" color="textSecondary">{s.strength.length} ejercicios · {sets} series</Typography>
        {s.strength.map((it, i) => (
          <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.5, borderTop: i ? '1px solid var(--hair)' : 0 }}>
            <Typography sx={{ width: 22, fontWeight: 400, color, fontVariantNumeric: 'tabular-nums' }}>{i + 1}</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 400 }}>{it.label}</Typography>
              <Typography variant="caption" color="textSecondary">descanso {it.rest_s} s</Typography>
            </Box>
            <Box sx={{ textAlign: 'right' }}>
              <Typography sx={{ fontWeight: 400, fontVariantNumeric: 'tabular-nums' }}>{it.sets} × {it.seconds ? `${it.seconds} s` : it.reps}</Typography>
              {it.weight_kg ? <Typography variant="caption" color="textSecondary">{dec1(it.weight_kg).replace(',0', '')} kg</Typography> : null}
            </Box>
          </Box>
        ))}
      </Box>
    );
  }
  return null;
}

