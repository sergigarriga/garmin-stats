// «Qué gusta más»: ranking de páginas y funciones entre todas las personas (Administración → Uso).
import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import Typography from '@mui/material/Typography';
import { BRAND_INK } from './brand/colors';
import { Seg } from './liquid';
import { fs, fsMax } from './theme';

export type UsageItem = [kind: 'view' | 'act' | 'tap', name: string, uses: number, days: number, secs: number];
interface Person { name: string; role?: string; lastSeen: number | null; items?: UsageItem[] }

/** Nombre de cada página (view:), acción (act:) y botón (tap:) en palabras. Lo que no está aquí sale con su nombre interno. */
const PAGES: Record<string, string> = {
  hoy: 'Resumen de hoy', dia: 'Tu día', semana: 'Semana', sueno: 'Sueño', corazon: 'Corazón', actividad: 'Actividad', comida: 'Comida',
  compra: 'Menú y compra', plan: 'Plan', entreno: 'Actividades', 'entreno-detalle': 'Detalle de un entreno', ritmos: 'Ritmos', gimnasio: 'Gimnasio',
};
const FEATURES: Record<string, string> = {
  'act:ask': 'Preguntar a la IA', 'act:wellness': 'Apuntar cómo te encuentras', 'act:injury': 'Apuntar una molestia',
  'act:food/add': 'Añadir una comida', 'act:food/repeat': 'Repetir una comida', 'act:food/update': 'Corregir una comida', 'act:food/reanalyze': 'Volver a analizar una comida',
  'act:shopping/generate': 'Crear el menú semanal', 'act:shopping/item': 'Marcar la lista de la compra', 'tap:compra-copiar': 'Copiar la lista de la compra', 'tap:compra-compartir': 'Compartir la lista de la compra',
  'act:plan/create': 'Crear un plan', 'act:plan/adapt': 'Reajustar el plan', 'act:plan/feedback': 'Valorar un entreno', 'act:plan/redo': 'Retomar un entreno otro día',
  'act:settings/availability': 'Decir qué días puede entrenar', 'act:settings/race': 'Poner una marca', 'act:settings/bike': 'Poner el FTP', 'act:settings/swim': 'Poner el test de natación',
  'act:push/subscribe': 'Activar el aviso de la mañana', 'act:sync': 'Actualizar los datos', 'act:activity-refresh': 'Volver a bajar un entreno',
  'tap:sesion': 'Abrir una sesión del plan', 'tap:reloj': 'Pasar al reloj', 'tap:calendario': 'Plan en el calendario',
  'tap:rango': 'Cambiar el periodo de una gráfica', 'tap:filtro': 'Filtrar por deporte', 'tap:tarjeta-metrica': 'Tocar una tarjeta de métrica',
  'tap:novedades': 'Abrir Novedades', 'tap:menu-resumen': 'Volver a ver el resumen del día', 'tap:resumen-ver-dia': 'Del resumen a «Tu día»', 'tap:menu-tu-plan': 'Ver los planes de pago',
  'tap:atajo-dia': 'Atajo Tu día', 'tap:atajo-comida': 'Atajo Comida', 'tap:atajo-entreno': 'Atajo Entreno', 'tap:atajo-animo': 'Atajo Ánimo', 'tap:atajo-molestia': 'Atajo Molestia', 'tap:atajo-compra': 'Atajo Compra',
};
/** Pasos internos o repetidos (abrir la ventana antes de guardar): no dicen qué gusta. */
const HIDDEN = /^act:(brief|whatsnew|onboarding|account|admin|google|billing|chat\/clear|plan\/(cancel|structure|delete|redo-undo|ambition)|settings\/location|calendar|push\/test|shopping\/(prefs|delete)|food\/(prefs|delete))|^tap:(chat|comida-|gusta\/|no-gusta\/|ayuda-)/;
const VOTES: Record<string, string> = { consejos: 'Consejos del día', resumen: 'Resumen al abrir', chat: 'Respuestas del chat', plan: 'Explicación del plan' };

interface Row { key: string; label: string; people: number; uses: number; days: number; mins: number }

export function rank(people: Person[]) {
  const rows = new Map<string, Row>();
  const votes = new Map<string, [number, number]>();
  const help = new Map<string, number>();
  for (const p of people) for (const [kind, name, uses, days, secs] of p.items ?? []) {
    const key = `${kind}:${name}`;
    const vote = /^tap:(no-)?gusta\/(.+)$/.exec(key);
    if (vote) { const v = votes.get(vote[2]) ?? [0, 0]; v[vote[1] ? 1 : 0] += uses; votes.set(vote[2], v); continue; }
    if (key.startsWith('tap:ayuda-')) { help.set(name.slice(6), (help.get(name.slice(6)) ?? 0) + uses); continue; }
    if (HIDDEN.test(key) || (kind === 'view' && !PAGES[name])) continue;
    const r = rows.get(key) ?? { key, label: (kind === 'view' ? PAGES[name] : FEATURES[key]) ?? name.replace(/[-/]/g, ' '), people: 0, uses: 0, days: 0, mins: 0 };
    r.people += 1; r.uses += uses; r.days += days; r.mins += secs / 60;
    rows.set(key, r);
  }
  // Orden: lo que se repite más días. Usarlo veinte veces una tarde vale menos que volver cada mañana.
  const sorted = [...rows.values()].sort((a, b) => b.days - a.days || b.people - a.people || b.uses - a.uses);
  const known = [...Object.entries(PAGES).map(([k, v]) => [`view:${k}`, v]), ...Object.entries(FEATURES)];
  // Los botones se cuentan desde el 31-12-2026: mientras el grupo no tenga ninguno, «nadie lo usa» no sería verdad.
  const taps = people.some((p) => p.items?.some(([kind]) => kind === 'tap'));
  return {
    pages: sorted.filter((r) => r.key.startsWith('view:')), features: sorted.filter((r) => !r.key.startsWith('view:')),
    unused: known.filter(([k]) => !rows.has(k) && (taps || !k.startsWith('tap:'))).map(([, v]) => v),
    votes: [...votes].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]), help: [...help].sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}

function Ranking({ title, rows, total }: { title: string; rows: Row[]; total: number }) {
  const [all, setAll] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.days));
  if (!rows.length) return null;
  return (
    <Box>
      <Typography variant="overline" color="textSecondary" component="h3" sx={{ display: 'block', mb: 1 }}>{title}</Typography>
      <Stack component="ol" sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {rows.slice(0, all ? undefined : 6).map((r) => (
          <Box component="li" key={r.key} sx={{ py: 1.25 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 400, flex: `1 1 ${fs(120)}`, minWidth: 0 }}>{r.label}</Typography>
              <Typography variant="caption" color="textSecondary" sx={{ whiteSpace: 'nowrap' }}>
                {r.people} de {total} · {r.days} {r.days === 1 ? 'día' : 'días'}{r.mins >= 1 ? ` · ${Math.round(r.mins)} min` : ''}
              </Typography>
            </Stack>
            <Box aria-hidden sx={{ height: 3, mt: 1, borderRadius: 999, bgcolor: 'var(--block-off)' }}><Box sx={{ width: `${(r.days / max) * 100}%`, height: '100%', borderRadius: 999, bgcolor: BRAND_INK }} /></Box>
          </Box>
        ))}
      </Stack>
      {rows.length > 6 && (
        <Box component="button" type="button" onClick={() => setAll((v) => !v)}
          sx={{ font: 'inherit', fontSize: 13, fontWeight: 400, color: BRAND_INK, bgcolor: 'transparent', border: 0, p: 0, mt: 1, minHeight: 32, cursor: 'pointer' }}>
          {all ? 'Ver menos' : `Ver los ${rows.length}`}
        </Box>
      )}
    </Box>
  );
}

export function FavouritesPanel({ people }: { people: Person[] }) {
  const active = people.filter((p) => p.lastSeen && p.items?.length);
  const others = active.filter((p) => p.role !== 'owner');
  const [who, setWho] = useState<'others' | 'all'>('others');
  const group = who === 'others' ? others : active;
  const r = rank(group);
  return (
    <Stack spacing={2.5}>
      <Box>
        <Seg size="small" value={who} onChange={(_, v) => v && setWho(v)} aria-label="A quién contar" sx={{ '& .MuiToggleButton-root': { px: 1.5, fontSize: fsMax(14, 4.2) } }}>
          <ToggleButton value="others">Los demás</ToggleButton>
          <ToggleButton value="all">Contándome a mí</ToggleButton>
        </Seg>
        <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 1 }}>
          Últimos 30 días. Primero lo que se repite más días: es lo que de verdad engancha. «2 de 3 · 14 días» significa que lo usan 2 de las 3 personas activas y que suman 14 días de uso.
        </Typography>
      </Box>
      {!group.length ? <Alert severity="info">Aún no hay uso de otras personas en estos 30 días.</Alert> : (
        <>
          <Ranking title="Pantallas" rows={r.pages} total={group.length} />
          <Ranking title="Funciones" rows={r.features} total={group.length} />
          {r.votes.length > 0 && (
            <Box>
              <Typography variant="overline" color="textSecondary" component="h3" sx={{ display: 'block', mb: 1 }}>¿Les sirve lo que escribe la IA?</Typography>
              {r.votes.map(([id, [yes, no]]) => (
                <Stack key={id} direction="row" sx={{ justifyContent: 'space-between', py: 0.5 }}>
                  <Typography variant="body2">{VOTES[id] ?? id}</Typography>
                  <Typography variant="body2" color="textSecondary">{yes} sí · {no} no</Typography>
                </Stack>
              ))}
            </Box>
          )}
          {r.help.length > 0 && <Typography variant="body2" color="textSecondary"><b>Lo que más preguntan con «?»:</b> {r.help.map(([k, n]) => `${k} (${n})`).join(', ')}</Typography>}
          {r.unused.length > 0 && <Typography variant="body2" color="textSecondary"><b>Nadie lo ha usado:</b> {r.unused.join(', ')}.</Typography>}
        </>
      )}
    </Stack>
  );
}
