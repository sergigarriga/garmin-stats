import { isoLocal, type GarminData } from '../data';

/** Lo que todas las vistas de "Hoy" necesitan: la fila de hoy y los datos en vivo del reloj. */
export function todayRows(data: GarminData) {
  const todayIso = isoLocal(new Date());
  const row = data.days.find((d) => d.d === todayIso);
  const latest = row?.rhr != null || row?.steps != null ? row : undefined;
  const night = row?.sleepH != null ? row : undefined;  // la noche lleva la fecha del día en que te despiertas
  const hrvDay = row?.hrv != null ? row : undefined;
  const live = data.live?.date === todayIso ? data.live : undefined;
  return { latest, night, hrvDay, live };
}
