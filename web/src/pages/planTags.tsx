// Etiquetas del plan: el tiempo que hará y si la sesión cabe en el tiempo que tienes.
import Box from '@mui/material/Box';
import { Tip as Tooltip } from '../later';
import { alpha } from '@mui/material/styles';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { type WeatherDay } from '../data';
import { R } from '../theme';
import { WeatherIcon } from './weather';

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30", null → "Libre", 0 → "Nada". */
export function minLabel(m: number | null | undefined): string {
  if (m == null) return 'Libre';
  if (m === 0) return 'Nada';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}

/** Versión corta para las casillas estrechas del móvil: "45m", "1h30", "2h". */
export function minShort(m: number | null | undefined): string {
  if (m == null || m === 0) return minLabel(m);
  return minLabel(m).replace(' min', 'm').replace(/ /g, '');
}

// ------------------------------------------------------------------ iconos y chapitas del tiempo
/** "☀ 24° · 30 %" en una línea, con el texto completo al pasar por encima. */
export function WeatherBadge({ d, compact }: { d?: WeatherDay; compact?: boolean }) {
  if (!d) return null;
  const rain = d.rainProb != null && d.rainProb >= 20 ? `${d.rainProb} %` : null;
  const title = [d.text, `${d.tmin ?? '–'}-${d.tmax ?? '–'} °C`, d.rainProb != null ? `lluvia ${d.rainProb} %` : null,
    d.windMax != null ? `viento ${d.windMax} km/h` : null, d.windows?.[0] ? `mejor franja ${d.windows[0].from}-${d.windows[0].to}` : null]
    .filter(Boolean).join(' · ');
  return (
    <Tooltip title={title}>
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: compact ? 12 : 13, color: 'text.secondary', whiteSpace: 'nowrap', fontWeight: 400 }}>
        <WeatherIcon code={d.code} size={compact ? 15 : 17} />
        {d.tmax != null && <span>{d.tmax}°</span>}
        {rain && !compact && <span>· {rain}</span>}
      </Box>
    </Tooltip>
  );
}

/** Chapita "Tienes 45 min" o aviso "No cabe: 80 de 45 min". */
export function TimeTag({ avail, warn }: { avail?: number | null; warn?: { avail: number; planned: number } | null }) {
  if (warn) {
    return (
      <Tooltip title="La sesión pasa de tu tiempo de ese día. Reajusta el plan con tu tiempo o cambia el día.">
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'flex-start', gap: 0.5, px: 1, py: 0.25, borderRadius: R.control, fontSize: 13, fontWeight: 400,
          lineHeight: 1.3, color: 'warning.main', bgcolor: (t) => alpha(t.palette.warning.main, 0.12), maxWidth: '100%' }}>
          <WarningAmberRounded sx={{ fontSize: 14, mt: '1px', flexShrink: 0 }} />
          {/* sin cortar "62 de 60 min" por la mitad: si no cabe, baja entero a la línea siguiente */}
          <span>{warn.avail === 0 ? 'Día sin tiempo' : 'No cabe:'}{' '}
            <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{warn.avail === 0 ? `(${warn.planned} min)` : `${warn.planned} de ${warn.avail} min`}</Box></span>
        </Box>
      </Tooltip>
    );
  }
  if (avail === undefined) return null;
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 13, color: 'text.secondary', whiteSpace: 'nowrap' }}>
      <ScheduleRounded sx={{ fontSize: 14 }} />{avail == null ? 'Libre' : avail === 0 ? 'Sin tiempo' : minLabel(avail)}
    </Box>
  );
}
