const nf0 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: true });
const nf1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

const made = new Map<string, Intl.DateTimeFormat>();
/** Fecha en castellano. Cada formato se crea una vez y se reutiliza: crearlo cuesta mil veces más que usarlo, y `toLocaleDateString`
 *  lo crea en cada llamada (en Plan eran 150 ms en un móvil lento). */
export function dateFmt(d: Date, o: Intl.DateTimeFormatOptions): string {
  if (Number.isNaN(d.getTime())) return '–';  // con una fecha rota, `format` lanzaría un error y se caería la página
  const k = JSON.stringify(o);
  let f = made.get(k);
  if (!f) made.set(k, f = new Intl.DateTimeFormat('es-ES', o));
  return f.format(d);
}

export const int = (v?: number | null) => (v == null ? '–' : nf0.format(Math.round(v)));
export const dec1 = (v?: number | null) => (v == null ? '–' : nf1.format(v));

export function hm(hours?: number | null) {
  if (hours == null) return '–';
  const m = Math.round(hours * 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

export function hmShort(hours?: number | null) {
  if (hours == null) return '–';
  const m = Math.round(hours * 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}`;
}

/** Horas desde mediodía (12,0 = 00:00) → "01:47". */
export function clockFromNoon(h?: number | null) {
  if (h == null) return '–';
  const m = Math.round(((h + 12) % 24) * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function clock(h?: number | null) {
  if (h == null) return '–';
  const m = Math.round(h * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function pace(minKm?: number | null) {
  if (minKm == null || !isFinite(minKm)) return '–';
  let m = Math.floor(minKm);
  let s = Math.round((minKm - m) * 60);
  if (s === 60) { m += 1; s = 0; }
  return `${m}:${String(s).padStart(2, '0')} /km`;
}

/** Velocidad de una actividad en la unidad de su deporte: bici en km/h, natación en min/100 m y el resto en min/km. */
export function speedOf(group: string, minKm?: number | null): { v: string; u: string; label: string } | null {
  if (minKm == null || !isFinite(minKm) || minKm <= 0 || group === 'Triatlón' || group === 'Fuerza') return null;
  if (group === 'Bici') return { v: nf1.format(60 / minKm), u: 'km/h', label: 'Velocidad media' };
  if (group === 'Natación') return { v: pace(minKm / 10).replace(' /km', ''), u: '/100 m', label: 'Ritmo medio' };
  return { v: pace(minKm).replace(' /km', ''), u: '/km', label: 'Ritmo medio' };
}
export const speedText = (a: { group: string; pace?: number; km?: number }) => {
  const s = a.km && a.km > (a.group === 'Natación' ? 0.1 : 0.5) ? speedOf(a.group, a.pace) : null;
  return s ? `${s.v} ${s.u}` : null;
};

/** Distancia en la unidad del deporte: nadando se cuenta en metros. */
export function distOf(group: string, km?: number | null): { v: string; u: string } | null {
  if (!km) return null;
  return group === 'Natación' ? { v: nf0.format(Math.round(km * 1000)), u: 'm' } : { v: nf1.format(km), u: 'km' };
}
export const distText = (group: string, km?: number | null) => {
  const d = distOf(group, km);
  return d ? `${d.v} ${d.u}` : null;
};

export function duration(sec?: number | null) {
  if (sec == null) return '–';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}


export const dateShort = (d: Date) => dateFmt(d, { day: 'numeric', month: 'short' }).replace('.', '');
export const dateLong = (d: Date) => dateFmt(d, { weekday: 'long', day: 'numeric', month: 'long' });
export const monthShort = (d: Date) => dateFmt(d, { month: 'short', year: '2-digit' }).replace('.', '');
export const time = (d: Date) => dateFmt(d, { hour: '2-digit', minute: '2-digit' });

export function relative(from: Date, now: Date) {
  const s = Math.max(0, Math.round((now.getTime() - from.getTime()) / 1000));
  if (s < 60) return 'ahora mismo';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

export function signed(v: number, digits = 0) {
  const s = v.toFixed(digits).replace('.', ',');
  return v > 0 ? `+${s}` : s.replace('-', '−');
}
