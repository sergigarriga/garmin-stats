// Piezas comunes de Ritmos (carrera, natación, bici y triatlón).
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { R, useResolvedMode, textOn, fs, room } from '../theme';

export const online = window.location.protocol.startsWith('http');
export const DIALOG = { paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)', maxWidth: 440 } } };

/** Una zona: su número en un cuadro de color, el nombre (y para qué sirve) y su rango. */
export function ZoneRow({ n, color, name, sub, value, unit, end }: { n: number; color: string; name: string; sub?: string; value: string; unit: string; end?: ReactNode }) {
  const mode = useResolvedMode();
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5, p: 1, pr: 1.5, borderRadius: R.box, bgcolor: alpha(color, mode === 'dark' ? 0.14 : 0.08) }}>
      <Box sx={{ width: fs(32), height: fs(32), borderRadius: '8px', bgcolor: color, color: textOn(color), display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: 13, flexShrink: 0 }}>Z{n}</Box>
      <Box sx={{ flex: room(56, 6), minWidth: 0 }}>
        <Typography sx={{ fontSize: { xs: 14, sm: 16 }, lineHeight: 1.25 }}>{name}</Typography>
        {sub && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>{sub}</Typography>}
      </Box>
      <Typography sx={{ ml: 'auto', fontWeight: 600, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{value}<Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> {unit}</Box></Typography>
      {end}
    </Stack>
  );
}
