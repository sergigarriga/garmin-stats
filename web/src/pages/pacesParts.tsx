// Piezas comunes de Ritmos (carrera, natación, bici y triatlón).
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { R, fs, room } from '../theme';
import { Figure } from '../figures';

export const online = window.location.protocol.startsWith('http');
export const DIALOG = { paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)', maxWidth: 440 } } };

/** Una zona: punto de color, número, nombre (y para qué sirve) y su rango en cifra fina. Van en una lista con filos. */
export function ZoneRow({ n, color, name, sub, value, unit, end }: { n: number; color: string; name: string; sub?: string; value: string; unit: string; end?: ReactNode }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.5, py: 1.5, '& + &': { borderTop: '1px solid var(--hair)' } }}>
      <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
      <Typography variant="body2" color="textSecondary" sx={{ width: fs(20), flexShrink: 0 }}>Z{n}</Typography>
      <Box sx={{ flex: room(56, 6), minWidth: 'min-content' }}>
        <Typography sx={{ lineHeight: 1.25 }}>{name}</Typography>
        {sub && <Typography variant="caption" color="textSecondary" sx={{ display: 'block', lineHeight: 1.3 }}>{sub}</Typography>}
      </Box>
      <Figure value={value} unit={unit} size={18} sx={{ ml: 'auto', whiteSpace: 'nowrap' }} />
      {end}
    </Stack>
  );
}
