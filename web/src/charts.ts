import { dateLong, dateShort, monthShort } from './format';
import { toDate } from './data';

type Ctx = { location: string };

const narrow = () => typeof window !== 'undefined' && window.innerWidth < 600;
/** Cada cuántos meses va una etiqueta para que quepan bien, siempre a la misma distancia. */
export const monthStep = (months: number) => [1, 2, 3, 4, 6, 12, 24, 36].find((s) => months / s <= (narrow() ? 5 : 6)) ?? 60;
const monthNo = (d: Date) => d.getFullYear() * 12 + d.getMonth();

/** Primeros de mes repartidos por igual (sin el último si queda pegado al borde: se cortaría). */
function monthTicks(a: Date, b: Date) {
  const step = monthStep(monthNo(b) - monthNo(a));
  const out: Date[] = [];
  for (let m = monthNo(a) + (a.getDate() > 1 ? 1 : 0); m <= monthNo(b); m += step) {
    const d = new Date(Math.floor(m / 12), m % 12, 1);
    if ((b.getTime() - d.getTime()) / (b.getTime() - a.getTime()) > 0.06) out.push(d);
  }
  return out;
}

/** Rangos cortos: cada N días justos, sin etiqueta pegada al borde (salía «1…»). */
function dayTicks(a: Date, b: Date, span: number) {
  const step = [1, 2, 3, 5, 7, 10, 14, 21, 28].find((s) => span / s <= (narrow() ? 4 : 7)) ?? 30;
  const out: Date[] = [];
  for (let i = 0; i <= span * 0.93; i += step) out.push(new Date(Math.max(a.getTime(), new Date(a.getFullYear(), a.getMonth(), a.getDate() + i).getTime())));
  return b > a ? out : [a];
}

/** Eje de tiempo continuo (líneas). */
export function timeAxis(dates: Date[]) {
  const spanDays = dates.length > 1 ? (dates[dates.length - 1].getTime() - dates[0].getTime()) / 864e5 : 0;
  return {
    data: dates,
    scaleType: 'time' as const,
    disableLine: true,
    disableTicks: true,
    ...(dates.length > 1 ? { tickInterval: (spanDays > 120 ? monthTicks : dayTicks)(dates[0], dates[dates.length - 1], spanDays) } : {}),
    valueFormatter: (v: Date, ctx: Ctx) =>
      ctx.location === 'tick' ? (spanDays > 120 ? monthShort(v) : dateShort(v)) : dateLong(v),
  };
}

/** Eje de categorías por fecha (barras), mostrando solo algunas etiquetas. */
export function bandAxis(isoDates: string[], opts: { weekly?: boolean } = {}) {
  const n = isoDates.length;
  const step = Math.max(1, Math.ceil(n / (narrow() ? 4 : 7)));
  const spanDays = n > 1 ? (toDate(isoDates[n - 1]).getTime() - toDate(isoDates[0]).getTime()) / 864e5 : 0;
  // Más de 4 meses: etiqueta en la primera barra de cada mes (o cada 2, 3…), a distancias iguales
  const months = spanDays > 120;
  const labeled = new Set<number>();
  if (months) {
    const no = isoDates.map((x) => monthNo(toDate(x)));
    const firsts = no.map((_, i) => i).filter((i) => (i ? no[i] !== no[i - 1] : toDate(isoDates[0]).getDate() <= 7));
    const every = monthStep(no[n - 1] - no[0]);
    firsts.forEach((i) => { if ((no[i] - no[firsts[0]]) % every === 0 && (n - 1 - i) / n > 0.03) labeled.add(i); });
  }
  return {
    data: isoDates,
    scaleType: 'band' as const,
    disableLine: true,
    disableTicks: true,
    categoryGapRatio: n > 60 ? 0.15 : 0.3,
    tickLabelInterval: (_: unknown, i: number) => (months ? labeled.has(i) : i % step === 0),
    valueFormatter: (v: string, ctx: Ctx) => {
      const d = toDate(v);
      if (ctx.location === 'tick') return months ? monthShort(d) : dateShort(d);
      return opts.weekly ? `Semana del ${dateShort(d)}` : dateLong(d);
    },
  };
}

const axisNumber = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2, useGrouping: true });
/** Eje vertical limpio, con los números en español (6.000 y 1,5). */
export const yClean = { disableLine: true, disableTicks: true, width: 40, valueFormatter: (v: number) => axisNumber.format(v) };
