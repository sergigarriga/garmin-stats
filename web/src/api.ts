// Llamadas a la API de la web, quién soy y lo que trae la dirección al volver de Google o de un pago.
import { startTransition, useCallback, useEffect, useState } from 'react';

export interface SyncState {
  status?: 'running' | 'done' | 'error' | 'key_invalid' | 'google_reauth' | 'google_not_linked' | 'cancelled'; at?: number; finished?: number;
  backfill?: boolean; part?: number; backfillDone?: boolean;
  /** Google Health no tenía ningún dato todavía. */
  empty?: boolean;
}
/** Conexión con Google Health (alternativa a Garmin para quien no tiene reloj Garmin). */
export interface GoogleState {
  /** El servidor tiene configurado Google Health (si no, no se ofrece). */
  available: boolean; connected: boolean;
  status?: 'ok' | 'reauth' | 'not_linked'; scopes?: string[]; connectedAt?: number;
  /** Enlace para abrir la app Google Health y enlazar la cuenta (solo con status not_linked). */
  linkUrl?: string;
}
export interface Me {
  email: string; name: string; role: 'owner' | 'friend';
  status: 'invited' | 'onboarding' | 'active' | 'key_invalid' | 'google_reauth' | 'google_not_linked';
  /** De dónde salen sus datos. */
  source?: 'garmin' | 'google' | null; google?: GoogleState;
  budgetUsd: number; monthSpendUsd: number; consented?: boolean; hasData: boolean; hasGoal: boolean; hasPlan: boolean;
  planJob?: { status: string; action: string } | null; sync: SyncState; owner: string;
  /** Plan: cortesía (invitación), gratis o de pago; `entitled` = tiene las funciones de Plus ahora. */
  plan?: 'comp' | 'free' | 'plus' | 'founder'; entitled?: boolean;
  /** Última versión de novedades vista y desde cuándo tiene cuenta (epoch s). */
  seenRelease?: string | null; since?: number | null;
  /** Si ya tiene alguna suscripción push guardada y clave pública VAPID. */
  pushEnabled?: boolean; vapidPublicKey?: string | null;
  /** Preguntas del coach: apagadas, y si quiere también el aviso en el móvil (null = aún no lo ha dicho). */
  checkin?: { off: boolean; push: boolean | null };
}

/** `fetch` que insiste si el servidor va lleno. AWS atiende un máximo de peticiones a la vez y, si no cabe, responde 429 sin llegar a
 *  hacer nada: se puede repetir. Los límites propios de la app también son 429, pero traen su explicación en `error` y no se repiten. */
export async function request(path: string, init?: RequestInit): Promise<Response> {
  // Sin red, el navegador lanza «Failed to fetch» (en inglés y sin explicar nada): se cambia por algo que se entienda.
  const go = () => fetch(path, init).catch((e: Error) => { throw e.name === 'AbortError' ? e : new Error('Sin conexión. Comprueba la red y vuelve a intentarlo.'); });
  const early = init?.body && init.body !== '{}' ? undefined : window.__API__?.[path];  // la pidió index.html, antes de que la app arrancara
  if (early) delete window.__API__![path];
  let r = (early && await early) || await go();
  for (const ms of [500, 1200, 2500]) {
    if (r.status !== 429 || (await r.clone().json().catch(() => ({})) as { error?: string }).error) break;
    await new Promise((ok) => { setTimeout(ok, ms + Math.random() * 300); });
    r = await go();
  }
  return r;
}

/** Llamada a la API de la web. Lanza un Error con el mensaje del servidor si algo falla. */
export async function call<T = unknown>(path: string, body?: unknown): Promise<T> {
  const r = await request(path, {
    method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401) { try { localStorage.removeItem('gs-food-view'); } catch { /* sin almacenamiento */ } window.location.href = './auth/login'; throw new Error('Sesión caducada'); }
  const j = await r.json().catch(() => ({}));
  // Función de pago para alguien en el plan gratis: se abre «Tu plan» con el motivo.
  if (r.status === 402) window.dispatchEvent(new CustomEvent('open-plan', { detail: (j as { error?: string }).error }));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? 'Algo ha fallado.');
  return j as T;
}

/** Quién soy y en qué punto está mi cuenta. `pollMs` > 0 vuelve a preguntar cada X ms. */
export function useMe(pollMs = 0) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try { const m = await call<Me>('./api/me'); startTransition(() => { setMe(m); setError(null); }); return m; } catch (e) { setError((e as Error).message); return null; }
  }, []);
  useEffect(() => {
    refresh();
    window.addEventListener('online', refresh);  // al volver la red, la app se recupera sola
    window.addEventListener('gs-me', refresh);  // algo de la cuenta ha cambiado en otra pieza (chat, menú)
    const id = pollMs ? window.setInterval(refresh, pollMs) : 0;
    return () => { window.removeEventListener('online', refresh); window.removeEventListener('gs-me', refresh); window.clearInterval(id); };
  }, [refresh, pollMs]);
  return { me, error, refresh };
}

/** Vuelta del pago de Stripe (/?billing=ok|cancel): limpia la URL y dice qué ha pasado. Se llama una vez al arrancar. */
export function readBillingReturn(): 'ok' | 'cancel' | null {
  try {
    const q = new URLSearchParams(window.location.search);
    const v = q.get('billing');
    if (v !== 'ok' && v !== 'cancel') return null;
    q.delete('billing');
    window.history.replaceState(null, '', window.location.pathname + (q.toString() ? `?${q}` : '') + window.location.hash);
    return v;
  } catch { return null; }
}

// ------------------------------------------------------------------ vuelta de Google Health
const REASONS: Record<string, string> = {
  unavailable: 'Google Health todavía no está disponible en Runch.',
  garmin: 'Tu cuenta ya usa Garmin: tus datos salen de ahí.',
  consent: 'Antes tienes que aceptar la privacidad.',
  state: 'El enlace ha caducado. Vuelve a pulsar «Conectar Google Health».',
  denied: 'Has cancelado en Google. Puedes volver a intentarlo cuando quieras.',
  scopes: 'Hace falta marcar al menos un permiso de salud en Google. Vuelve a intentarlo y deja marcadas las casillas.',
  token: 'Google no ha aceptado la conexión. Vuelve a intentarlo.',
  not_linked: 'Conectado, pero falta un paso: abre la app Google Health en tu móvil e inicia sesión con esta misma cuenta de Google.',
  busy: 'Hay una descarga en marcha. Prueba otra vez en un par de minutos.',
  error: 'Algo ha fallado al conectar con Google Health. Vuelve a intentarlo.',
};

export interface GoogleReturn { ok: boolean; reason?: string; message: string }

/** Lee una vez el resultado de volver de Google (?google=…) y lo quita de la URL para que no se repita al recargar. */
export function readGoogleReturn(): GoogleReturn | null {
  const q = new URLSearchParams(window.location.search);
  const g = q.get('google');
  if (!g) return null;
  const reason = q.get('reason') ?? undefined;
  q.delete('google'); q.delete('reason');
  const rest = q.toString();
  try { window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`); } catch { /* sin history */ }
  if (g === 'ok') return { ok: true, message: 'Google Health conectado. Estamos bajando tus datos.' };
  return { ok: false, reason, message: REASONS[reason ?? 'error'] ?? REASONS.error };
}

/** El resultado de volver de Google, leído una sola vez al cargar. */
let pending: GoogleReturn | null | undefined;
export function useGoogleReturn(): GoogleReturn | null {
  const [r] = useState(() => {
    if (pending === undefined) pending = readGoogleReturn();
    return pending;
  });
  return r;
}
