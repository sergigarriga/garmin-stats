// Mensaje de bienvenida con IA al abrir la app: cómo vas hoy, lo que has hecho y una valoración.
// Una vez por franja del día (mañana / tarde / noche) y cuando hay algo nuevo; el menú lo vuelve a abrir siempre.
// Si el coach tiene algo que preguntar (src/garmin_stats/checkin.py), en su lugar se abre el chat con la pregunta ya escrita.
import { startTransition, useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import WbSunnyRounded from '@mui/icons-material/WbSunnyRounded';
import { call } from './api';
import { isoLocal, sessionToday, type GarminData } from './data';
import { hm, int } from './format';
import { DISPLAY, R, useCat } from './theme';

import { Useful } from './useful';

export interface BriefText {
  tone: 'positive' | 'neutral' | 'attention';
  title: string;
  body: string;
  next_step: string;
  slot: 'morning' | 'afternoon' | 'evening';
  at?: string;
  local?: boolean;
}
/** La pregunta con la que el coach abre el chat, con respuestas para contestar de un toque. */
export interface Opener { id: string; text: string; replies: string[] }
interface BriefResp { brief: BriefText | null; key?: string | null; cached?: boolean; checkin?: Opener }

const STORE = 'gs-brief';
const GREETING = { morning: 'Buenos días', afternoon: 'Buenas tardes', evening: 'Buenas noches' } as const;
const seen = (): { key?: string; at?: number } => { try { return JSON.parse(localStorage.getItem(STORE) ?? '{}'); } catch { return {}; } };
const markSeen = (key: string | null | undefined) => { try { localStorage.setItem(STORE, JSON.stringify({ key, at: Date.now() })); } catch { /* sin almacenamiento */ } };

function slotNow(): 'morning' | 'afternoon' | 'evening' {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 20 ? 'afternoon' : 'evening';
}

/** Resumen de respaldo inmediato cuando aún no hay datos o el servicio de IA no está disponible. */
function fallbackBrief(data: GarminData | undefined, hasData: boolean): BriefText {
  const slot = slotNow();
  if (!hasData || !data || (!data.days.length && !data.activities.length)) {
    return {
      tone: 'neutral',
      slot,
      local: true,
      title: 'Aún no hay datos de hoy',
      body: 'En cuanto sincronices tus datos de Garmin o Google Health verás aquí cada día cómo llegas, lo que llevas hecho y una recomendación para el resto del día.',
      next_step: 'Conecta o sincroniza tu reloj para activar tu resumen diario.',
    };
  }
  const todayIso = isoLocal(new Date());
  const row = data.days.find((d) => d.d === todayIso) ?? data.days[data.days.length - 1];
  const r = data.readiness?.date === todayIso ? data.readiness : null;
  const session = sessionToday(data.coach)?.session;
  const parts: string[] = [];
  if (r) parts.push(`Tu preparación de hoy es de ${r.score}/100 (${r.label.toLowerCase()}).`);
  if (row?.sleepH != null) parts.push(`Último sueño registrado: ${hm(row.sleepH)}${row.sleepScore != null ? ` (puntuación ${row.sleepScore})` : ''}.`);
  if (row?.steps != null && row.d === todayIso) parts.push(`Llevas ${int(row.steps)} pasos hoy.`);
  if (!parts.length) parts.push('Tus datos están listos, aunque el resumen redactado por IA no está disponible en este momento.');
  return {
    tone: r ? (r.score >= 70 ? 'positive' : r.score < 45 ? 'attention' : 'neutral') : 'neutral',
    slot,
    local: true,
    title: r ? `Preparación: ${r.label}` : 'Tu resumen de hoy',
    body: parts.join(' '),
    next_step: session
      ? `Hoy en tu plan: ${session.title}${session.distance_km ? ` · ${session.distance_km} km` : ''}.`
      : 'Revisa los detalles de tu sueño, pulso y actividad en «Tu día».',
  };
}

/** Una idea por línea: se lee de un vistazo mejor que un párrafo seguido. */
const sentences = (t: string) => t.replace(/([.!?…])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«])/g, '$1\n').split('\n');

/** Solo sale solo en «Hoy»: si has abierto otra página a propósito, no la tapa y espera a que vuelvas. */
const atHome = () => ['', '#', '#hoy'].includes(window.location.hash);
const home = () => new Promise<void>((ok) => {
  if (atHome()) { ok(); return; }
  const on = () => { if (atHome()) { window.removeEventListener('hashchange', on); ok(); } };
  window.addEventListener('hashchange', on);
});

export function DailyBrief({ name, ready, hasData, entitled, data, go }: {
  name?: string; ready: boolean; hasData: boolean; entitled: boolean; data?: GarminData; go: (page: string) => void;
}) {
  const cat = useCat();
  const [brief, setBrief] = useState<BriefResp | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Al abrir la app: se pide (la API devuelve el de esta franja o lo genera) y se enseña si es nuevo para este móvil.
  useEffect(() => {
    if (!ready) return;
    let dead = false, last = 0;
    const clear = async () => {  // en Hoy y sin otra ventana abierta
      await home();
      for (let i = 0; i < 20 && document.documentElement.dataset.modal === '1'; i++) await new Promise((ok) => setTimeout(ok, 1500));
      return !dead && atHome();
    };
    const look = () => {
      last = Date.now();
      const s = seen();
      if (s.at && last - s.at < 45 * 60_000) return; // acaba de verlo: no se repite al volver enseguida
      call<BriefResp>('./api/brief', {}).then(async (r) => {
        if (dead) return;
        if (r.checkin) {
          await home();
          if (dead || document.documentElement.dataset.modal === '1') return;  // ya hay otra ventana: la pregunta espera a la próxima visita
          window.dispatchEvent(new CustomEvent('open-chat', { detail: r.checkin }));
          markSeen(s.key);  // una sola ventana por visita: el resumen espera a la siguiente
          call('./api/checkin/seen', { id: r.checkin.id }).catch(() => { /* la próxima vez */ });
          return;
        }
        if (!r.brief) return;
        setBrief(r);
        if (r.key && r.key === s.key) return;
        if (await clear()) { startTransition(() => setOpen(true)); markSeen(r.key); }
      }).catch(() => { /* sin mensaje esta vez */ });
    };
    look();
    // En el móvil la app puede seguir abierta de ayer: al volver horas después (o al tocar un aviso) se mira otra vez
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - last > 3 * 3600_000) look(); };
    document.addEventListener('visibilitychange', back);
    return () => { dead = true; document.removeEventListener('visibilitychange', back); };
  }, [ready]);

  // Desde el menú: abre siempre (con spinner breve y respaldo local si aún no hay datos o la IA no responde).
  const reopen = useCallback(async () => {
    if (!entitled) {
      window.dispatchEvent(new CustomEvent('open-plan', { detail: 'El resumen diario con IA está incluido en Runch Plus.' }));
      return;
    }
    if (brief?.brief && !brief.brief.local) { setOpen(true); return; }
    setOpen(true);
    if (!hasData) {
      setBrief({ brief: fallbackBrief(data, false) });
      return;
    }
    setLoading(true);
    try {
      const r = await call<BriefResp>('./api/brief', { menu: true });
      if (r.brief) {
        setBrief(r);
        markSeen(r.key);
      } else {
        setBrief({ brief: fallbackBrief(data, hasData) });
      }
    } catch {
      setBrief({ brief: fallbackBrief(data, hasData) });
    } finally {
      setLoading(false);
    }
  }, [brief, data, entitled, hasData]);

  useEffect(() => { window.addEventListener('open-brief', reopen); return () => window.removeEventListener('open-brief', reopen); }, [reopen]);

  if (!open && !brief?.brief) return null;
  const b = brief?.brief ?? fallbackBrief(data, hasData);
  const color = b.tone === 'attention' ? cat('stress') : b.tone === 'positive' ? cat('activity') : cat('energy');
  const first = (name ?? '').trim().split(/\s+/)[0];
  const Icon = b.tone === 'attention' ? ErrorOutlineRounded : b.tone === 'positive' ? CheckCircleRounded : WbSunnyRounded;

  return (
    <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="brief-title" slotProps={{ paper: { sx: { borderRadius: R.dialog, m: 2, width: 'calc(100% - 32px)', maxWidth: 460, p: 'var(--edge)' } } }}>
      {loading ? (
        <Stack spacing={2} sx={{ py: 4, alignItems: 'center' }}>
          <CircularProgress size={28} />
          <Typography id="brief-title" variant="body2" color="textSecondary">Preparando tu resumen de hoy…</Typography>
        </Stack>
      ) : (
        <Stack spacing={2}>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="overline" color="textSecondary" component="p" sx={{ flex: 1 }}>{GREETING[b.slot]}{first ? `, ${first}` : ''}</Typography>
              <Box aria-hidden sx={{ display: 'flex', color, '& svg': { fontSize: '22px' } }}><Icon /></Box>
            </Box>
            <Typography id="brief-title" component="h2" sx={{ mt: 1, fontSize: 28, fontWeight: DISPLAY, letterSpacing: '-0.02em', lineHeight: 1.18, textWrap: 'balance' }}>{b.title}</Typography>
          </Box>
          <Stack spacing={0.75}>{sentences(b.body).map((x, i) => <Typography key={i} color="textSecondary" sx={{ lineHeight: 1.5 }}>{x}</Typography>)}</Stack>
          {b.next_step && (
            <Box sx={{ pt: 2, borderTop: '1px solid var(--hair)' }}>
              <Typography variant="body2" color="textSecondary">Para lo que queda de día</Typography>
              <Typography sx={{ mt: 0.5 }}>{b.next_step}</Typography>
            </Box>
          )}
          {!b.local && <Useful id="resumen" sx={{ mt: '8px !important', mb: '-8px !important' }} />}
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
            <Button onClick={() => setOpen(false)}>Cerrar</Button>
            {hasData && <Button data-t="resumen-ver-dia" variant="contained" disableElevation onClick={() => { setOpen(false); go('dia'); }}>Ver mi día</Button>}
          </Stack>
          <Typography variant="caption" color="textSecondary" sx={{ textAlign: 'center' }}>
            {b.local ? 'Resumen rápido con tus datos actuales · No es consejo médico.' : 'Resumen escrito por IA con tus datos · No es consejo médico.'}
          </Typography>
        </Stack>
      )}
    </Dialog>
  );
}
