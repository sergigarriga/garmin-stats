// Anillo y línea pequeña dibujados con SVG. Son las dos gráficas de la pantalla de inicio: hechas a mano pesan 2 kB y así
// la librería de gráficas (100 kB comprimida) solo se descarga en las pantallas que tienen gráficas de verdad.

/** Anillo de progreso que empieza arriba. `thick` = grosor respecto al radio (0,2 = el 20 %). */
export function Ring({ size, value, max, color, track, thick = 0.2 }: {
  size: number; value: number; max: number; color: string; track: string; thick?: number;
}) {
  const w = (size / 2) * thick, r = size / 2 - w / 2, len = 2 * Math.PI * r;
  const p = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  // Las puntas redondas sobresalen medio grosor por cada lado: se descuentan para que el arco mida justo lo que toca.
  const arc = p >= 1 ? len : Math.max(0.01, p * len - w);
  const start = p >= 1 ? -90 : -90 + ((w / 2) / r) * (180 / Math.PI);
  const c = { cx: size / 2, cy: size / 2, r, fill: 'none', strokeWidth: w };
  return (
    <svg width={size} height={size} aria-hidden="true" style={{ display: 'block' }}>
      <circle {...c} stroke={track} />
      {p > 0 && <circle {...c} stroke={color} strokeLinecap="round" transform={`rotate(${start} ${size / 2} ${size / 2})`}
        style={{ strokeDasharray: `${arc} ${len}`, transition: 'stroke-dasharray .55s cubic-bezier(.22, 1, .36, 1), stroke .3s ease' }} />}
    </svg>
  );
}

/** Curva suave que pasa por todos los puntos sin inventarse picos (interpolación monótona, separación 1 entre puntos). */
export function smoothPath(ys: number[]): string {
  const n = ys.length;
  const d = ys.slice(1).map((y, i) => y - ys[i]);
  const m = ys.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : Math.sign(d[i]) * Math.min(Math.abs(d[i - 1] + d[i]) / 2, 3 * Math.abs(d[i - 1]), 3 * Math.abs(d[i]));
  });
  const f = (v: number) => +v.toFixed(3);
  return `M0,${f(ys[0])}` + d.map((_, i) => `C${f(i + 1 / 3)},${f(ys[i] + m[i] / 3)} ${f(i + 2 / 3)},${f(ys[i + 1] - m[i + 1] / 3)} ${i + 1},${f(ys[i + 1])}`).join('');
}

/** Línea pequeña de tendencia (tarjetas de métrica). Ocupa todo el ancho que tenga. */
export function Spark({ data, color, height = 40 }: { data: number[]; color: string; height?: number }) {
  if (data.length < 2) return null;
  const lo = Math.min(...data), hi = Math.max(...data);
  const ys = data.map((v) => (hi === lo ? 0.5 : (hi - v) / (hi - lo)));
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${data.length - 1} 1`} preserveAspectRatio="none" aria-hidden="true"
      style={{ display: 'block', overflow: 'visible', padding: '6px 4px', boxSizing: 'border-box' }}>
      <path d={smoothPath(ys)} fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
