import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Drawer from '@mui/material/Drawer';
import Fab from '@mui/material/Fab';
import IconButton from '@mui/material/IconButton';
import InputBase from '@mui/material/InputBase';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { alpha, useTheme } from '@mui/material/styles';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';

// Color de marca (terracota del logo) para todo lo del chat.
import { call, request } from './api';
import type { Opener } from './brief';
import { refreshData } from './data';
import { Label } from './figures';
import { haptic } from './haptics';
import { ChatGrow } from './chatGrow';
import { BRAND, BRAND_DARK } from './brand/colors';
import { DISPLAY, R, fs } from './theme';
import { Useful } from './useful';

type Msg = {
  role: 'user' | 'assistant'; content: string; error?: boolean; retry?: boolean;
  /** La conversación la ha empezado el coach: su pregunta y las respuestas de un toque. */
  checkin?: string; replies?: string[];
  /** Lo que la app ha hecho con la respuesta (p. ej. cerrar una molestia) y un atajo para seguir. */
  done?: string; button?: { label: string; to: 'injury' | 'plan' };
};
const clean = ({ role, content, checkin, replies, done, button }: Msg): Msg => JSON.parse(JSON.stringify({ role, content, checkin, replies, done, button }));

/** La cifra y su unidad, siempre en la misma línea. */
const units = (t: string) => t.replace(/(\d) (h|min|km|kcal|ms|lpm|%|°C)(?![\p{L}\d])/gu, '$1\u00a0$2');

/** **negrita** dentro de una línea. */
function inline(text: string): ReactNode[] {
  return units(text).split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, i) =>
    part.startsWith('**') && part.endsWith('**')
      ? <Box key={i} component="strong" sx={{ fontWeight: DISPLAY }}>{part.slice(2, -2)}</Box>
      : part);
}

/** Markdown mínimo y seguro (sin HTML): párrafos, listas con "- " o "1. " y negrita. */
function Formatted({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push(<Typography key={blocks.length} sx={{ fontSize: 14, lineHeight: 1.6 }}>{inline(para.join(' '))}</Typography>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const { ordered, items } = list;
    blocks.push(
      <Box key={blocks.length} component={ordered ? 'ol' : 'ul'} sx={{ m: 0, pl: 0, listStyle: 'none', display: 'grid', gap: 1 }}>
        {items.map((it, i) => (
          <Typography key={i} component="li" sx={{ display: 'flex', gap: 1.5, fontSize: 14, lineHeight: 1.55 }}>
            <Box sx={{ height: '1lh', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
              {ordered ? (
                <Box sx={{ width: fs(22), height: fs(22), borderRadius: '50%', bgcolor: `color-mix(in srgb, ${BRAND} 16%, transparent)`,
                  color: BRAND, fontSize: 12, fontWeight: 400, display: 'grid', placeItems: 'center' }}>{i + 1}</Box>
              ) : (
                <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: BRAND }} />
              )}
            </Box>
            <span>{inline(it)}</span>
          </Typography>
        ))}
      </Box>,
    );
    list = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const ul = line.match(/^[-•*]\s+(.*)$/);
    const ol = line.match(/^\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      flushPara();
      const ordered = !!ol;
      if (!list || list.ordered !== ordered) { flushList(); list = { ordered, items: [] }; }
      list.items.push((ul ?? ol)![1]);
    } else if (!line) {
      flushPara(); flushList();
    } else {
      flushList();
      para.push(line.replace(/^#+\s*/, ''));
    }
  }
  flushPara(); flushList();
  return <Stack spacing={1.5}>{blocks}</Stack>;
}

const SUGGESTIONS = [
  '¿Por qué duermo peor los domingos?',
  '¿Qué día de la semana entreno mejor?',
  '¿Cómo ha cambiado mi forma este año?',
  '¿Qué me recomiendas para subir mi HRV?',
  '¿Me da para correr una media maratón?',
];
const STORE = 'garmin-stats:chat';
const online = window.location.protocol.startsWith('http');

function loadHistory(): Msg[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? '[]');
    return Array.isArray(saved) ? saved.filter((m) => m && typeof m.content === 'string') : [];
  } catch { return []; }
}

const NO_NET = 'No llego al servidor. Comprueba tu conexión y vuelve a probar.';
const SLOW = 'La respuesta está tardando más de lo normal. Vuelve a intentarlo en un momento.';
const offline = () => navigator.onLine === false;
const WAIT_MS = 75_000;  // el servidor corta a los 60 s: pasado ese tiempo ya no va a llegar por esta petición

/** Una petición cortada (sin cobertura, móvil bloqueado, respuesta lenta) no significa que no haya respuesta:
 *  el servidor la guarda en la conversación al terminar. Se mira ahí unas cuantas veces antes de dar el fallo. */
async function recover(question: string, sentAt: number, tries: number): Promise<string | null> {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, 4000));
    try {
      const r = await fetch('./api/chat', { credentials: 'same-origin' });
      if (r.status === 401 || r.status === 404) return null;
      if (!r.ok) continue;
      const all = (await r.json())?.messages ?? [];
      const a = all[all.length - 1], q = all[all.length - 2];
      if (a?.role === 'assistant' && q?.role === 'user' && q.content === question.slice(0, 2000)
        && (a.at ?? 0) * 1000 >= sentAt - 120_000) return String(a.content);
    } catch { /* sigue sin red: se vuelve a probar */ }
  }
  return null;
}

/** Abre el sitio de la app del que habla la respuesta. */
function follow(to: 'injury' | 'plan') {
  if (to === 'plan') { window.location.hash = '#plan'; return; }
  const add = () => window.dispatchEvent(new Event('injury-add'));
  if (['', '#', '#hoy'].includes(window.location.hash)) { setTimeout(add, 350); return; }  // con el chat ya cerrado
  window.location.hash = '#hoy';
  setTimeout(add, 900);
}

/** La pregunta del coach: grande, sola y con las respuestas debajo. */
function Question({ m, i, onReply, onLater }: { m: Msg; i: number; onReply?: (t: string) => void; onLater: () => void }) {
  return (
    <Box data-msg={i} data-ask={onReply && 1} sx={{ py: 1 }}>
      <Label sx={{ mb: 1 }}>Runch te pregunta</Label>
      <Typography sx={{ fontSize: 22, lineHeight: 1.35, fontWeight: DISPLAY, letterSpacing: '-.01em', textWrap: 'pretty' }}>{units(m.content)}</Typography>
      {onReply && (
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 3 }}>
          {(m.replies ?? []).map((r) => (
            <Button key={r} variant="outlined" data-t="chat-respuesta" onClick={() => { haptic('tap'); onReply(r); }}
              sx={{ minHeight: 48, px: 2, py: 1, fontSize: 15, lineHeight: 1.3, color: 'text.primary', borderColor: 'var(--hair)', textAlign: 'left' }}>{r}</Button>
          ))}
          <Button data-t="chat-ahora-no" onClick={onLater} sx={{ minHeight: 48, px: 2, fontSize: 15, color: 'text.secondary' }}>Ahora no</Button>
        </Stack>
      )}
    </Box>
  );
}

/** Permiso para avisar en el móvil: se pide una vez, aquí, cuando ya se ha visto para qué sirve. */
function AskPush({ close }: { close: () => void }) {
  const [said, setSaid] = useState<string | null>(null);
  const set = (push: boolean) => {
    haptic('tap');
    setSaid(push ? 'Hecho. Lo apagas cuando quieras en el menú.' : 'Entendido, solo te preguntaré aquí.');
    call('./api/checkin/prefs', { push }).then(() => window.dispatchEvent(new Event('gs-me'))).catch(() => setSaid('No se ha guardado. Puedes cambiarlo en el menú.'));
    setTimeout(close, 4000);
  };
  return (
    <Box role="status" sx={{ borderTop: '1px solid var(--hair)', pt: 2.5, mt: 1 }}>
      <Typography sx={{ fontSize: 15, lineHeight: 1.5 }}>{said ?? '¿Te aviso en el móvil si vuelvo a ver algo así? Uno al día como mucho y nunca de noche.'}</Typography>
      {!said && (
        <Stack direction="row" sx={{ gap: 1, mt: 1.5 }}>
          <Button variant="outlined" data-t="avisos-cuidado-si" onClick={() => set(true)} sx={{ minHeight: 48, px: 2.5, color: 'text.primary', borderColor: 'var(--hair)' }}>Sí, avísame</Button>
          <Button data-t="avisos-cuidado-no" onClick={() => set(false)} sx={{ minHeight: 48, px: 2, color: 'text.secondary' }}>No, gracias</Button>
        </Stack>
      )}
    </Box>
  );
}

/** Abajo del todo, sin dejar fuera la pregunta del coach si es lo último. */
function toEnd(l: HTMLElement) {
  l.scrollTop = l.scrollHeight;
  const q = l.querySelector<HTMLElement>('[data-ask="1"]');
  if (q && q.offsetTop < l.scrollTop) l.scrollTop = q.offsetTop;
}

function Bubble({ m, i, onRetry, onGo }: { m: Msg; i: number; onRetry?: () => void; onGo: (to: 'injury' | 'plan') => void }) {
  const user = m.role === 'user';
  return (
    <Box data-msg={i} sx={{ alignSelf: user ? 'flex-end' : 'flex-start', maxWidth: user ? '85%' : '100%' }}>
      <Box sx={(t) => ({
        px: 2, py: 1.25, borderRadius: user ? `${R.card} ${R.card} 6px ${R.card}` : R.box, whiteSpace: user ? 'pre-wrap' : 'normal', lineHeight: 1.55,
        bgcolor: user ? BRAND : m.error ? alpha(t.palette.error.main, 0.12) : 'transparent',
        color: user ? '#FFFFFF' : 'text.primary', fontSize: user ? 15 : 16,
        ...(user || m.error ? {} : { px: 0, py: 1 }),  // la respuesta, sin globo: se lee como un texto
      })}>{user || m.error ? m.content : <Formatted text={m.content} />}</Box>
      {m.error && onRetry && (
        <Button size="small" onClick={onRetry} sx={{ mt: 0.5, textTransform: 'none', color: BRAND }}>Reintentar</Button>
      )}
      {m.done && (
        <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
          <CheckRounded sx={{ fontSize: 18, color: BRAND }} />{m.done}
        </Typography>
      )}
      {m.button && (
        <Button variant="outlined" data-t={`chat-ir-${m.button.to}`} onClick={() => onGo(m.button!.to)}
          sx={{ mt: 1.5, minHeight: 48, px: 2.5, color: 'text.primary', borderColor: 'var(--hair)' }}>{m.button.label}</Button>
      )}
    </Box>
  );
}

export default function Chat({ showFab = true, showCost = false }: { showFab?: boolean; showCost?: boolean }) {
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);  // «¿Borrar la conversación?»
  const [msgs, setMsgs] = useState<Msg[]>(loadHistory);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(0);  // si lo abre el coach, lo anterior queda recogido detrás de un botón
  const [askPush, setAskPush] = useState(false);
  const list = useRef<HTMLDivElement | null>(null);
  // Por qué cambia la conversación: 'ask' (has preguntado), 'answer' (ha respondido) o null (carga/borrado).
  const why = useRef<'ask' | 'answer' | null>(null);
  // La lista aparece al abrir el chat (MUI la monta un instante después): se abre ya abajo del todo o, si el coach
  // acaba de preguntar, con su pregunta arriba (con la letra grande, las respuestas la dejarían fuera).
  const listRef = useCallback((el: HTMLDivElement | null) => {
    list.current = el;
    if (el) toEnd(el);
  }, []);
  useEffect(() => {
    const on = (e: Event) => {
      const q = (e as CustomEvent<Opener | null>).detail;
      if (q?.id) {
        const cur = msgsRef.current;
        const at = cur.findIndex((m) => m.checkin === q.id);
        const kept = cur[cur.length - 1]?.checkin && at < 0 ? cur.slice(0, -1) : cur;  // la de otro día, sin contestar, no se acumula
        setFrom(at < 0 ? kept.length : at);
        if (at < 0) setMsgs([...kept, { role: 'assistant', content: q.text, checkin: q.id, replies: q.replies }]);
      }
      setOpen(true);
    };
    window.addEventListener('open-chat', on);
    return () => window.removeEventListener('open-chat', on);
  }, []);

  // La conversación se guarda en el servidor: al abrir la app se recupera (también desde otro dispositivo)
  useEffect(() => {
    request('./api/chat', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.messages?.length) return;
        const server: Msg[] = j.messages.map(clean);
        // Si es la misma conversación no se toca (si no, la lista se repinta y salta mientras lees).
        // Tampoco si lo último es un aviso de fallo: la pregunta sigue ahí con su botón de reintentar.
        const cur = msgsRef.current;
        if (busyRef.current || cur[cur.length - 1]?.error || JSON.stringify(cur.filter((m) => !m.error).map(clean)) === JSON.stringify(server)) return;
        setMsgs(server);
        setFrom((f) => { const q = cur[f]?.checkin; return q ? Math.max(0, server.findIndex((m) => m.checkin === q)) : 0; });
      })
      .catch(() => { /* sin conexión: se queda la copia local */ });
  }, [open]);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const msgsRef = useRef(msgs);
  msgsRef.current = msgs;

  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-20))); } catch { /* sin almacenamiento */ }
  }, [msgs]);

  // Scroll del chat: solo se mueve la lista de mensajes (nunca la página de detrás) y solo cuando toca.
  // - Al preguntar: baja hasta tu pregunta y los puntitos.
  // - Al llegar la respuesta: tu pregunta arriba y la respuesta debajo, para leerla desde el principio.
  // - Si llega la conversación del servidor o se borra: abajo del todo, sin animación.
  useEffect(() => {
    const l = list.current;
    const reason = why.current;
    why.current = null;
    if (!l) return;
    if (reason === 'answer') {
      const q = l.querySelector<HTMLElement>(`[data-msg="${msgs.length - 2}"]`);
      const top = q ? q.offsetTop - 8 : l.scrollHeight;
      l.scrollTo({ top: Math.min(top, l.scrollHeight - l.clientHeight), behavior: 'smooth' });
    } else if (reason === 'ask') {
      l.scrollTo({ top: l.scrollHeight, behavior: 'smooth' });
    } else {
      toEnd(l);
    }
  }, [msgs]);

  const send = async (q: string, base: Msg[] = msgs) => {
    const question = q.trim();
    if (!question || busyRef.current) return;
    busyRef.current = true;  // al momento (no al repintar): dos toques seguidos no mandan la pregunta dos veces
    const next: Msg[] = [...base, { role: 'user', content: question }];
    const sentAt = Date.now();
    why.current = 'ask';
    setMsgs(next); setText(''); setBusy(true); setAskPush(false);
    const answer = (content: string, more?: Partial<Msg>) => { why.current = 'answer'; setMsgs([...next, { role: 'assistant', content, ...more }]); };
    // Si es respuesta a una pregunta del coach (o se sigue hablando de ella), el servidor tiene que saberlo
    const checkin = next.slice(-8).reverse().find((m) => m.checkin)?.checkin;
    const fail = (content: string, retry: boolean) => {
      why.current = 'answer';
      setMsgs([...next, { role: 'assistant', content, error: true, retry }]);
    };
    try {
      if (offline()) { fail(NO_NET, true); return; }
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), WAIT_MS);
      let r: Response;
      try {
        r = await request('./api/ask', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Garmin-Stats': '1' }, signal: ctl.signal,
          body: JSON.stringify({ messages: next.filter((m) => !m.error).slice(-12).map(({ role, content }) => ({ role, content })), checkin }),
        });
      } catch {
        const late = await recover(question, sentAt, 5);
        if (late) answer(late); else fail(offline() ? NO_NET : SLOW, true);
        return;
      } finally { clearTimeout(timer); }
      if (r.status === 401) { window.location.href = '/auth/login'; return; }
      const j = await r.json().catch(() => null);
      if (j?.answer) {
        answer(String(j.answer), { done: j.done, button: j.button });
        setAskPush(!!j.askPush);
        if (j.reload) refreshData();
        return;
      }
      if (j?.error) { fail(String(j.error), !!j.retry); return; }
      // Sin respuesta de la app: el servidor ha cortado por tiempo o ha fallado. Puede que la respuesta llegue tarde.
      const late = r.status >= 502 ? await recover(question, sentAt, 10) : null;
      if (late) answer(late); else fail(r.status >= 502 ? SLOW : 'Algo ha fallado. Vuelve a intentarlo.', true);
    } finally { busyRef.current = false; setBusy(false); }
  };
  // Reintentar: quita el aviso de fallo y vuelve a mandar la misma pregunta.
  const retry = () => {
    const i = msgs.length - 1;
    if (i < 1 || !msgs[i].error || msgs[i - 1].role !== 'user') return;
    send(msgs[i - 1].content, msgs.slice(0, i - 1));
  };
  const last = msgs[msgs.length - 1];

  return (
    <>
      {showFab && <Fab data-chat-btn data-t="chat" variant="extended" onClick={() => setOpen(true)} aria-label="Pregunta a la IA"
        sx={{ position: 'fixed', right: { xs: 16, md: 28 }, bottom: { xs: 88, md: 28 }, zIndex: 20, textTransform: 'none',
          bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.main', filter: 'brightness(.94)' }, borderRadius: R.card, px: 2.5, height: 'auto', minHeight: 56, boxShadow: '0 2px 6px rgba(0,0,0,.2), 0 6px 18px rgba(0,0,0,.12)' }}>
        <AutoAwesomeRounded sx={{ mr: 1 }} /> Pregunta
      </Fab>}
      <Drawer anchor={mobile ? 'bottom' : 'right'} open={open} onClose={() => setOpen(false)}
        slots={mobile ? { transition: ChatGrow as never } : undefined}
        slotProps={{ paper: { 'aria-labelledby': 'chat-title', sx: mobile ? {
          // Móvil: el chat ocupa la parte visible de la pantalla. Con el teclado abierto se encoge y se
          // queda justo encima de él (iOS no encoge la página: usamos el alto visible, ver viewport.ts).
          '--chat-h': 'min(92dvh, calc(var(--vv-h, 100dvh) - 12px * var(--no-kb, 1)))',
          width: '100%', height: 'var(--chat-h)', bottom: 'auto',
          top: 'calc(var(--vv-top, 0px) + var(--vv-h, 100dvh) - var(--chat-h))',
          pb: 'calc(env(safe-area-inset-bottom) * var(--no-kb, 1))',
          borderRadius: `${R.dialog} ${R.dialog} 0 0`,
          bgcolor: 'var(--window)', backgroundImage: 'none', overscrollBehavior: 'contain',
        } : { width: 440, height: '100%', borderRadius: `${R.dialog} 0 0 ${R.dialog}`, bgcolor: 'var(--window)', backgroundImage: 'none' } } }}>
        <Stack sx={{ height: '100%', '@keyframes chat-in': { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'none' } },
          '@media (prefers-reduced-motion: no-preference)': { animation: mobile ? 'chat-in .32s cubic-bezier(.22,1,.36,1) .12s both' : 'none' } }}>
          <Stack direction="row" sx={{ alignItems: 'center', px: 'var(--edge)', pt: 3, pb: 2 }} spacing={1}>
            <Box sx={{ flex: 1 }}>
              <Typography id="chat-title" variant="h6" component="h2" sx={{ fontSize: 24, lineHeight: 1.2 }}>Tu coach</Typography>
              <Typography variant="caption" color="textSecondary">Claude Sonnet 5.5</Typography>
            </Box>
            {msgs.length > 0 && <IconButton aria-label="Borrar conversación" onClick={() => setSure(true)}><DeleteOutlineRounded /></IconButton>}
            <IconButton aria-label="Cerrar" onClick={() => setOpen(false)} sx={{ width: 34, height: 34, bgcolor: 'var(--hair)', color: 'text.secondary', '& svg': { fontSize: 19 } }}><CloseRounded /></IconButton>
          </Stack>
          {sure && msgs.length > 0 && (
            <Stack direction="row" role="alert" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1, mx: 'var(--edge)', mb: 1, px: 2, py: 1, borderRadius: R.box, bgcolor: 'color-mix(in srgb, var(--mui-palette-error-main) 10%, transparent)' }}>
              <Typography variant="body2" sx={{ flex: '1 1 160px' }}>¿Borrar la conversación? No se puede recuperar.</Typography>
              <Button onClick={() => setSure(false)}>Cancelar</Button>
              <Button color="error" onClick={() => { setSure(false); setMsgs([]); setFrom(0); setAskPush(false); fetch('./api/chat/clear', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {}); }}>Borrar</Button>
            </Stack>
          )}

          <Stack ref={listRef} spacing={1.5} sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', position: 'relative', px: 'var(--edge)', py: 1 }}>
            {!online && (
              <Box sx={{ p: 2, borderRadius: R.box, bgcolor: 'color-mix(in srgb, var(--mui-palette-warning-main) 14%, transparent)' }}>
                <Typography sx={{ fontWeight: 400 }}>El chat necesita el servidor local</Typography>
                <Typography variant="body2">Abre la web desde <b>http://localhost:8765</b> en lugar del archivo.</Typography>
              </Box>
            )}
            {msgs.length === 0 && (
              <>
                <Typography color="textSecondary" sx={{ mt: 1 }}>
                  Pregunta sobre tu sueño, tu pulso o tus entrenos: responde con tus datos.
                </Typography>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                  {SUGGESTIONS.map((s) => (
                    <Chip key={s} label={s} onClick={() => send(s)} disabled={!online} variant="outlined"
                      sx={{ height: 'auto', py: 1, '& .MuiChip-label': { whiteSpace: 'normal' } }} />
                  ))}
                </Stack>
              </>
            )}
            {from > 0 && from < msgs.length && (
              <Button onClick={() => { haptic('tap'); setFrom(0); }} sx={{ alignSelf: 'flex-start', ml: -1, px: 1, color: 'text.secondary', fontSize: 14 }}>Ver lo anterior</Button>
            )}
            {msgs.map((m, i) => (i < from ? null : m.checkin
              ? <Question key={i} i={i} m={m} onReply={!busy && i === msgs.length - 1 ? send : undefined} onLater={() => setOpen(false)} />
              : <Bubble key={i} i={i} m={m} onRetry={m.retry && !busy && i === msgs.length - 1 ? retry : undefined} onGo={(to) => { haptic('tap'); setOpen(false); follow(to); }} />))}
            {!busy && askPush && <AskPush close={() => setAskPush(false)} />}
            {!busy && !askPush && msgs.length > 0 && last.role === 'assistant' && !last.error && !last.checkin && <Useful id="chat" />}
            {busy && (
              <Box sx={{ alignSelf: 'flex-start', display: 'flex', gap: 1, px: 2, py: 1.5, borderRadius: R.card,
                bgcolor: 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)',
                '& span': { width: 7, height: 7, borderRadius: '50%', bgcolor: 'text.secondary', animation: 'dot 1.2s infinite ease-in-out' },
                '& span:nth-of-type(2)': { animationDelay: '.15s' }, '& span:nth-of-type(3)': { animationDelay: '.3s' },
                '@keyframes dot': { '0%, 80%, 100%': { opacity: 0.25, transform: 'translateY(0)' }, '40%': { opacity: 1, transform: 'translateY(-3px)' } } }}>
                <span /><span /><span />
              </Box>
            )}
          </Stack>

          <Box component="form" onSubmit={(e) => { e.preventDefault(); send(text); }}
            sx={{ mx: 'var(--edge)', mb: 1.5, mt: 1, display: 'flex', alignItems: 'flex-end', gap: 1, p: 0.75, pl: 2, borderRadius: R.card,
              bgcolor: 'var(--seg-chip)', border: '1px solid var(--hair)' }}>
            <InputBase value={text} onChange={(e) => setText(e.target.value)} placeholder={last?.checkin ? 'O cuéntamelo…' : 'Escribe aquí…'} disabled={!online}
              multiline maxRows={4} sx={{ flex: 1, py: 1, fontSize: 16 }}  /* 16px: iOS no hace zoom al escribir */
              slotProps={{ input: { enterKeyHint: 'send' } }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text); } }} />
            <IconButton type="submit" onClick={() => haptic('tap')} disabled={!text.trim() || busy || !online} aria-label="Enviar"
              sx={{ borderRadius: R.control, bgcolor: BRAND, color: '#FFFFFF', '&:hover': { bgcolor: BRAND_DARK },
                '&.Mui-disabled': { bgcolor: 'action.disabledBackground' } }}>
              <ArrowUpwardRounded />
            </IconButton>
          </Box>
          <Typography variant="caption" color="textSecondary" sx={{ textAlign: 'center', pb: 2, px: 'var(--edge)' }}>
            {showCost ? 'Cada pregunta cuesta unos 0,04 $. ' : ''}La IA puede equivocarse. No es consejo médico.
          </Typography>
        </Stack>
      </Drawer>
    </>
  );
}
