// La compra: el menú por días, la nutrición, la presentación y preparar otro menú.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import { toDate } from '../data';
import { dateLong, int } from '../format';
import { useResolvedMode } from '../theme';
import { CARD_SX, IconBubble } from '../ui';
import { COLOR } from './ShoppingEntry';
import { Alert, type Plan, type Nutrition, type ShoppingView, MEAL_LABEL, DIETS, money, num, SESSION } from './Shopping';

// ------------------------------------------------------------------ menú y nutrición
export function MenuDays({ plan, hide }: { plan: Plan; hide: boolean }) {
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
      {plan.days.map((d) => (
        <Card key={d.date} sx={{ ...CARD_SX }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1 }}>
            <Typography variant="subtitle1" sx={{ '&::first-letter': { textTransform: 'uppercase' } }}>{dateLong(toDate(d.date))}</Typography>
            {d.sessions.map((s, i) => (
              <Chip key={i} size="small" icon={['long', 'tempo', 'intervals', 'race'].includes(s.type) ? <BoltRounded /> : undefined}
                label={`${SESSION[s.type] ?? s.title ?? s.type}${s.km ? ` ${num(s.km)} km` : ''}`}
                color={['long', 'tempo', 'intervals', 'race'].includes(s.type) ? 'warning' : 'default'} variant="outlined" />
            ))}
          </Stack>
          {d.focus && <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>{d.focus}</Typography>}
          <Stack spacing={1}>
            {d.meals.map((m, i) => (
              <Box key={i}>
                <Typography variant="caption" color="textSecondary" sx={{ fontWeight: 600 }}>{MEAL_LABEL[m.meal] ?? m.meal}</Typography>
                <Typography sx={{ overflowWrap: 'anywhere' }}>{m.dish}</Typography>
                <Typography variant="body2" color="textSecondary" sx={{ overflowWrap: 'anywhere' }}>
                  {m.portion}{m.note ? ` · ${m.note}` : ''}
                </Typography>
              </Box>
            ))}
          </Stack>
          <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 1 }}>
            Por persona, aprox.: {!hide && d.kcal_per_person ? `${int(d.kcal_per_person)} kcal · ` : ''}{int(d.protein_g_per_person)} g de proteína
          </Typography>
        </Card>
      ))}
    </Box>
  );
}

export function NutritionCard({ n, hide, people }: { n: Nutrition; hide: boolean; people: number }) {
  const rows: [string, string][] = [];
  if (!hide && n.kcalDay != null) rows.push(['Energía de lo planificado', `${int(n.kcalDay)} kcal al día`]);
  if (n.proteinDay != null) rows.push(['Proteína', `${int(n.proteinDay)} g al día`]);
  if (n.carbsDay != null) rows.push(['Hidratos', `${int(n.carbsDay)} g al día`]);
  if (n.fatDay != null) rows.push(['Grasa', `${int(n.fatDay)} g al día`]);
  return (
    <Card sx={{ ...CARD_SX }}>
      <Typography variant="subtitle2" color="textSecondary">Por persona y día{people > 1 ? ` (repartido entre ${people})` : ''}</Typography>
      <Stack spacing={1} sx={{ mt: 1 }}>
        {rows.map(([k, val]) => (
          <Stack key={k} direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
            <Typography color="textSecondary">{k}</Typography><Typography sx={{ fontWeight: 600, textAlign: 'right' }}>{val}</Typography>
          </Stack>
        ))}
      </Stack>
      <Divider sx={{ my: 1.5 }} />
      {!hide && n.targetMealsKcalDay != null && (
        <Typography variant="body2" sx={{ mb: 0.5 }}>
          Tu referencia para estas comidas: unas {int(n.targetMealsKcalDay)} kcal al día ({Math.round(n.mealsShare * 100)} % de {int(n.targetKcalDay)} kcal; el resto, con lo que piques).
        </Typography>
      )}
      {n.proteinRefG && <Typography variant="body2" sx={{ mb: 0.5 }}>Proteína de referencia para quien entrena: {n.proteinRefG[0]}-{n.proteinRefG[1]} g al día.</Typography>}
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>
        Con la nutrición de {n.linesWithData} de {n.lines} productos (los demás no tienen datos fiables).
        {!hide && n.aiKcalDay ? ` La IA lo estima en ~${int(n.aiKcalDay)} kcal y ${int(n.aiProteinDay)} g de proteína.` : ''} Es orientativo, no un consejo médico.
      </Typography>
    </Card>
  );
}

// ------------------------------------------------------------------ portada (apagado) y estados
export function Intro({ onEnable }: { onEnable: () => Promise<void> }) {
  const mode = useResolvedMode() as 'light' | 'dark';
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const points = [
    'El coach te propone un menú de 7 días según tu plan: más hidratos antes y después de la tirada larga y las series.',
    'Lo convierte en tu lista de la compra con productos reales de Mercadona, cuánto coger, el precio y el total.',
    'Cambia un producto por otro, quita lo que ya tienes y copia o comparte la lista.',
    'Tú eliges personas, comidas, si es vegetariano, sin lactosa, sin gluten o sin pescado, y un presupuesto.',
  ];
  return (
    <Card sx={{ ...CARD_SX, maxWidth: 640 }}>
      <IconBubble color={COLOR[mode]} size={48}><ShoppingCartRounded /></IconBubble>
      <Typography variant="h5" sx={{ mt: 2 }}>Tu compra de la semana</Typography>
      <Stack component="ul" spacing={1} sx={{ pl: 2.5, my: 2, color: 'text.secondary' }}>
        {points.map((p) => <li key={p}><Typography>{p}</Typography></li>)}
      </Stack>
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mb: 2 }}>
        Cada menú gasta unos 5-8 céntimos de tu IA del mes. Es una propuesta orientativa, no un consejo médico.
      </Typography>
      <Button data-new="shopping" variant="contained" disableElevation size="large" disabled={busy} sx={{ px: 3 }}
        onClick={async () => { setBusy(true); setErr(null); try { await onEnable(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>
        Activar el menú semanal
      </Button>
      {err && <Typography color="error" variant="body2" sx={{ mt: 1.5 }}>No se ha podido activar: {err}</Typography>}
    </Card>
  );
}

export function Generate({ v, act, again }: { v: ShoppingView; act: (p: string, b: unknown) => Promise<ShoppingView>; again?: boolean }) {
  const [start, setStart] = useState<'today' | 'monday'>(new Date().getDay() >= 4 || new Date().getDay() === 0 ? 'monday' : 'today');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = v.prefs;
  const diet = DIETS.filter((d) => p.diet[d.k]).map((d) => d.label.toLowerCase());
  const go = async () => { setBusy(true); setErr(null); try { await act('generate', { start }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <Card sx={{ ...CARD_SX }}>
      <Typography sx={{ fontWeight: 600 }}>{again ? 'Preparar otro menú' : 'Prepara tu menú de la semana'}</Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mt: 0.5 }}>
        {p.people} {p.people === 1 ? 'persona' : 'personas'} · {p.meals.map((m) => MEAL_LABEL[m].toLowerCase()).join(', ')}
        {diet.length ? ` · ${diet.join(', ')}` : ''}{p.budget ? ` · hasta ${money(p.budget)}` : ''}{p.cooking === 'rapido' ? ' · cocina rápida' : ''}
      </Typography>
      <ToggleButtonGroup exclusive size="small" value={start} onChange={(_, s) => s && setStart(s)}
        sx={{ mt: 1.5 }}>
        <ToggleButton value="today">Desde hoy</ToggleButton>
        <ToggleButton value="monday">Desde el lunes</ToggleButton>
      </ToggleButtonGroup>
      {err && <Alert severity="warning" sx={{ mt: 1.5 }}>{err}</Alert>}
      {v.budgetOver && <Alert severity="info" sx={{ mt: 1.5 }}>Has llegado al tope de IA de este mes: el menú vuelve el día 1.</Alert>}
      <Box>
        <Button data-new="shopping" variant="contained" disableElevation size="large" startIcon={<AutoAwesomeRounded />} onClick={go} disabled={busy || v.budgetOver}
          sx={{ mt: 2, px: 3 }}>{again ? 'Nuevo menú' : 'Preparar mi menú'}</Button>
      </Box>
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 1 }}>Tarda menos de un minuto. Unos 5-8 céntimos de tu IA.</Typography>
    </Card>
  );
}
