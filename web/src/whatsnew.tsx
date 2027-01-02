// Novedades de cada versión: se enseñan UNA vez por persona (se guarda en su cuenta) al entrar tras publicar.
//
// Para anunciar una versión nueva: añade una entrada AL PRINCIPIO de RELEASES con un id nuevo (fecha AAAA-MM-DD,
// o AAAA-MM-DD-2 si hay dos el mismo día), un título y 3-7 novedades. Cada novedad puede llevar `go` (la página a la
// que lleva al tocarla). Quien se da de alta después de la fecha no la ve (para esa persona todo es nuevo).
import { forwardRef, useCallback, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { dateFmt } from './format';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import Slide from '@mui/material/Slide';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { TransitionProps } from '@mui/material/transitions';
import CloseRounded from '@mui/icons-material/CloseRounded';
import AddCircleOutlineRounded from '@mui/icons-material/AddCircleOutlineRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import BatteryChargingFullRounded from '@mui/icons-material/BatteryChargingFullRounded';
import HealingRounded from '@mui/icons-material/HealingRounded';
import SpeedRounded from '@mui/icons-material/SpeedRounded';
import PoolRounded from '@mui/icons-material/PoolRounded';
import DirectionsBikeRounded from '@mui/icons-material/DirectionsBikeRounded';
import ChatBubbleOutlineRounded from '@mui/icons-material/ChatBubbleOutlineRounded';
import EditNotificationsOutlined from '@mui/icons-material/EditNotificationsOutlined';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import EventNoteRounded from '@mui/icons-material/EventNoteRounded';
import FitnessCenterRounded from '@mui/icons-material/FitnessCenterRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import TouchAppRounded from '@mui/icons-material/TouchAppRounded';
import FormatSizeRounded from '@mui/icons-material/FormatSizeRounded';
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import NewReleasesRounded from '@mui/icons-material/NewReleasesRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import WbSunnyRounded from '@mui/icons-material/WbSunnyRounded';
import RestaurantRounded from '@mui/icons-material/RestaurantRounded';
import BalanceRounded from '@mui/icons-material/BalanceRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import DashboardRounded from '@mui/icons-material/DashboardRounded';
import TodayRounded from '@mui/icons-material/TodayRounded';
import DateRangeRounded from '@mui/icons-material/DateRangeRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import { call, type Me } from './api';
import { DISPLAY, R, useResolvedMode } from './theme';
import { spotlight } from './spotlight';

type Color = { light: string; dark: string };
/** go = página a la que lleva; target = clave data-new del elemento que se resalta allí (ver spotlight.tsx). */
export interface Feature { icon: ReactNode; color: Color; title: string; body: string; go?: string; where?: string; target?: string }
export interface Release { id: string; date: string; title: string; subtitle: string; features: Feature[] }

const C = {
  blue: { light: '#1A73E8', dark: '#8AB4F8' }, teal: { light: '#00838F', dark: '#78D9EC' },
  orange: { light: '#E8710A', dark: '#FCAD70' }, purple: { light: '#9334E6', dark: '#D7AEFB' },
  green: { light: '#188038', dark: '#81C995' }, indigo: { light: '#5B5BD6', dark: '#AFADFF' }, red: { light: '#D93025', dark: '#F28B82' },
};

/** La más reciente primero. */
export const RELEASES: Release[] = [
  {
    id: '2027-01-02-3', date: '2027-01-02', title: 'Tu coach te pregunta', subtitle: 'Ahora también empieza él la conversación',
    features: [
      { icon: <ChatBubbleOutlineRounded />, color: C.green, title: 'Se interesa por ti',
        body: 'Si duermes mal, tienes una molestia o bates una marca, te escribe. Contestas con un toque y lo tiene en cuenta en tu plan.' },
      { icon: <EditNotificationsOutlined />, color: C.orange, title: 'Sin agobiar',
        body: 'Una pregunta al día como mucho y nunca de noche. En el móvil solo avisa si le dices que sí. Se apaga en el menú.' },
      { icon: <WbSunnyRounded />, color: C.blue, title: 'El tiempo, más claro', where: 'Entreno · Plan', go: 'plan', target: 'weather',
        body: 'La mejor hora para salir, arriba. Debajo, la semana de un vistazo.' },
    ],
  },
  {
    id: '2027-01-02-2', date: '2027-01-02', title: 'Un aire nuevo', subtitle: 'Los mismos datos, más claros de un vistazo',
    features: [
      { icon: <DashboardRounded />, color: C.blue, title: 'La cifra que importa',
        body: 'Una por pantalla, grande y hecha de puntos. Las demás, debajo y más pequeñas.' },
      { icon: <TaskAltRounded />, color: C.green, title: 'El título es la conclusión', where: 'Salud · Sueño', go: 'sueno',
        body: '«Dormiste poco», «Has subido muy de golpe»: lo sabes antes de mirar la gráfica.' },
      { icon: <TouchAppRounded />, color: C.orange, title: 'Un solo botón principal', where: 'Hoy', go: 'hoy',
        body: 'El verde es lo que toca hacer ahora. En Hoy, abrir tu entreno.' },
    ],
  },
  {
    id: '2027-01-02', date: '2027-01-02', title: 'Más limpia y al grano', subtitle: 'Menos texto y cada cosa en su sitio',
    features: [
      { icon: <DashboardRounded />, color: C.blue, title: 'Lo importante, primero',
        body: 'Un tamaño para cada cosa: título, cifra y nota. El verde y el rojo solo dicen si algo va bien o hay que mirarlo.' },
      { icon: <TaskAltRounded />, color: C.green, title: 'Menos texto',
        body: 'Fuera lo repetido. Si dudas de un dato, toca su «?». Los textos de la IA también son más cortos.' },
      { icon: <EventNoteRounded />, color: C.orange, title: 'Plan más corto', where: 'Entreno · Plan', go: 'plan',
        body: 'Arriba, la sesión de hoy. Las semanas pasadas y lo que sabe tu coach se abren cuando quieras.' },
    ],
  },
  {
    id: '2026-12-31', date: '2026-12-31', title: 'Nadar, pedalear y correr', subtitle: 'Runch ya es una app de triatlón',
    features: [
      { icon: <DirectionsBikeRounded />, color: C.blue, title: 'Bici con vatios', where: 'Entreno · Ritmos', go: 'ritmos', target: 'bike',
        body: 'Tu FTP y de dónde sale, tus zonas de potencia, tus mejores vatios y tus kilómetros. Si haces el test de 20 minutos, todo se ajusta al momento.' },
      { icon: <PoolRounded />, color: C.teal, title: 'Natación más fina', where: 'Entreno · Ritmos', go: 'ritmos', target: 'swim',
        body: 'Tu ritmo umbral sale de tus mejores 400, 750, 1.000 o 1.500 m de verdad, aunque vayan dentro de un nado más largo.' },
      { icon: <EmojiEventsRounded />, color: C.red, title: 'Página de triatlón', where: 'Entreno · Ritmos', go: 'ritmos',
        body: 'Si haces al menos dos de las tres disciplinas: lo que harías hoy en cada distancia, cómo repartes el tiempo, tu forma en cada deporte y tus carreras tramo a tramo.' },
      { icon: <EventNoteRounded />, color: C.orange, title: 'Planes de triatlón', where: 'Entreno · Plan', go: 'plan',
        body: 'Sprint, olímpico, media y larga distancia, con sesiones de nado, bici y transición. Los entrenos de bici van al reloj con tus vatios.' },
      { icon: <TaskAltRounded />, color: C.green, title: 'Cada deporte en su unidad', where: 'Entreno · Actividades', go: 'entreno',
        body: 'Bici en km/h y vatios, natación en minutos por 100 m, récords por deporte y un filtro para ver solo el que quieras.' },
      { icon: <BalanceRounded />, color: C.purple, title: 'Carga más justa', where: 'Entreno · Actividades', go: 'entreno',
        body: 'Las salidas en bici sin pulso ya cuentan (con tus vatios) y las sesiones grabadas dos veces cuentan una. Tu forma y tu fatiga pueden cambiar un poco.' },
      { icon: <DashboardRounded />, color: C.blue, title: 'Diseño más limpio y fluido',
        body: 'Mismas esquinas y mismos espacios en todas las pantallas. La cabecera y la barra de abajo son de cristal, y la barra se mueve como el agua: prueba a arrastrar el dedo por ella. Y si un texto de la IA te sirve (o no), díselo con 👍 o 👎.' },
      { icon: <BoltRounded />, color: C.orange, title: 'Abre más rápido',
        body: 'Todas las pantallas aparecen antes, también con mala cobertura. Puedes ampliar con dos dedos lo que quieras leer mejor, y el aviso de la mañana ya dice tu preparación en el título.' },
      { icon: <TouchAppRounded />, color: C.green, title: 'Más cómoda con el dedo',
        body: 'Letra más grande, botones más fáciles de tocar y nombres de entreno completos. En tu menú puedes actualizar los datos y apagar el aviso de la mañana cuando quieras.' },
      { icon: <FormatSizeRounded />, color: C.blue, title: 'La letra, a tu tamaño',
        body: 'En el iPhone, Runch usa el tamaño de texto que tengas en Ajustes → Pantalla y brillo. Si lo cambias, la app cambia contigo.' },
    ],
  },
  {
    id: '2026-11-14', date: '2026-11-14', title: 'Un resumen al abrir', subtitle: 'Cómo vas hoy, entrenos al día y Comida más rápida',
    features: [
      { icon: <AutoAwesomeRounded />, color: C.orange, title: 'Resumen del día al abrir',
        body: 'Al entrar, un mensaje con IA te cuenta cómo vas hoy, lo que has hecho y una valoración, con un paso para lo que queda de día. Cambia por la mañana, la tarde y la noche, y lo reabres desde el menú.' },
      { icon: <FitnessCenterRounded />, color: C.green, title: 'Actualizar un entreno con Garmin',
        body: 'Dentro de un entreno, «Actualizar con Garmin» vuelve a bajarlo entero. Si cambias pesos o repeticiones en la app de Garmin, aquí aparecen.' },
      { icon: <RestaurantRounded />, color: C.blue, title: 'Comida más rápida',
        body: 'Sale al instante con lo último que viste y se refresca por detrás.' },
    ],
  },
  {
    id: '2026-11-11', date: '2026-11-11', title: 'Apunta con un toque', subtitle: 'Atajos en la portada y una cabecera más ligera',
    features: [
      { icon: <AddCircleOutlineRounded />, color: C.green, title: 'Atajos en Hoy', target: 'shortcuts', where: 'Hoy', go: 'hoy',
        body: 'Una fila de botones para apuntar sin buscar: una comida, tu entreno de hoy, tu ánimo, una molestia, la compra o una pregunta al coach.' },
      { icon: <DashboardRounded />, color: C.blue, title: 'Cabecera que se difumina',
        body: 'Ya no tiene línea ni borde: lo que pasa por debajo se va desenfocando poco a poco, como en las apps del iPhone.' },
      { icon: <LockOutlined />, color: C.purple, title: 'Nueva pantalla de entrada',
        body: 'La página para entrar en Runch estrena diseño, a juego con el resto de la app.' },
    ],
  },
  {
    id: '2026-11-10-2', date: '2026-11-10', title: 'Runch se viste de olivo', subtitle: 'Colores nuevos y todo en su sitio en el móvil',
    features: [
      { icon: <BalanceRounded />, color: C.green, title: 'Colores nuevos',
        body: 'Verde olivo para Runch, y cada sección con el suyo: lavanda en Salud, pistacho en Entreno y azul mar en Análisis.' },
      { icon: <DashboardRounded />, color: C.blue, title: 'Cabecera de cristal',
        body: 'Se queda siempre arriba y deja ver el contenido al pasar. La hora y la batería van encima de la app (si la tienes instalada, quítala y vuelve a añadirla a la pantalla de inicio).' },
      { icon: <TaskAltRounded />, color: C.green, title: 'Sin zooms ni saltos',
        body: 'La pantalla ya no se acerca al tocar ni al escribir, y nada se mueve cuando no toca.' },
      { icon: <AutoAwesomeRounded />, color: C.orange, title: 'Chat más cómodo',
        body: 'Al llegar la respuesta la lees desde el principio, y con el teclado abierto el chat se queda justo encima.' },
    ],
  },
  {
    id: '2026-11-10', date: '2026-11-10', title: 'Tu plan, al detalle', subtitle: 'Cada entreno por partes y tus opciones de llegar',
    features: [
      { icon: <TaskAltRounded />, color: C.orange, title: 'Cada entreno, por partes', where: 'Entreno · Plan', go: 'plan',
        body: 'Toca cualquier sesión: perfil de intensidad, calentamiento, series, recuperaciones y vuelta a la calma con su ritmo, pulso y duración.' },
      { icon: <SwapHorizRounded />, color: C.blue, title: 'Hacerlo hoy', where: 'Entreno · Plan', go: 'plan',
        body: '¿Te saltaste un entreno o quieres repetirlo? Ábrelo y pulsa «Hacerlo hoy»: sustituye lo de hoy y se puede deshacer.' },
      { icon: <SpeedRounded />, color: C.green, title: 'Tus opciones', where: 'Hoy', go: 'hoy',
        body: 'Cada día, la probabilidad real de llegar a tu tiempo objetivo según tu nivel, lo que cumples el plan y lo que falta.' },
      { icon: <DashboardRounded />, color: C.orange, title: 'Menos pestañas', where: 'Entreno y Salud',
        body: 'Tus récords están ahora en Entreno; tu año en actividad y el peso, en Salud → Actividad.' },
    ],
  },
  {
    id: '2026-11-09-2', date: '2026-11-09', title: 'Lo importante, primero', subtitle: 'Qué mirar hoy, de un vistazo',
    features: [
      { icon: <TaskAltRounded />, color: C.orange, title: 'Lo importante', where: 'Arriba de cada página', go: 'sueno',
        body: '2-3 datos clave arriba de cada página. Nota en terracota: míralo primero. En verde: vas bien.' },
      { icon: <AutoAwesomeRounded />, color: C.blue, title: 'Tu último entreno', where: 'Hoy · Resumen', go: 'hoy',
        body: 'Los datos clave de tu última sesión y un comentario de la IA: cómo fue frente a las parecidas y qué hacer ahora.' },
      { icon: <SpeedRounded />, color: C.green, title: 'VO2max más fiable', where: 'Entreno', go: 'entreno',
        body: 'Ahora solo cuenta el de tus carreras: las caminatas daban estimaciones que no valían.' },
    ],
  },
  {
    id: '2026-11-09', date: '2026-11-09', title: 'Hoy, más limpio', subtitle: 'Lo importante de un vistazo; el resto, a un toque',
    features: [
      { icon: <DashboardRounded />, color: C.orange, title: 'Resumen', where: 'Hoy · Resumen', go: 'hoy',
        body: 'Tu preparación, la sesión del plan, pasos, sueño, energía y cómo estás. Nada más.' },
      { icon: <TodayRounded />, color: C.blue, title: 'Tu día', where: 'Hoy · Tu día', go: 'dia',
        body: 'Los consejos del coach, tu día hora a hora, tus métricas y la comida.' },
      { icon: <DateRangeRounded />, color: C.green, title: 'Semana', where: 'Hoy · Semana', go: 'semana',
        body: 'Tus objetivos, cómo fue la semana pasada y tus últimas actividades.' },
    ],
  },
  {
    id: '2026-11-03-4', date: '2026-11-03', title: 'Tu compra de la semana', subtitle: 'Un menú para tu entreno y la lista del súper',
    features: [
      { icon: <ShoppingCartRounded />, color: C.orange, title: 'Menú según tu plan', target: 'shopping', where: 'Salud · Comida · Menú y compra', go: 'compra',
        body: 'El coach te propone 7 días de comidas sencillas, con más hidratos alrededor de la tirada larga y las series.' },
      { icon: <ReceiptLongRounded />, color: C.green, title: 'La lista, con precios', target: 'shopping', where: 'Salud · Comida · Menú y compra', go: 'compra',
        body: 'Productos reales de Mercadona (con su permiso): cuánto coger, el precio, el total y el enlace a cada uno.' },
      { icon: <SwapHorizRounded />, color: C.indigo, title: 'A tu manera', where: 'Salud · Comida · Menú y compra', go: 'compra',
        body: 'Personas, comidas, vegetariano, sin lactosa, sin gluten o sin pescado y presupuesto. Cambia productos y comparte la lista.' },
    ],
  },
  {
    id: '2026-11-03-3', date: '2026-11-03', title: 'Tu comida, con una foto', subtitle: 'Lo que comes frente a lo que gastas',
    features: [
      { icon: <RestaurantRounded />, color: C.teal, title: 'Haz una foto y listo', target: 'food', where: 'Salud · Comida', go: 'comida',
        body: 'La IA estima alimentos, gramos, calorías y macros. Puedes corregirlo todo o repetir una comida con un toque.' },
      { icon: <BalanceRounded />, color: C.green, title: 'Comido frente a gastado', target: 'food', where: 'Salud · Comida', go: 'comida',
        body: 'Tu día y tu tendencia frente a lo que gastas según el reloj, con la proteína por kilo y un objetivo opcional.' },
      { icon: <LockOutlined />, color: C.indigo, title: 'Tú decides', where: 'Salud · Comida', go: 'comida',
        body: 'Está apagado hasta que lo activas. La foto no se guarda: solo los datos. Y si quieres, ocultas las calorías.' },
    ],
  },
  {
    id: '2026-11-03-2', date: '2026-11-03', title: 'Tu plan, a tu medida', subtitle: 'Con tu tiempo y con el tiempo que hará',
    features: [
      { icon: <ScheduleRounded />, color: C.blue, title: 'Tu tiempo, día a día', target: 'availability', where: 'Entreno · Plan', go: 'plan',
        body: 'Dile al coach cuánto tienes cada día (hoy 2 h, mañana 45 min) y ajusta la carga para que cada sesión quepa.' },
      { icon: <WbSunnyRounded />, color: C.orange, title: 'El plan mira el tiempo que hará', target: 'weather', where: 'Entreno · Plan', go: 'plan',
        body: 'Elige tu ciudad: con calor, lluvia o viento el coach cambia el día o la hora y te dice la mejor franja para salir.' },
    ],
  },
  {
    id: '2026-11-02-2', date: '2026-11-02', title: 'Ahora somos Runch', subtitle: 'Mismo coach, nombre nuevo',
    features: [
      { icon: <AutoAwesomeRounded />, color: C.orange, title: 'Nuevo nombre: Runch', where: 'Hoy', go: 'hoy',
        body: 'Run + brunch: correr, recuperar y disfrutarlo. Tus datos, tu plan y tu coach siguen exactamente igual.' },
      { icon: <NewReleasesRounded />, color: C.blue, title: 'Si tienes la app instalada', where: 'Menú',
        body: 'El icono de tu pantalla de inicio puede seguir con el nombre antiguo. Bórralo y vuelve a instalarla desde el menú.' },
    ],
  },
  {
    id: '2026-11-02', date: '2026-11-02', title: 'Novedades', subtitle: 'Tu entreno, más a tu medida',
    features: [
      { icon: <BatteryChargingFullRounded />, color: C.blue, title: 'Tu energía de ahora', target: 'energy', where: 'Hoy', go: 'hoy',
        body: 'La Body Battery que tienes en este momento, con la hora del último dato del reloj y tu día hora a hora.' },
      { icon: <HealingRounded />, color: C.teal, title: '¿Cómo te encuentras?', target: 'checkin', where: 'Hoy', go: 'hoy',
        body: 'Apunta tu ánimo, las agujetas y las molestias. Tu coach las tiene en cuenta para el día y el plan.' },
      { icon: <SpeedRounded />, color: C.orange, title: 'Tus ritmos y zonas', target: 'paces', where: 'Entreno · Ritmos', go: 'ritmos',
        body: 'Ritmos de entreno según tu nivel real. El plan y el reloj se actualizan solos cuando mejoras.' },
      { icon: <PoolRounded />, color: C.teal, title: 'Natación', target: 'swim', where: 'Entreno · Ritmos', go: 'ritmos',
        body: 'Tu ritmo umbral por 100 m, zonas, metros por semana y SWOLF. Con un test de 400 + 200 m.' },
      { icon: <FitnessCenterRounded />, color: C.purple, title: 'Gimnasio', target: 'gym', where: 'Entreno · Gimnasio', go: 'gimnasio',
        body: 'Tu 1RM estimado por ejercicio, series por músculo cada semana y tus récords.' },
      { icon: <TaskAltRounded />, color: C.green, title: 'Cómo cumples el plan', target: 'compliance', where: 'Entreno · Plan', go: 'plan',
        body: 'Cada sesión te dice cuánto hiciste frente a lo previsto y si fuiste más rápido o más lento.' },
      { icon: <CalendarMonthRounded />, color: C.indigo, title: 'El plan en tu calendario', target: 'calendar', where: 'Entreno · Plan', go: 'plan',
        body: 'Suscríbete desde Google Calendar, el iPhone u Outlook y verás cada sesión con sus ritmos.' },
    ],
  },
];

export const LATEST = RELEASES[0];
const LOCAL = 'gs-seen-release';

const SlideUp = forwardRef(function SlideUp(props: TransitionProps & { children: ReactElement }, ref: React.Ref<unknown>) {
  return <Slide direction="up" ref={ref} {...props} />;
});

const readLocal = () => { try { return localStorage.getItem(LOCAL); } catch { return null; } };
const writeLocal = (id: string) => { try { localStorage.setItem(LOCAL, id); } catch { /* sin almacenamiento */ } };

const releaseTs = (r: Release) => new Date(`${r.date}T00:00:00`).getTime() / 1000;

/** Versiones que aún no ha visto (la más reciente primero). Quien llegó después de una versión no la ve. */
export function pending(me: Me | null, local: string | null = readLocal()): Release[] {
  if (!me) return [];  // sin cuenta (p. ej. abierta como archivo): no molestar
  const seen = [me.seenRelease ?? '', local ?? ''].sort().pop() ?? '';
  return RELEASES.filter((r) => r.id > seen && !(me.since && me.since >= releaseTs(r) + 86400));
}

/** ¿Hay que enseñarle novedades? Una vez por persona y versión. */
export function shouldShow(me: Me | null, local: string | null = readLocal()): boolean {
  return pending(me, local).length > 0;
}

/** Pantalla de novedades. Se abre sola la primera vez y desde el menú ("Novedades"). */
export function WhatsNew({ me, go, ready }: { me: Me | null; go: (k: string) => void; ready: boolean }) {
  const mode = useResolvedMode();
  const full = useMediaQuery('(max-width:599px)');
  const [open, setOpen] = useState(false);
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    if (ready && shouldShow(me)) { setOpen(true); setAuto(true); }
  }, [ready, me]);
  useEffect(() => {
    const on = () => { setAuto(false); setOpen(true); };
    window.addEventListener('open-whatsnew', on);
    return () => window.removeEventListener('open-whatsnew', on);
  }, []);

  const close = useCallback((f?: Feature) => {
    setOpen(false);
    if (auto) {
      writeLocal(LATEST.id);
      call('./api/whatsnew/seen', { release: LATEST.id }).catch(() => { /* se queda guardado en este dispositivo */ });
    }
    if (f?.go) {
      setTimeout(() => {
        go(f.go!);
        // cuando la página ya está pintada, se baja hasta la novedad y se resalta
        if (f.target) setTimeout(() => spotlight({ target: f.target!, title: f.title, body: f.body }), 450);
      }, 200);
    }
  }, [auto, go]);

  // Al abrirse sola: todas las versiones pendientes juntas (la más reciente manda en la cabecera). Desde el menú: la última.
  const list = auto ? pending(me) : [];
  const r: Release = list.length > 1 ? { ...list[0], features: list.flatMap((x) => x.features) } : LATEST;
  return (
    <Dialog open={open} onClose={() => close()} fullScreen={full} slots={{ transition: SlideUp }} scroll="paper"
      aria-labelledby="whatsnew-title"
      slotProps={{ paper: { sx: { borderRadius: full ? 0 : R.dialog, maxWidth: 520, width: '100%', overflow: 'hidden',
        display: 'flex', flexDirection: 'column', maxHeight: full ? 'none' : 'calc(100% - 48px)',
        ...(full ? { position: 'fixed', inset: 0, height: 'auto', m: 0 } : {}) } } }}>
      {/* cabecera */}
      <Box sx={{ position: 'relative', flexShrink: 0, px: 'var(--edge)', pt: full ? 'calc(env(safe-area-inset-top) + 28px)' : 3, pb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Typography variant="overline" color="textSecondary" component="p">
            Novedades · {dateFmt(new Date(`${r.date}T00:00:00`), { day: 'numeric', month: 'long' })}
          </Typography>
          <IconButton onClick={() => close()} aria-label="Cerrar"><CloseRounded /></IconButton>
        </Box>
        <Typography id="whatsnew-title" component="h2" sx={{ mt: 2, fontSize: { xs: 32, sm: 36 }, fontWeight: DISPLAY, lineHeight: 1.15, letterSpacing: '-0.02em', textWrap: 'balance' }}>{r.title}</Typography>
        <Typography color="textSecondary" sx={{ mt: 1 }}>{r.subtitle}</Typography>
      </Box>

      {/* novedades */}
      <Box sx={{ flex: 1, overflowY: 'auto', px: 'var(--edge)', pb: 1 }}>
        {r.features.map((f, i) => (
          <ButtonBase key={f.title} onClick={() => close(f)} disabled={!f.go}
            sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, py: 2.5, borderTop: '1px solid var(--hair)', textAlign: 'left', width: '100%',
              animation: open ? `wnIn .45s ${0.08 + i * 0.05}s both cubic-bezier(.2,.8,.2,1)` : 'none',
              '@keyframes wnIn': { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'none' } } }}>
            <Box aria-hidden sx={{ display: 'flex', flexShrink: 0, color: f.color[mode], '& svg': { fontSize: 26 } }}>{f.icon}</Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ lineHeight: 1.3 }}>{f.title}</Typography>
              <Typography variant="body2" color="textSecondary" sx={{ mt: 0.5, textWrap: 'pretty' }}>{f.body}</Typography>
            </Box>
            {f.go && <ChevronRightRounded sx={{ color: 'text.secondary', alignSelf: 'center', flexShrink: 0 }} />}
          </ButtonBase>
        ))}
      </Box>

      {/* botón */}
      <Box sx={{ flexShrink: 0, px: 'var(--edge)', pt: 1.5, pb: full ? 'calc(env(safe-area-inset-bottom) + 24px)' : 3 }}>
        <Button fullWidth variant="contained" size="large" onClick={() => close()}>Continuar</Button>
      </Box>
    </Dialog>
  );
}
