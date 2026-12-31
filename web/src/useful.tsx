// «¿Te sirve?» y la capa que hace tocable una tarjeta entera.
import { useState } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ThumbDownOutlined from '@mui/icons-material/ThumbDownOutlined';
import ThumbUpOutlined from '@mui/icons-material/ThumbUpOutlined';
import { haptic } from './haptics';
import { track } from './track';

/** Hace que toda una tarjeta (`position: relative`) se pueda pulsar cuando lleva otros botones dentro: un botón no puede contener
 *  otro. Se pone lo primero en la tarjeta; los de dentro van por encima con `ABOVE_COVER`. */
export function Cover({ label, onClick }: { label: string; onClick: () => void }) {
  return <Box component="button" type="button" aria-label={label} onClick={onClick}
    sx={{ position: 'absolute', inset: 0, zIndex: 0, p: 0, border: 0, bgcolor: 'transparent', borderRadius: 'inherit', cursor: 'pointer',
      '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }} />;
}
export const ABOVE_COVER = { position: 'relative', zIndex: 1 } as const;

/** «¿Te sirve?» con 👍/👎 debajo de un texto de la IA. Solo se guarda el voto (un recuento), una vez al día por sitio. */
export function Useful({ id, sx }: { id: string; sx?: object }) {
  const key = `gs-voto-${id}`;
  const today = new Date().toDateString();
  const [done, setDone] = useState(() => { try { return localStorage.getItem(key) === today; } catch { return false; } });
  const [thanks, setThanks] = useState(false);
  if (done && !thanks) return null;
  const vote = (ok: boolean) => {
    track('tap', `${ok ? 'gusta' : 'no-gusta'}/${id}`); haptic('tap'); setDone(true); setThanks(true);
    try { localStorage.setItem(key, today); } catch { /* sin almacenamiento */ }
  };
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary', minHeight: 40, ...sx }}>
      <Typography variant="caption" aria-live="polite">{thanks ? 'Gracias, lo tengo en cuenta.' : '¿Te sirve?'}</Typography>
      {!thanks && ([[true, 'Sí, me sirve', <ThumbUpOutlined />], [false, 'No me sirve', <ThumbDownOutlined />]] as const).map(([ok, label, icon]) => (
        <IconButton key={label} aria-label={label} onClick={(e) => { e.stopPropagation(); vote(ok); }} sx={{ width: 40, height: 40, '& svg': { fontSize: 18 } }}>{icon}</IconButton>
      ))}
    </Stack>
  );
}
