import { useState } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { Ring } from '../miniCharts';
import CloseRounded from '@mui/icons-material/CloseRounded';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import { isoLocal, toDate, type Alert, type GarminData } from '../data';
import { dateShort } from '../format';
import { cols, CATEGORY, useResolvedMode, room } from '../theme';
import { CARD_SX, IconBubble, InfoTip } from '../ui';
// ------------------------------------------------------------------ avisos
const DISMISS_KEY = 'garmin-stats:dismissed';
function readDismissed(): string[] {
  try { return JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]'); } catch { return []; }
}

export function Alerts({ alerts }: { alerts?: Alert[] }) {
  const mode = useResolvedMode();
  const [hidden, setHidden] = useState<string[]>(readDismissed);
  const shown = (alerts ?? []).filter((a) => !hidden.includes(`${a.id}:${a.date}`));
  if (!shown.length) return null;
  const hide = (a: Alert) => {
    const next = [...hidden, `${a.id}:${a.date}`].slice(-50);
    setHidden(next);
    try { localStorage.setItem(DISMISS_KEY, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
  };
  return (
    <Stack spacing={1.5} sx={{ mb: 3 }}>
      {shown.map((a) => {
        const color = CATEGORY[a.category]?.[mode] ?? CATEGORY.energy[mode];
        return (
          <Card key={a.id} sx={{ ...CARD_SX, py: 2, display: 'flex', gap: 2, alignItems: 'flex-start',
            bgcolor: `color-mix(in srgb, ${color} 6%, var(--mui-palette-background-paper))`, borderColor: alpha(color, 0.25) }}>
            <IconBubble color={color} size={36}><InfoOutlined /></IconBubble>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Typography variant="subtitle1">{a.title}</Typography>
                <IconButton size="small" aria-label="Ocultar aviso" onClick={() => hide(a)} sx={{ mt: '-3px', mr: '-5px !important' }}><CloseRounded fontSize="small" /></IconButton>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{a.body}</Typography>
            </Box>
          </Card>
        );
      })}
    </Stack>
  );
}

// ------------------------------------------------------------------ preparación
const READY_COLOR = (s: number, mode: 'light' | 'dark') =>
  s >= 80 ? CATEGORY.activity[mode] : s >= 60 ? CATEGORY.recovery[mode] : s >= 40 ? CATEGORY.stress[mode] : CATEGORY.heart[mode];

export function ReadinessCard({ data }: { data: GarminData }) {
  const mode = useResolvedMode();
  const r = data.readiness;
  if (!r) return null;
  const color = READY_COLOR(r.score, mode);
  const today = isoLocal(new Date());
  if (r.date !== today) {
    return (
      <Card sx={{ ...CARD_SX, mb: 2, display: 'flex', gap: 2, alignItems: 'center' }}>
        <Box sx={{ width: 64, height: 64, borderRadius: '50%', border: '6px solid', borderColor: 'divider', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <Typography sx={{ fontSize: 20, fontWeight: 500, color: 'text.secondary' }}>—</Typography>
        </Box>
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="overline" color="text.secondary">Preparación</Typography>
            <InfoTip k="readiness" />
          </Stack>
          <Typography sx={{ fontWeight: 500 }}>Aún no hay datos de esta noche</Typography>
          <Typography variant="body2" color="text.secondary">Sincroniza el reloj con la app de Garmin y pulsa actualizar. Si no, se calcula solo: los datos llegan cada dos horas durante el día.</Typography>
        </Box>
      </Card>
    );
  }
  return (
    <Card sx={{ ...CARD_SX, mb: 2 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 2, md: 5 }} sx={{ alignItems: { md: 'center' } }}>
        <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: { xs: 'wrap', md: 'nowrap' } }}>
          <Box sx={{ position: 'relative', width: 150, height: 150, flexShrink: 0 }}>
            <Ring size={150} value={r.score} max={100} color={color} track={alpha(color, 0.16)} />
            <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center' }}>
              <Typography sx={{ fontSize: 36, fontWeight: 500, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{r.score}</Typography>
              <Typography variant="caption" color="text.secondary">de 100</Typography>
            </Box>
          </Box>
          {/* Con la letra muy grande, el texto baja debajo del anillo */}
          <Box sx={{ flex: { xs: room(100, 14), md: 'initial' }, minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="overline" color="text.secondary">Preparación</Typography>
              <InfoTip k="readiness" />
            </Stack>
            <Typography sx={{ fontSize: 'calc(min(28px, 7.2vw) + (1rem - 16px))', fontWeight: 500, color, lineHeight: 1.2 }}>{r.label}</Typography>
            <Typography sx={{ mt: 0.5, maxWidth: 340 }}>{r.message}</Typography>
            {r.date !== today && <Typography variant="caption" color="text.secondary">Con datos del {dateShort(toDate(r.date))}</Typography>}
          </Box>
        </Stack>
        <Box sx={{ flex: 1, display: 'grid', gap: { xs: 1.5, sm: 2 }, columnGap: { xs: 2, sm: 3 }, gridTemplateColumns: cols(2) }}>
          {r.parts.map((p) => {
            const c = READY_COLOR(p.score, mode);
            return (
              <Box key={p.key}>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>{p.label}</Typography>
                  <Typography variant="body2" color="text.secondary">{p.score}</Typography>
                </Stack>
                <Box sx={{ height: 6, borderRadius: 999, bgcolor: alpha(c, 0.16), my: 1, overflow: 'hidden' }}>
                  <Box sx={{ width: `${p.score}%`, height: '100%', bgcolor: c, borderRadius: 999 }} />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.35 }}>{p.detail}</Typography>
              </Box>
            );
          })}
        </Box>
      </Stack>
    </Card>
  );
}
