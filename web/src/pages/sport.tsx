import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import DirectionsRun from '@mui/icons-material/DirectionsRun';
import DirectionsBike from '@mui/icons-material/DirectionsBike';
import Pool from '@mui/icons-material/Pool';
import FitnessCenter from '@mui/icons-material/FitnessCenter';
import DirectionsWalk from '@mui/icons-material/DirectionsWalk';
import Treadmill from '@mui/icons-material/DirectionsRunOutlined';
import EmojiEvents from '@mui/icons-material/EmojiEvents';
import SportsGymnastics from '@mui/icons-material/SportsGymnastics';
import type { Activity } from '../data';
import { dateShort, distText, duration, speedText } from '../format';
import { SPORTS, useCat, useResolvedMode } from '../theme';
import { IconBubble, press } from '../ui';

export function SportIcon({ group }: { group: string }) {
  switch (group) {
    case 'Correr': return <DirectionsRun />;
    case 'Cinta': return <Treadmill />;
    case 'Bici': return <DirectionsBike />;
    case 'Natación': return <Pool />;
    case 'Triatlón': return <EmojiEvents />;
    case 'Fuerza': return <FitnessCenter />;
    case 'Caminar': return <DirectionsWalk />;
    default: return <SportsGymnastics />;
  }
}

/** Fila de una actividad en una lista: icono del deporte, nombre, datos en gris y fecha. */
export function ActivityRow({ a, first, onOpen }: { a: Activity; first: boolean; onOpen: () => void }) {
  const mode = useResolvedMode();
  const cat = useCat();
  return (
    <Stack direction="row" spacing={1.5} {...press(onOpen)}
      sx={{ alignItems: 'center', py: 1.5, cursor: 'pointer', borderTop: first ? 0 : 1, borderColor: 'divider', minWidth: 0 }}>
      <IconBubble color={SPORTS[a.group]?.[mode] ?? cat('training')} size={36}><SportIcon group={a.group} /></IconBubble>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ lineHeight: 1.35 }}>{a.name ?? a.group}</Typography>
        <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>
          {[distText(a.group, a.km), duration((a.min ?? 0) * 60), speedText(a), a.np ? `${a.np} W` : null, a.hr ? `${a.hr} lpm` : null].filter(Boolean).join(' · ')}
        </Typography>
      </Box>
      <Typography variant="caption" color="textSecondary" sx={{ whiteSpace: 'nowrap' }}>{dateShort(new Date(a.start))}</Typography>
    </Stack>
  );
}
