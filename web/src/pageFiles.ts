/** Página (como sale en la dirección) → su archivo en src/pages. Lo usan la app, para abrir cada página, y la compilación, para que
 *  index.html pida ya el de la página con la que se abre. */
export const PAGE_FILES = {
  dia: 'TodayMore', semana: 'TodayMore', sueno: 'Sleep', corazon: 'Heart', actividad: 'Activity', comida: 'Food', compra: 'Shopping',
  entreno: 'Training', progreso: 'Training', plan: 'PlanPage', ritmos: 'Paces', gimnasio: 'Gym', analisis: 'Insights', act: 'ActivityDetail',
} as const;
