// Avisos y ventanas (novedades, resumen del día, cuenta, administración, suscripción, bienvenida): llegan después de la primera pantalla.
import Snackbar from '@mui/material/Snackbar';
import { AdminDialog, DeleteAccountDialog, GarminKeyDialog } from './account';
import type { Me } from './api';
import { DailyBrief } from './brief';
import type { GarminData } from './data';
import { Replay } from './early';
import { GoogleHealthDialog } from './googleHealth';
import { PlanDialog } from './plan';
import { Spotlight } from './spotlight';
import { R } from './theme';
import { WelcomeTour } from './tour';
import { WhatsNew } from './whatsnew';

export type DialogKey = 'admin' | 'key' | 'delete' | 'google';

// Avisos abajo, por encima de la barra de navegación del móvil: arriba quedaban tapados por la cabecera y la hora.
const ABOVE_NAV = { bottom: 'calc(max(10px, env(safe-area-inset-bottom) - 12px) + 76px) !important' };

export default function Extras({ dialog, close, me, refreshMe, go, data, hasData, mobile, info, onInfo, fresh, clearFresh }: {
  dialog: DialogKey | null; close: () => void; me: Me | null; refreshMe: () => void; go: (k: string) => void;
  data?: GarminData; hasData: boolean; mobile: boolean; info: string | null; onInfo: (t: string | null) => void; fresh: boolean; clearFresh: () => void;
}) {
  return (
    <>
      <AdminDialog open={dialog === 'admin'} onClose={close} />
      <GarminKeyDialog open={dialog === 'key'} onClose={close} onDone={() => { refreshMe(); onInfo('Clave guardada: actualizando tus datos de Garmin…'); }} />
      <DeleteAccountDialog open={dialog === 'delete'} onClose={close} />
      <GoogleHealthDialog open={dialog === 'google'} onClose={close} me={me} onChanged={onInfo} />
      <WelcomeTour me={me} />
      <PlanDialog /><Replay name="open-plan" />
      <WhatsNew me={me} go={go} ready={!!me} /><Replay name="open-whatsnew" />
      <DailyBrief name={me?.name} ready={hasData && me?.status === 'active'} hasData={hasData} entitled={me?.entitled ?? true} data={data} go={go} />
      <Replay name="open-brief" />
      <Spotlight />
      <Snackbar open={!!info} autoHideDuration={9000} onClose={() => onInfo(null)} message={info}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ ...(mobile ? ABOVE_NAV : {}), '& .MuiSnackbarContent-root': { maxWidth: 520, fontSize: 14, lineHeight: 1.4, borderRadius: R.box } }} />
      <Snackbar open={fresh} autoHideDuration={4000} onClose={clearFresh} message="Datos actualizados"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={mobile ? ABOVE_NAV : undefined} />
    </>
  );
}
