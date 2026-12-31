// Avisos («abre el chat», «abre tu plan») que llegan antes de que su pieza haya terminado de bajar: se guardan y se repiten.
import { useEffect } from 'react';

const held = new Map<string, CustomEvent>();
const keep = (e: Event) => { held.set(e.type, e as CustomEvent); };
export const hold = (...names: string[]) => names.forEach((n) => window.addEventListener(n, keep));

/** Va justo detrás de la pieza que escucha `name`: desde aquí ya se encarga ella. */
export function Replay({ name }: { name: string }) {
  useEffect(() => {
    window.removeEventListener(name, keep);
    const e = held.get(name);
    held.delete(name);
    if (e) window.dispatchEvent(new CustomEvent(name, { detail: e.detail }));
  }, [name]);
  return null;
}
