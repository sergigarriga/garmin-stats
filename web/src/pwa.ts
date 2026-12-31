// App instalable y avisos push.
const isWeb = window.location.protocol === 'https:' || window.location.hostname === 'localhost';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
export const onInstallChange = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };

export function setupPwa() {
  if (!isWeb || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(() => { /* sin service worker: la web sigue funcionando */ });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f()); });
}

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const canPromptInstall = () => !!deferred;

export async function promptInstall() {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  listeners.forEach((f) => f());
  return outcome === 'accepted';
}

function urlB64ToUint8Array(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export const pushSupported = () => isWeb && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const postPush = (path: string, body: unknown) => fetch(path, {
  method: 'POST', credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json', 'X-Garmin-Stats': '1' }, body: JSON.stringify(body),
});

const OFF = 'gs-push-off';
/** Los apagó desde el menú en este dispositivo: ni se vuelven a encender solos ni se le insiste. */
export const pushOff = () => { try { return localStorage.getItem(OFF) === '1'; } catch { return false; } };

/** Apaga los avisos en este dispositivo. */
export async function disablePush(): Promise<void> {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (sub) {
    const r = await postPush('/api/push/unsubscribe', { endpoint: sub.endpoint });
    if (!r.ok) throw new Error('No se han podido apagar los avisos. Inténtalo de nuevo.');
    await sub.unsubscribe();
  }
  localStorage.setItem(OFF, '1');
  ['gs-push-ok', 'gs-push-synced', 'gs-push-ep'].forEach((k) => localStorage.removeItem(k));
}

/** ¿Este dispositivo ya tiene una suscripción push activa? Si ya dio permiso, revalida en segundo plano la suscripción en S3. */
export async function syncPushStatus(vapidPublicKey?: string, forceServerSync = false): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted' || pushOff()) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && vapidPublicKey) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(vapidPublicKey) });
      forceServerSync = true;
    }
    if (!sub) return false;
    const lastSync = Number(localStorage.getItem('gs-push-synced') ?? 0);
    const lastEp = localStorage.getItem('gs-push-ep') ?? '';
    if (forceServerSync || lastEp !== sub.endpoint || Date.now() - lastSync > 12 * 3600_000) {
      const r = await postPush('/api/push/subscribe', { subscription: sub.toJSON() });
      if (r.ok) {
        localStorage.setItem('gs-push-synced', String(Date.now()));
        localStorage.setItem('gs-push-ep', sub.endpoint);
      }
    }
    localStorage.setItem('gs-push-ok', '1');
    return true;
  } catch {
    return false;
  }
}

export interface PushResult {
  ok: boolean;
  needsIosInstall?: boolean;
  message: string;
}

/** Pide permiso, suscribe este dispositivo y envía un aviso de prueba inmediato. */
export async function enablePushResult(vapidPublicKey: string): Promise<PushResult> {
  if (!pushSupported()) {
    if (isIos() && !isStandalone()) {
      return {
        ok: false,
        needsIosInstall: true,
        message: 'En iPhone, primero añade Runch a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y actívalos desde ahí.',
      };
    }
    return { ok: false, message: 'Este navegador no admite notificaciones.' };
  }
  const alreadyGranted = Notification.permission === 'granted';
  const perm = alreadyGranted ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') {
    return { ok: false, message: 'No has dado permiso para las notificaciones (puedes activarlo en Ajustes del teléfono o del navegador).' };
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(vapidPublicKey) });
  const r = await postPush('/api/push/subscribe', { subscription: sub.toJSON() });
  if (!r.ok) return { ok: false, message: 'No se pudo activar. Inténtalo de nuevo.' };
  try {
    localStorage.removeItem(OFF);
    localStorage.setItem('gs-push-ok', '1');
    localStorage.setItem('gs-push-synced', String(Date.now()));
  } catch { /* sin almacenamiento */ }
  await postPush('/api/push/test', {});
  return {
    ok: true,
    message: alreadyGranted
      ? 'Suscripción verificada. Te acabo de enviar un aviso de prueba (el resumen diario llega a las 7:30).'
      : 'Avisos activados: cada mañana a las 7:30 recibirás tu preparación y la sesión del día. Te he enviado uno de prueba.',
  };
}

export async function enablePush(vapidPublicKey: string): Promise<string> {
  const res = await enablePushResult(vapidPublicKey);
  return res.message;
}
