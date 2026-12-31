import { request } from './api';
import { useCallback, useRef, useState } from 'react';
import { isoLocal, type GarminData } from './data';

type Status = { status?: 'running' | 'done' | 'error'; at?: number; finished?: number; token?: string; recent?: boolean; already?: boolean; error?: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(method: 'GET' | 'POST', activity?: number): Promise<Status> {
  const r = await request('./api/sync', { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(activity ? { activity } : {}) : undefined });
  if (r.status === 401) { window.location.href = './auth/login'; throw new Error('login'); }
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Qué ha llegado de nuevo, en una frase. */
function summary(before: GarminData, after: GarminData): string {
  const known = new Set(before.activities.map((a) => a.id));
  const fresh = after.activities.filter((a) => !known.has(a.id));
  const today = isoLocal(new Date());
  const hadSleep = before.days.some((d) => d.d === today && d.sleepH != null);
  const hasSleep = after.days.find((d) => d.d === today && d.sleepH != null);
  const parts: string[] = [];
  if (fresh.length === 1) {
    const a = fresh[0];
    parts.push(`1 actividad nueva (${a.name ?? a.type}${a.km ? ` · ${a.km.toFixed(1).replace('.', ',')} km` : ''})`);
  } else if (fresh.length > 1) parts.push(`${fresh.length} actividades nuevas`);
  if (!hadSleep && hasSleep) parts.push('tu sueño de anoche');
  if (parts.length) return `Actualizado con Garmin: ${parts.join(' y ')}.`;
  return 'Al día con Garmin: no hay nada nuevo. Si acabas de entrenar, sincroniza antes el reloj con la app Garmin Connect.';
}

/** Botón "actualizar": pide a AWS que se conecte a Garmin ahora y espera a los datos nuevos (~30 s). */
export function useManualSync(data: GarminData | undefined, check: () => Promise<GarminData | undefined>, onDone: (msg: string, activity?: number) => void) {
  const [syncing, setSyncing] = useState(false);
  const busy = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  /** Sin argumento: actualiza todo. Con el id de un entreno: además lo vuelve a bajar entero de Garmin (cambios hechos después). */
  const run = useCallback(async (activity?: number) => {
    if (busy.current || !latest.current) return;
    busy.current = true;
    setSyncing(true);
    const before = latest.current;
    // Espera a que acabe la que está en marcha (hasta 3 min).
    const wait = async (from: Status): Promise<Status> => {
      let end = from;
      if (from.status === 'running') {
        const deadline = Date.now() + 3 * 60_000;
        for (;;) {
          await sleep(3000);
          end = await call('GET');
          if (end.status !== 'running' || Date.now() > deadline) break;
        }
      }
      return end;
    };
    try {
      let st = await call('POST', activity);
      let end = await wait(st);
      // Había otra sincronización en marcha que no incluía este entreno: cuando acaba, se pide la suya.
      if (activity && st.already && end.status === 'done') end = await wait(st = await call('POST', activity));
      if (end.status === 'error') { onDone('Garmin no ha respondido. Vuelve a probar en unos minutos.'); return; }
      if (end.status === 'running') { onDone('Garmin va lento: los datos llegarán en un momento.'); return; }
      const after = (await check()) ?? latest.current;
      // Con un entreno: se dice si Garmin tenía algo distinto (series, pesos, nombre…) o no.
      const mine = (d: GarminData) => JSON.stringify(d.activities.find((x) => x.id === activity));
      onDone(activity
        ? (mine(before) === mine(after) ? 'Garmin no tiene cambios nuevos en este entreno.' : 'Entreno actualizado con Garmin.')
        : summary(before, after), activity);
    } catch (e) {
      if ((e as Error).message !== 'login') onDone('No se ha podido conectar. Comprueba tu conexión.');
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  }, [check, onDone]);

  return { syncing, sync: run };
}

