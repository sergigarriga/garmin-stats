// Piezas comunes de Ritmos (carrera, natación, bici y triatlón).
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { useResolvedMode } from '../theme';

export const online = window.location.protocol.startsWith('http');
export const DIALOG = { paper: { sx: { borderRadius: '28px', m: 2, width: 'calc(100% - 32px)', maxWidth: 440 } } };

/** Una zona: su número en un círculo de color, el nombre (y para qué sirve) y su rango. */
export function ZoneRow({ n, color, name, sub, value, unit, end }: { n: number; color: string; name: string; sub?: string; value: string; unit: string; end?: ReactNode }) {
  const mode = useResolvedMode();
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', p: 1, pl: 1.25, borderRadius: '12px', bgcolor: alpha(color, mode === 'dark' ? 0.14 : 0.08) }}>
      <Box sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: color, color: mode === 'dark' ? '#1F1F1F' : '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>Z{n}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: { xs: 14, sm: 16 }, lineHeight: 1.25 }}>{name}</Typography>
        {sub && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>{sub}</Typography>}
      </Box>
      <Typography sx={{ fontWeight: 600, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{value}<Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> {unit}</Box></Typography>
      {end}
    </Stack>
  );
}
