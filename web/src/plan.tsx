// «Tu plan»: qué plan tienes, qué incluye Runch Plus y el pago (Stripe Checkout) o la gestión de la suscripción
// (portal de Stripe). Se abre desde el menú y sola cuando una función es de pago (la API responde 402).
import { useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import CardGiftcardRounded from '@mui/icons-material/CardGiftcardRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import { call } from './account';
import { BRAND, BRAND_DARK, BRAND_INK, brandTint } from './brand/colors';

type Offer = 'monthly' | 'yearly' | 'founder';
export interface Billing {
  plan: 'comp' | 'free' | 'plus' | 'founder'; entitled: boolean; status?: string | null; periodEnd?: number | null;
  cancelAtEnd: boolean; interval?: 'month' | 'year' | null; trialEnd?: number | null; available: boolean; canManage: boolean;
  prices: Record<Offer, number>; offers: Offer[]; foundersLeft: number; freeAsksLeft: number; trialDays: number;
}

const eur = (v: number) => `${v.toFixed(2).replace('.', ',').replace(',00', '')} €`;
const day = (epoch: number) => new Date(epoch * 1000).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const FEATURES: { label: string; free: boolean | string }[] = [
  { label: 'Tus datos, gráficas, récords y detalle de cada entreno', free: true },
  { label: 'Textos del día', free: 'Básicos' },
  { label: 'Coach con IA: plan de entreno y ajuste cada semana', free: false },
  { label: 'Chat con tu coach', free: '3 de prueba' },
  { label: 'Resumen con IA al abrir la app', free: false },
  { label: 'Comida: análisis con foto o texto', free: false },
  { label: 'Menú semanal y lista de la compra', free: false },
];

export function PlanDialog() {
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [b, setB] = useState<Billing | null>(null);
  const [offer, setOffer] = useState<Offer>('yearly');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);

  const load = useCallback(() => call<Billing>('./api/billing').then((x) => {
    setB(x);
    setOffer((o) => (x.offers.includes('founder') && x.foundersLeft > 0 ? 'founder' : x.offers.length && !x.offers.includes(o) ? x.offers[0] : o));
  }).catch((e) => setErr((e as Error).message)), []);

  useEffect(() => {
    const on = (e: Event) => {
      setWhy((e as CustomEvent<string | undefined>).detail ?? null);
      setErr(null);
      setShowCompare(false);
      setOpen(true);
      load();
    };
    window.addEventListener('open-plan', on);
    return () => window.removeEventListener('open-plan', on);
  }, [load]);

  const go = async (path: 'checkout' | 'portal') => {
    setBusy(true); setErr(null);
    try {
      const r = await call<{ url: string }>(`./api/billing/${path}`, path === 'checkout' ? { offer } : {});
      window.location.href = r.url;
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  const paid = !!b && (b.plan === 'plus' || b.plan === 'founder') && b.entitled;
  const fullAccess = !!b && (paid || b.plan === 'comp');
  const showOffers = !!b && b.plan !== 'comp' && !paid;
  const perMonth = b ? b.prices.yearly / 12 : 0;
  const saving = b ? Math.round((1 - b.prices.yearly / (b.prices.monthly * 12)) * 100) : 0;
  const options: { key: Offer; title: string; price: string; sub: string; tag?: string }[] = !b ? [] : [
    { key: 'founder' as const, title: 'Fundadores', price: `${eur(b.prices.founder)}/mes`, sub: `Para siempre · quedan ${b.foundersLeft} plazas`, tag: 'Precio de lanzamiento' },
    { key: 'yearly' as const, title: 'Anual', price: `${eur(b.prices.yearly)}/año`, sub: `${eur(perMonth)} al mes`, tag: `Ahorras un ${saving} %` },
    { key: 'monthly' as const, title: 'Mensual', price: `${eur(b.prices.monthly)}/mes`, sub: 'Sin permanencia' },
  ].filter((o) => (b.available ? b.offers.includes(o.key) : true) && (o.key !== 'founder' || b.foundersLeft > 0 || !b.available));

  const badge = !b ? null
    : b.plan === 'comp' ? { label: 'Invitación', color: 'success' as const }
    : paid && b.status === 'past_due' ? { label: 'Pago pendiente', color: 'error' as const }
    : paid && b.cancelAtEnd ? { label: 'Cancelada', color: 'warning' as const }
    : paid ? { label: 'Activa', color: 'success' as const }
    : b.trialEnd ? { label: 'Prueba gratis', color: 'success' as const }
    : { label: 'Gratis', color: 'default' as const };

  const activeRate = !b || !paid ? null
    : b.plan === 'founder' ? `${eur(b.prices.founder)}/mes · para siempre`
    : b.interval === 'year' ? `${eur(b.prices.yearly)}/año`
    : `${eur(b.prices.monthly)}/mes`;

  return (
    <Dialog open={open} onClose={() => setOpen(false)} fullScreen={mobile}
      slotProps={{ paper: { sx: mobile ? {} : { borderRadius: '28px', width: '100%', maxWidth: 500 } } }}>
      <Box sx={{ p: { xs: 2.5, sm: 3.5 }, pt: { xs: 'calc(env(safe-area-inset-top) + 20px)', sm: 3.5 }, pb: { xs: 'calc(env(safe-area-inset-bottom) + 28px)', sm: 3.5 } }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2.5 }}>
          <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>Tu plan</Typography>
          <IconButton onClick={() => setOpen(false)} aria-label="Cerrar"><CloseRounded /></IconButton>
        </Stack>

        {!b && !err && <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box>}
        {why && showOffers && (
          <Alert icon={<LockOutlined fontSize="small" />} severity="info" sx={{ borderRadius: '16px', mb: 2.5 }}>{why}</Alert>
        )}

        {b && (
          <Stack spacing={2.5}>
            {/* Tarjeta del plan actual */}
            <Box sx={{ p: 2.25, borderRadius: '22px', border: '1px solid', borderColor: brandTint(24),
              background: `linear-gradient(135deg, ${brandTint(14)} 0%, ${brandTint(5)} 100%)` }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <Box sx={{ width: 44, height: 44, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: BRAND, color: '#fff', flexShrink: 0 }}>
                  {b.plan === 'comp' ? <CardGiftcardRounded /> : <AutoAwesomeRounded />}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 0.5 }}>
                    <Typography sx={{ fontWeight: 600, fontSize: 17 }}>
                      {b.plan === 'comp' ? 'Invitación: todo incluido'
                        : paid ? `Runch Plus${b.plan === 'founder' ? ' · Fundadores' : b.interval === 'year' ? ' · anual' : ' · mensual'}`
                        : b.trialEnd ? 'Prueba de Runch Plus' : 'Plan gratis'}
                    </Typography>
                    {badge && <Chip label={badge.label} size="small" color={badge.color} variant="filled"
                      sx={{ fontWeight: 600, height: 24, borderRadius: 999 }} />}
                  </Stack>
                  {!paid && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                      {b.plan === 'comp' ? 'Tienes Runch completo, sin pagar nada.'
                        : b.trialEnd ? `Todo incluido hasta el ${day(b.trialEnd)}.`
                        : 'Tus datos y gráficas, siempre gratis.'}
                    </Typography>
                  )}
                </Box>
              </Stack>

              {paid && (
                <>
                  <Divider sx={{ my: 1.75, borderColor: brandTint(18) }} />
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: BRAND_INK }}>{activeRate}</Typography>
                    {b.periodEnd && (
                      <Typography variant="body2" color="text.secondary">
                        {b.cancelAtEnd ? `Hasta el ${day(b.periodEnd)}` : `Renueva el ${day(b.periodEnd)}`}
                      </Typography>
                    )}
                  </Stack>
                </>
              )}
            </Box>

            {paid && b.status === 'past_due' && (
              <Alert severity="warning" sx={{ borderRadius: '16px' }}>
                No hemos podido cobrar la última cuota. Actualiza tu tarjeta desde «Gestionar suscripción» para no perder Plus.
              </Alert>
            )}

            {paid && b.canManage && (
              <Stack spacing={0.75}>
                <Button variant="outlined" fullWidth disabled={busy} onClick={() => go('portal')} startIcon={<TuneRounded />}
                  sx={{ borderRadius: 999, py: 1.25, fontWeight: 600, borderColor: brandTint(35), color: BRAND_INK,
                    '&:hover': { borderColor: BRAND, bgcolor: brandTint(6) } }}>
                  {busy ? 'Abriendo…' : 'Gestionar suscripción'}
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                  Cambia la tarjeta, descarga facturas o cancela cuando quieras.
                </Typography>
              </Stack>
            )}

            {/* Ofertas (gratis o prueba) */}
            {showOffers && (
              <Stack spacing={1.25}>
                {options.map((o) => {
                  const sel = o.key === offer;
                  return (
                    <ButtonBase key={o.key} onClick={() => setOffer(o.key)} aria-pressed={sel}
                      sx={{ display: 'flex', textAlign: 'left', font: 'inherit', p: 2, borderRadius: '20px', border: 2, gap: 1.5, alignItems: 'center',
                        borderColor: sel ? BRAND : 'divider', bgcolor: sel ? brandTint(8) : 'transparent', transition: 'border-color .15s, background-color .15s' }}>
                      <Box sx={{ width: 22, height: 22, borderRadius: '50%', border: 2, borderColor: sel ? BRAND : 'text.disabled', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                        {sel && <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: BRAND }} />}
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.25 }}>
                          <Typography sx={{ fontWeight: 600 }}>{o.title}</Typography>
                          {o.tag && <Box sx={{ px: 1, py: 0.25, borderRadius: 999, fontSize: 11, fontWeight: 700, fontFamily: theme.typography.fontFamily, bgcolor: BRAND, color: '#fff' }}>{o.tag}</Box>}
                        </Stack>
                        <Typography variant="body2" color="text.secondary">{o.sub}</Typography>
                      </Box>
                      <Typography sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{o.price}</Typography>
                    </ButtonBase>
                  );
                })}
                <Button variant="contained" disableElevation disabled={busy || !b.available} onClick={() => go('checkout')}
                  sx={{ borderRadius: 999, py: 1.5, fontSize: 16, fontWeight: 600, bgcolor: BRAND, color: '#fff', '&:hover': { bgcolor: BRAND_DARK } }}>
                  {!b.available ? 'Muy pronto' : busy ? 'Abriendo el pago…' : 'Pasar a Runch Plus'}
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                  {b.available ? 'Pago seguro con Stripe. IVA incluido. Cancelas cuando quieras desde aquí.'
                    : 'Los pagos aún no están abiertos. Te avisaremos en Novedades.'}
                </Typography>
              </Stack>
            )}

            {/* Qué incluye: para quien ya tiene Plus/cortesía, lista limpia; para quien está en gratis/prueba, comparativa */}
            {fullAccess ? (
              <Box sx={{ borderRadius: '20px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
                <Stack direction="row" sx={{ px: 2, py: 1.25, bgcolor: 'action.hover', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: 0.6 }}>Incluido en tu plan</Typography>
                  <Button size="small" onClick={() => setShowCompare((v) => !v)}
                    endIcon={<ExpandMoreRounded sx={{ transform: showCompare ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />}
                    sx={{ borderRadius: 999, fontSize: 12, color: 'text.secondary', textTransform: 'none', minWidth: 0 }}>
                    {showCompare ? 'Ocultar gratis' : 'Comparar con gratis'}
                  </Button>
                </Stack>
                <Collapse in={!showCompare}>
                  <Stack divider={<Divider />} sx={{ px: 2 }}>
                    {FEATURES.map((f) => (
                      <Stack key={f.label} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 1.15 }}>
                        <Box sx={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: brandTint(14), color: BRAND_INK, flexShrink: 0 }}>
                          <CheckRounded sx={{ fontSize: 15 }} />
                        </Box>
                        <Typography variant="body2" sx={{ flex: 1 }}>{f.label}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                </Collapse>
                <Collapse in={showCompare}>
                  <ComparisonTable />
                </Collapse>
              </Box>
            ) : (
              <Box sx={{ borderRadius: '20px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
                <ComparisonTable />
              </Box>
            )}
          </Stack>
        )}
        {err && <Alert severity="error" sx={{ borderRadius: '14px', mt: 2 }}>{err}</Alert>}
      </Box>
    </Dialog>
  );
}

function ComparisonTable() {
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'stretch', bgcolor: 'action.hover' }}>
        <Typography variant="overline" color="text.secondary" sx={{ flex: 1, px: 2, py: 1.1, fontWeight: 700, letterSpacing: 0.6 }}>Qué incluye</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ width: 84, display: 'grid', placeItems: 'center', fontWeight: 600 }}>Gratis</Typography>
        <Typography variant="caption" sx={{ width: 64, display: 'grid', placeItems: 'center', fontWeight: 700, color: BRAND_INK, bgcolor: brandTint(12) }}>Plus</Typography>
      </Stack>
      {FEATURES.map((f) => (
        <Stack key={f.label} direction="row" sx={{ alignItems: 'stretch', borderTop: 1, borderColor: 'divider' }}>
          <Typography variant="body2" sx={{ flex: 1, px: 2, py: 1.15, display: 'flex', alignItems: 'center' }}>{f.label}</Typography>
          <Box sx={{ width: 84, display: 'grid', placeItems: 'center', px: 0.5, color: 'text.disabled', flexShrink: 0 }}>
            {f.free === true ? <CheckRounded fontSize="small" sx={{ color: 'text.secondary' }} />
              : f.free === false ? <RemoveRounded fontSize="small" />
              : <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{f.free}</Typography>}
          </Box>
          <Box sx={{ width: 64, display: 'grid', placeItems: 'center', color: BRAND_INK, bgcolor: brandTint(6), flexShrink: 0 }}>
            <CheckRounded fontSize="small" />
          </Box>
        </Stack>
      ))}
    </Box>
  );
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
