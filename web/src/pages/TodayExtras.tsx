import { useState } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { Blocks, Dots, Figure, Label, Usual } from '../figures';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { isoLocal, mean, toDate, type Alert, type GarminData } from '../data';
import { dateShort, int } from '../format';
import { cols, CATEGORY, useResolvedMode, room } from '../theme';
import { CARD_SX, InfoTip } from '../ui';
// ------------------------------------------------------------------ avisos
const DISMISS_KEY = 'garmin-stats:dismissed';
function readDismissed(): string[] {
  try { return JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]'); } catch { return []; }
}

export function Alerts({ alerts }: { alerts?: Alert[] }) {
  const mode = useResolvedMode();
  const [hidden, setHidden] = useState<string[]>(readDismissed);
  const [open, setOpen] = useState<string | null>(null);
  const shown = (alerts ?? []).filter((a) => !hidden.includes(`${a.id}:${a.date}`));
  if (!shown.length) return null;
  const hide = (a: Alert) => {
    const next = [...hidden, `${a.id}:${a.date}`].slice(-50);
    setHidden(next);
    try { localStorage.setItem(DISMISS_KEY, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
  };
  return (
    <Card sx={{ ...CARD_SX, py: '6px !important', mb: 3 }}>
      {shown.map((a, i) => {
        const on = open === a.id;
        return (
          <Box key={a.id} sx={{ borderTop: i ? '1px solid var(--hair)' : 0 }}>
            <ButtonBase onClick={() => setOpen(on ? null : a.id)} aria-expanded={on} sx={{ width: '100%', minHeight: 56, py: 1.5, gap: 2, justifyContent: 'flex-start', textAlign: 'left', font: 'inherit' }}>
              <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, bgcolor: CATEGORY[a.category]?.[mode] ?? CATEGORY.energy[mode] }} />
              <Typography component="h2" sx={{ flex: 1, minWidth: 0, lineHeight: 1.35, textWrap: 'pretty' }}>{a.title}</Typography>
              <ExpandMoreRounded sx={{ color: 'text.secondary', flexShrink: 0, transition: 'transform .2s', transform: on ? 'rotate(180deg)' : 'none' }} />
            </ButtonBase>
            {on && (
              <Box sx={{ pl: 3, pb: 2 }}>
                <Typography color="textSecondary" sx={{ textWrap: 'pretty' }}>{a.body}</Typography>
                <Button variant="outlined" onClick={() => hide(a)} sx={{ mt: 1.5 }}>Ocultar aviso</Button>
              </Box>
            )}
          </Box>
        );
      })}
    </Card>
  );
}

// ------------------------------------------------------------------ preparación
const READY_COLOR = (s: number, mode: 'light' | 'dark') =>
  s >= 80 ? CATEGORY.activity[mode] : s >= 60 ? CATEGORY.recovery[mode] : s >= 40 ? CATEGORY.stress[mode] : CATEGORY.heart[mode];

const WEEKDAY = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

/** Preparación de hoy: la nota en puntos, qué hacer con ella, las últimas 14 noches y de dónde sale. */
export function ReadinessCard({ data }: { data: GarminData }) {
  const mode = useResolvedMode();
  const r = data.readiness;
  if (!r) return null;
  const fresh = r.date === isoLocal(new Date());
  const color = READY_COLOR(r.score, mode);
  // Una barra por día natural: los días sin reloj se ven como un hueco, no se saltan
  const byDay = new Map(data.days.map((d) => [d.d, d.ready]));
  const last = toDate(r.date);
  const nights = Array.from({ length: 14 }, (_, i) => { const d = new Date(last.getFullYear(), last.getMonth(), last.getDate() - 13 + i); return { d, v: byDay.get(isoLocal(d)) ?? (i === 13 ? r.score : null) }; });
  const usual = mean(nights.slice(0, 13).map((x) => x.v ?? undefined));
  return (
    <Card sx={{ ...CARD_SX, mb: 3 }}>
      <Label component="h2" note={fresh ? 'de 100' : `del ${dateShort(last)}`}>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>Preparación <InfoTip k="readiness" /></Box>
      </Label>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: fresh ? '1fr 1fr' : 'minmax(0, 1fr)' }, columnGap: 6, rowGap: 3, mt: 2.5 }}>
        <Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2.5, rowGap: 1.5 }}>
            <Dots label={fresh ? `${r.score} de 100` : 'Sin dato de hoy'} color={fresh ? undefined : 'text.disabled'}>{fresh ? r.score : '--'}</Dots>
            <Box sx={{ flex: room(150, 12), minWidth: 0 }}>
              {fresh ? <>
                <Typography sx={{ color, lineHeight: 1.3 }}>{r.label}</Typography>
                <Typography color="textSecondary" sx={{ lineHeight: 1.4, textWrap: 'pretty' }}>{r.message}</Typography>
              </> : <>
                <Typography sx={{ lineHeight: 1.3 }}>Falta esta noche</Typography>
                <Typography variant="body2" color="textSecondary" sx={{ mt: 0.25 }}>Abre Garmin Connect para sincronizar el reloj.</Typography>
              </>}
            </Box>
          </Box>
          {usual != null && (
            <Box sx={{ mt: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                <Typography variant="caption" color="textSecondary">Últimos 14 días</Typography>
                <Typography variant="caption" color="textSecondary" component="div"><Usual>tu media, {int(usual)}</Usual></Typography>
              </Box>
              <Blocks height={84} color={color} usual={usual} label={`Preparación de los últimos 14 días. Media: ${int(usual)} de 100.`}
                items={nights.map((x) => ({ value: x.v, label: WEEKDAY[x.d.getDay()], title: `${dateShort(x.d)}: ${x.v ?? 'sin dato'}` }))} />
            </Box>
          )}
        </Box>
        {fresh && (
          <Box sx={{ borderTop: { xs: '1px solid var(--hair)', md: 0 }, pt: { xs: 2.5, md: 0 }, display: 'grid', gap: 2.5, columnGap: 2, gridTemplateColumns: cols(2), alignContent: 'start' }}>
            {r.parts.map((p) => (
              <Box key={p.key} sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="textSecondary">{p.label}</Typography>
                <Figure value={p.score} size={26} sx={{ mt: 0.25 }} />
                <Box aria-hidden sx={{ height: 3, borderRadius: 999, bgcolor: 'var(--block-off)', mt: 0.75, mb: 1 }}>
                  <Box sx={{ width: `${p.score}%`, height: '100%', bgcolor: READY_COLOR(p.score, mode), borderRadius: 999 }} />
                </Box>
                <Typography variant="caption" color="textSecondary" sx={{ display: 'block', lineHeight: 1.35 }}>{p.detail}</Typography>
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </Card>
  );
}
