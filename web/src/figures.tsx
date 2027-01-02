// Las cifras de la app: la principal de cada pantalla hecha de puntos, las demás en letra, y las barras de bloques.
// Todo es SVG y CSS a mano: «Hoy» las usa y no debe bajar la librería de gráficas.
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { DISPLAY, cols, fs } from './theme';

// Cada cifra en una rejilla de 5 × 7 puntos (los signos, más estrechos).
const GLYPH: Record<string, string> = {
  0: '.###./#...#/#...#/#...#/#...#/#...#/.###.', 1: '.#./##./.#./.#./.#./.#./###', 2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '.###./#...#/....#/..##./....#/#...#/.###.', 4: '...#./..##./.#.#./#..#./#####/...#./...#.', 5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '.###./#..../#..../####./#...#/#...#/.###.', 7: '#####/....#/...#./...#./..#../..#../..#..', 8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/....#/.###.', ':': '././#/./#/./.', '.': '././././././#', ',': './././././#/#', '-': '.../.../.../###/.../.../...',
  '+': '.../.../.#./###/.#./.../...', '/': '...#/...#/..#./..#./.#../#.../#...', ' ': '././././././.',
};
GLYPH['–'] = GLYPH['—'] = GLYPH['−'] = GLYPH['-'];

/** Cifra hecha de puntos: una por pantalla, la que más importa. `size`: alto en px (crece con la letra del móvil). */
export function Dots({ children, size = 76, color, label }: { children: string | number; size?: number; color?: string; label?: string }) {
  const text = String(children);
  let x = 0, d = '';
  for (const ch of text) {
    const rows = (GLYPH[ch] ?? GLYPH['-']).split('/');
    rows.forEach((r, y) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') d += `M${x + i} ${y}h0`; });
    x += rows[0].length + 1;
  }
  const w = x - 1.15;  // de centro a centro, más medio punto por cada lado
  return (
    <Box component="span" role="img" aria-label={label ?? text} data-dots sx={{ display: 'inline-block', flexShrink: 1, minWidth: 0, maxWidth: '100%', lineHeight: 0, color: color ?? 'text.primary' }}>
      <Box component="svg" viewBox={`-.43 -.43 ${w.toFixed(2)} 6.86`} sx={{ display: 'block', overflow: 'visible', width: `calc(${fs(size)} * ${(w / 6.86).toFixed(3)})`, maxWidth: '100%', height: 'auto' }}>
        <path d={d} fill="none" stroke="currentColor" strokeWidth={0.8} strokeLinecap="round" />
      </Box>
    </Box>
  );
}

/** Peso y espaciado de las cifras grandes. */
export const DIGITS = { fontWeight: DISPLAY, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' } as const;

/** Rótulo pequeño en mayúsculas espaciadas; `note`, a su derecha. */
export function Label({ children, note, component = 'p', sx }: { children: ReactNode; note?: ReactNode; component?: 'p' | 'h2' | 'h3' | 'span'; sx?: object }) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 2, rowGap: 0.5, ...sx }}>
      <Typography variant="overline" component={component} color="textSecondary">{children}</Typography>
      {note && <Typography variant="body2" color="textSecondary" component="span">{note}</Typography>}
    </Box>
  );
}

/** La cifra de la pantalla (en puntos) con su explicación al pie, y otra a la derecha si hace falta. */
export function Hero({ value, note, size, color, label, sx, children }: {
  value: string | number; note?: ReactNode; size?: number; color?: string; label?: string; sx?: object; children?: ReactNode;
}) {
  const n = String(value).length;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 2, rowGap: 1.5, ...sx }}>
      <Dots size={size ?? (n > 4 ? 60 : n > 3 ? 76 : 92)} color={color} label={label}>{value}</Dots>
      {note && <Typography variant="body2" color="textSecondary" component="div" sx={{ flex: '1 1 96px', minWidth: 0, maxWidth: 420, lineHeight: 1.4, mb: '-3px', textWrap: 'pretty' }}>{note}</Typography>}
      {children}
    </Box>
  );
}

export const TONE = { good: 'var(--good)', watch: 'var(--watch)' } as const;
export interface Stat { label: ReactNode; value: ReactNode; unit?: string; note?: ReactNode; tone?: 'good' | 'watch' | 'neutral'; extra?: ReactNode }

/** Cifra con su unidad pequeña al pie. */
export function Figure({ value, unit, size = 26, sx }: { value: ReactNode; unit?: string; size?: number; sx?: object }) {
  return (
    <Typography component="div" sx={{ ...DIGITS, fontSize: size, lineHeight: 1.15, ...sx }}>
      {value}{unit && <><wbr /><Box component="span" sx={{ fontSize: size >= 36 ? 16 : 13, fontWeight: 400, letterSpacing: 0, color: 'text.secondary', ml: 0.5 }}>{unit}</Box></>}
    </Typography>
  );
}

/** Fila de cifras sin cajas: rótulo, cifra y una nota corta. `n`: cuántas por fila en el móvil. */
export function Stats({ items, n, wide, size, sx }: { items: (Stat | null | undefined | false)[]; n?: number; wide?: number; size?: number; sx?: object }) {
  const list = items.filter((x): x is Stat => !!x);
  if (!list.length) return null;
  return (
    <Box sx={{ display: 'grid', columnGap: 2, rowGap: 3, gridTemplateColumns: { xs: cols(n ?? list.length), sm: cols(wide ?? list.length) }, ...sx }}>
      {list.map((s, i) => (
        // Dos pisos comunes a toda la fila: si un rótulo ocupa dos líneas, las cifras siguen a la misma altura
        <Box key={i} sx={{ minWidth: 0, display: 'grid', gridRow: 'span 2', gridTemplateRows: 'subgrid', gridTemplateColumns: 'minmax(0, 1fr)', rowGap: 0.75 }}>
          <Typography variant="body2" color="textSecondary" component="div" sx={{ lineHeight: 1.3, alignSelf: 'end' }}>{s.label}</Typography>
          <div>
            <Figure value={s.value} unit={s.unit} size={size} />
            {s.note && <Typography variant="caption" component="div" sx={{ display: 'block', mt: 0.5, lineHeight: 1.35, color: s.tone && s.tone !== 'neutral' ? TONE[s.tone] : 'text.secondary' }}>{s.note}</Typography>}
            {s.extra}
          </div>
        </Box>
      ))}
    </Box>
  );
}

/** Barras de bloques: una por día, la última encendida y las demás apagadas. Sin ejes: la escala la dan la media y el rótulo. */
export function Blocks({ items, color, height = 76, usual, label }: {
  items: { value?: number | null; label?: string; title?: string }[]; color: string; height?: number; usual?: number | null; label: string;
}) {
  const max = Math.max(1, usual ?? 0, ...items.map((x) => x.value ?? 0));
  const many = items.length > 10;
  return (
    <Box role="img" aria-label={label}>
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: many ? '5px' : '7px', height }}>
        {items.map((x, i) => (
          <Box key={i} title={x.title} sx={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end', borderRadius: many ? '3px' : '5px', bgcolor: many ? 'transparent' : 'var(--block-off)' }}>
            <Box className="gs-grow" sx={{ width: '100%', height: x.value == null ? 2 : `${Math.max(4, (x.value / max) * 100)}%`, borderRadius: 'inherit',
              bgcolor: i === items.length - 1 ? color : `color-mix(in srgb, ${color} 42%, transparent)`, animationDelay: `${i * 18}ms` }} />
          </Box>
        ))}
        {usual != null && usual > 0 && <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: `${(usual / max) * 100}%`, height: '2px', opacity: 0.55,
          backgroundImage: 'radial-gradient(circle at 1px 1px, var(--mui-palette-text-primary) 1px, transparent 1.2px)', backgroundSize: '6px 2px' }} />}
      </Box>
      {items.some((x) => x.label) && (
        <Box sx={{ display: 'flex', gap: many ? '5px' : '7px', mt: 1 }}>
          {items.map((x, i) => <Box key={i} component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: '12px', lineHeight: 1.2, color: i === items.length - 1 ? 'text.primary' : 'text.secondary' }}>{x.label}</Box>)}
        </Box>
      )}
    </Box>
  );
}

/** «············ tu media, 64»: la leyenda de la línea de puntos. */
export const Usual = ({ children }: { children: ReactNode }) => (
  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
    <Box component="span" aria-hidden sx={{ width: 22, height: '2px', opacity: 0.7, backgroundImage: 'radial-gradient(circle at 1px 1px, var(--mui-palette-text-primary) 1px, transparent 1.2px)', backgroundSize: '6px 2px' }} />
    {children}
  </Box>
);
