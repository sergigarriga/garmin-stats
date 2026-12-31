// Ventanas que casi nunca se abren (cuenta, administración, suscripción, bienvenida): llegan después de la primera pantalla.
import { AdminDialog, DeleteAccountDialog, GarminKeyDialog } from './account';
import type { Me } from './api';
import { Replay } from './early';
import { GoogleHealthDialog } from './googleHealth';
import { PlanDialog } from './plan';
import { WelcomeTour } from './tour';

export type DialogKey = 'admin' | 'key' | 'delete' | 'google';

export default function Extras({ dialog, close, me, refreshMe, onInfo }: {
  dialog: DialogKey | null; close: () => void; me: Me | null; refreshMe: () => void; onInfo: (t: string) => void;
}) {
  return (
    <>
      <AdminDialog open={dialog === 'admin'} onClose={close} />
      <GarminKeyDialog open={dialog === 'key'} onClose={close} onDone={() => { refreshMe(); onInfo('Clave guardada: actualizando tus datos de Garmin…'); }} />
      <DeleteAccountDialog open={dialog === 'delete'} onClose={close} />
      <GoogleHealthDialog open={dialog === 'google'} onClose={close} me={me} onChanged={onInfo} />
      <WelcomeTour me={me} />
      <PlanDialog /><Replay name="open-plan" />
    </>
  );
}
