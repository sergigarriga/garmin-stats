import { createTheme, useColorScheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import type {} from '@mui/x-charts/themeAugmentation';

/** Un color por categoría, como en Google Health / Fitbit. Tono claro y tono oscuro. */
export const CATEGORY = {
  activity: { light: '#188038', dark: '#81C995', label: 'Actividad' },
  heart: { light: '#D93025', dark: '#F28B82', label: 'Corazón' },
  sleep: { light: '#5B5BD6', dark: '#AFADFF', label: 'Sueño' },
  stress: { light: '#C26401', dark: '#FDD663', label: 'Estrés' },
  recovery: { light: '#00838F', dark: '#78D9EC', label: 'Recuperación' },
  energy: { light: '#1A73E8', dark: '#8AB4F8', label: 'Energía' },
  training: { light: '#E8710A', dark: '#FCAD70', label: 'Entreno' },
} as const;
export type Category = keyof typeof CATEGORY;

/** Fases del sueño: de más profunda (oscuro) a más ligera (claro); despierto aparte. */
export const SLEEP_STAGES = {
  light: { deep: '#3B3BA8', rem: '#7C7CF0', light: '#B9B8FF', awake: '#F6AE2D' },
  dark: { deep: '#6E6CFF', rem: '#A3A1FF', light: '#D4D3FF', awake: '#FDD663' },
};

/** Zonas de pulso con la convención de Garmin (gris, azul, verde, naranja, rojo). */
export const ZONES = {
  light: ['#9AA0A6', '#1A73E8', '#188038', '#E8710A', '#D93025'],
  dark: ['#BDC1C6', '#8AB4F8', '#81C995', '#FCAD70', '#F28B82'],
};

/** Zonas de potencia (7, Coggan): las de pulso con amarillo en medio y morado para el sprint. */
export const POWER_ZONES = {
  light: ['#80868B', '#1A73E8', '#188038', '#B06000', '#E8710A', '#D93025', '#9334E6'],
  dark: ['#BDC1C6', '#8AB4F8', '#81C995', '#FDD663', '#FCAD70', '#F28B82', '#D7AEFB'],
};

/** Colores de cada deporte, en orden fijo. */
export const SPORTS: Record<string, { light: string; dark: string }> = {
  Correr: { light: '#E8710A', dark: '#FCAD70' },
  Cinta: { light: '#F6AE2D', dark: '#FDD663' },
  Bici: { light: '#1A73E8', dark: '#8AB4F8' },
  Natación: { light: '#00838F', dark: '#78D9EC' },
  Triatlón: { light: '#C5221F', dark: '#F28B82' },
  Fuerza: { light: '#9334E6', dark: '#D7AEFB' },
  Caminar: { light: '#188038', dark: '#81C995' },
  Otros: { light: '#80868B', dark: '#BDC1C6' },
};

/**
 * Radios de toda la app: redondeado, sin pasarse. Lo de dentro siempre algo menos que lo de fuera.
 * `card` tarjetas · `box` cajas dentro de tarjetas, avisos y campos · `control` botones, opciones y cuadros de icono ·
 * `seg` carril de un selector (deja 4 px a `control`) · `tag` etiquetas pequeñas · `dialog` diálogos y barra inferior.
 * Las barras de progreso, los puntos y las fotos de perfil van redondos del todo (999 o 50 %).
 * Espacios: rejilla de 4 px. 16 entre tarjetas, 32 antes de un título de sección y 12 entre el título y su tarjeta.
 *
 * Un tamaño por función, y nada más (el peso y el gris marcan el resto):
 * 28/600 título de página (32 en ordenador) · 20/600 título de sección · 16/600 título de tarjeta · 16 y 14 texto ·
 * 13 gris notas y rótulos · 12 ejes de gráficas. Cifras: 36 la principal de la pantalla, 28 la de una tarjeta, 24 y 20 las demás.
 * El color solo dice algo: verde o rojo = bien u ojo; el de la categoría, en su icono y su gráfica, no en el texto.
 * Gris: `color="textSecondary"` en Typography. `color="text.secondary"` no hace nada en MUI 9 (sale en negro).
 */
export const R = { card: '16px', box: '12px', control: '10px', seg: '14px', tag: '6px', dialog: '20px' } as const;

/**
 * Tamaño de letra que sigue el ajuste del iPhone (index.html pone en `<html>` 16 px + lo que se haya subido o bajado).
 * Como hace Apple, todos los textos cambian lo mismo: con +4, uno de 13 pasa a 17 y uno de 28 a 32. Nunca menos de 11 px.
 * En `sx`, `fontSize: 14` ya pasa por aquí solo; un texto como `'14px'` se queda fijo.
 */
export const fs = (n: number) => (n >= 16 ? `calc(1rem + ${n - 16}px)` : `max(11px, calc(1rem - ${16 - n}px))`);
/** Igual que `fs`, con tope según el ancho del móvil: para lo que no puede partirse (pestañas, los 7 días de la semana). */
export const fsMax = (n: number, vw: number) => `min(${fs(n)}, max(${n}px, ${vw}vw))`;
/** `flex` de un texto con un número o un botón al lado: pide `n` px, y `k` más por cada punto de letra. Si no caben juntos (fila con `flexWrap`), lo otro baja. */
export const room = (n: number, k: number) => `1 1 calc(${n}px + (1rem - 16px) * ${k})`;

/** Los iconos de los botones también crecen con la letra (los de serie miden 18, 20 o 22 px fijos). */
const buttonIcon = (size?: string) => {
  const n = size === 'small' ? 18 : size === 'large' ? 22 : 20;
  return { '& > *:nth-of-type(1)': { fontSize: `min(${fs(n)}, ${n + 8}px)` } };
};

/** Color del carril de los selectores (pestañas y rangos). */
export const TRACK = 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)';
/** Ficha elegida dentro del carril: blanca en claro y un gris más claro que la tarjeta en oscuro (si no, no se ve). */
export const SEG_CHIP = 'var(--seg-chip)';
/** Selector con carril: las opciones van juntas y la elegida es una ficha. Se usa con el componente `Seg` (liquid.tsx). */
export const SEG_SX = {
  p: 0.5, gap: 0.5, flexWrap: 'nowrap', borderRadius: R.seg, bgcolor: TRACK,
  '& .MuiToggleButton-root': { border: '0 !important', bgcolor: 'transparent', minHeight: '0 !important', fontSize: fsMax(14, 5.1),
    '&::after': { content: '""', position: 'absolute', inset: '-4px 0' } },  // el borde del carril también cuenta como botón
  '& .MuiToggleButton-root.Mui-selected': { bgcolor: 'transparent !important' },
  // La ficha la coloca `Seg` (liquid.tsx): se estira hacia la opción nueva
  position: 'relative', isolation: 'isolate',
  '&::before': { content: '""', position: 'absolute', zIndex: -1, top: 4, bottom: 4, left: 'var(--seg-l, 4px)', right: 'var(--seg-r, 50%)', opacity: 'var(--seg-o, 0)',
    borderRadius: R.control, bgcolor: SEG_CHIP, boxShadow: '0 1px 4px rgba(0,0,0,.12)' },
  '&[data-dir="r"]::before': { transition: 'left 500ms cubic-bezier(.3, 1.3, .5, 1), right 260ms cubic-bezier(.2, .9, .3, 1)' },
  '&[data-dir="l"]::before': { transition: 'left 260ms cubic-bezier(.2, .9, .3, 1), right 500ms cubic-bezier(.3, 1.3, .5, 1)' },
} as const;

export function useResolvedMode(): 'light' | 'dark' {
  const { mode, systemMode } = useColorScheme();
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const m = mode === 'system' ? systemMode : mode;
  if (m === 'light' || m === 'dark') return m;
  return prefersDark ? 'dark' : 'light';
}

/** Texto de un color sobre ese mismo color aclarado (etiquetas): en claro se oscurece un poco para que se lea bien. */
export const inkOf = (color: string, mode: 'light' | 'dark') => (mode === 'light' ? `color-mix(in srgb, ${color} 64%, #1F1F1F)` : color);

/** Texto encima de un color liso: negro o blanco, el que más contraste tenga. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1F1F1F' : '#FFFFFF';
}

export function useCat() {
  const mode = useResolvedMode();
  return (c: Category) => CATEGORY[c][mode];
}

/** `n` columnas iguales; con la letra muy grande, las que quepan (la segunda cuenta es 0 con el tamaño normal). */
export const cols = (n: number) => `repeat(auto-fill, minmax(max(${(100 / (n + 1)).toFixed(3)}% + 1px, min(100%, (1rem - 16px) * 16)), 1fr))`;

const font = '"Google Sans Flex Variable", "Google Sans", Roboto, system-ui, -apple-system, sans-serif';

const CHART_MARGIN = { top: 12, right: 8, bottom: 0, left: 0 };
const LEGEND = { legend: { position: { horizontal: 'start' as const } } };

// Con el dedo hacen falta 48 px (Android) o 44 (iPhone). Los botones pequeños crecen un poco y, si aún les falta, su zona de toque sale por fuera sin que se vea.
const TOUCH = '@media (pointer: coarse)';
const OUT = 'min(0px, (100% - 48px) / 2)';
const zone = (sides: string) => ({ '&::after': { content: '""', position: 'absolute', inset: sides } });

/** Montar los colores de los dos temas lleva su rato: se llama al pintar, no al cargar el archivo, para repartir el trabajo del arranque. */
export const makeTheme = () => createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#5A6B32', contrastText: '#FFFFFF' },  // olivo (marca)
        secondary: { main: '#24496D' },  // mar
        background: { default: '#F6F4EE', paper: '#FFFFFF' },  // crema suave
        text: { primary: '#1F1F1F', secondary: '#5B5F5C', disabled: '#8E918F' },
        divider: '#E1E3E1',
        success: { main: '#146C2E' },
        warning: { main: '#B06000' },
        error: { main: '#B3261E' },
        info: { main: '#0B57A4' },  // el de MUI no llega al contraste mínimo con texto blanco
      },
    },
    dark: {
      palette: {
        primary: { main: '#B4C784', contrastText: '#1F2A0A' },
        secondary: { main: '#9CC2E6' },
        background: { default: '#0E0E0F', paper: '#1E1F20' },
        text: { primary: '#E8E8E6', secondary: '#ABAFAC', disabled: '#8E918F' },
        divider: '#333537',
        success: { main: '#6DD58C' },
        warning: { main: '#FDD663' },
        error: { main: '#F2B8B5' },
      },
    },
  },
  shape: { borderRadius: 12 },
  unstable_sxConfig: { fontSize: { themeKey: 'typography', transform: (v) => (typeof v === 'number' ? fs(v) : v as string) } },
  typography: {
    fontFamily: font,
    ...{ pxToRem: fs },  // los tamaños propios de MUI (no está en sus tipos)
    h3: { fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.15 },
    h4: { fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.2 },
    h5: { fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.25 },
    h6: { fontWeight: 600, fontSize: fs(20), letterSpacing: '-0.01em', lineHeight: 1.3 },
    subtitle1: { fontWeight: 600, lineHeight: 1.35 },
    subtitle2: { fontWeight: 500, lineHeight: 1.4 },
    body1: { lineHeight: 1.5 },
    body2: { lineHeight: 1.45 },
    caption: { display: 'inline-block', fontSize: fs(13), lineHeight: 1.4, letterSpacing: 0 },
    overline: { display: 'inline-block', fontSize: fs(13), fontWeight: 500, lineHeight: 1.4, letterSpacing: 0, textTransform: 'none' },
    button: { textTransform: 'none', fontWeight: 500, letterSpacing: 0 },
  },
  // Todo lo que se abre o se mueve arranca rápido y frena suave
  transitions: { easing: { easeInOut: 'cubic-bezier(.22, 1, .36, 1)', easeOut: 'cubic-bezier(.22, 1, .36, 1)' } },
  components: {
    MuiCssBaseline: { styleOverrides: {
      'b, strong': { fontWeight: 600 },
      // Con el teclado, marco bien visible en lo que está elegido (los campos ya tienen el suyo)
      ':is(button, a, summary, [role="button"], [tabindex="0"], .MuiButtonBase-root):focus-visible': {
        outline: '2px solid var(--mui-palette-primary-main)', outlineOffset: 2 },
      '.MuiChartsSurface-root:has(> [tabindex="0"]:focus-visible)': {  // una gráfica: se recorre con las flechas
        outline: '2px solid var(--mui-palette-primary-main)', outlineOffset: 2, borderRadius: 8 },
      // `--glass-edge`: luz en el borde de las piezas de cristal (arriba fuerte, alrededor suave)
      ':root': { '--seg-chip': '#FFFFFF',
        '--glass-edge': 'inset 0 1px 0 rgba(255,255,255,.95), inset 0 0 0 1px rgba(255,255,255,.45), inset 0 -10px 16px -12px rgba(255,255,255,.7), 0 0 0 0.5px rgba(0,0,0,.08)' },
      '[data-mui-color-scheme="dark"]': { '--seg-chip': '#3A3C3F',
        '--glass-edge': 'inset 0 1px 0 rgba(255,255,255,.22), inset 0 0 0 1px rgba(255,255,255,.07), inset 0 -10px 16px -12px rgba(255,255,255,.10), 0 0 0 0.5px rgba(0,0,0,.5)' },
    } },
    // Los títulos de tarjeta son títulos de verdad para un lector de pantalla (y sin saltarse niveles); lo demás, texto.
    MuiTypography: { defaultProps: { variantMapping: { h5: 'h2', h6: 'h2', subtitle1: 'h2', subtitle2: 'p' } } },
    MuiCircularProgress: { defaultProps: { 'aria-label': 'Cargando' } },
    MuiLinearProgress: { defaultProps: { 'aria-label': 'Progreso' } },
    // Separación con `gap`: así lo que salta de línea o va tras un campo oculto no queda sangrado
    MuiStack: { defaultProps: { useFlexGap: true } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: R.card,
          border: '1px solid color-mix(in srgb, var(--mui-palette-text-primary) 7%, transparent)',
          transition: 'transform .22s cubic-bezier(.22, 1, .36, 1), box-shadow .22s ease, border-color .2s ease',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        startIcon: ({ ownerState }) => buttonIcon(ownerState.size),
        endIcon: ({ ownerState }) => buttonIcon(ownerState.size),
        sizeLarge: { fontSize: fs(16) },
        root: {
          borderRadius: R.control,
          transition: 'transform .18s cubic-bezier(.22, 1, .36, 1), background-color .18s ease, border-color .18s ease, box-shadow .18s ease',
          '&:active': { transform: 'scale(0.97)' },
          [TOUCH]: { minHeight: 36, ...zone(`${OUT} 0`) },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          transition: 'transform .18s cubic-bezier(.22, 1, .36, 1), background-color .15s ease, color .15s ease',
          '&:active': { transform: 'scale(0.91)' },
          [TOUCH]: zone(OUT),
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          alignItems: 'center',
          borderRadius: R.box,
          border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
        },
        action: {
          paddingTop: 0,
          marginRight: 0,
          paddingLeft: 12,
          alignSelf: 'center',
          whiteSpace: 'nowrap',
          flexShrink: 0,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: R.dialog,
          '&:not(.MuiDialog-paperFullScreen)': { animation: 'gsPop 420ms cubic-bezier(.3, 1.25, .5, 1)' },
          ...theme.applyStyles('dark', {
            border: '1px solid rgba(255,255,255,0.08)',
          }),
        }),
      },
    },
    MuiAppBar: { defaultProps: { elevation: 0, color: 'transparent' } },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 500, fontSize: fs(14), minHeight: 48, borderRadius: R.control },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 500, fontSize: fs(14), lineHeight: 1.45, paddingInline: 12, paddingBlock: 6, [TOUCH]: { paddingBlock: 10, minHeight: 44 } },
      },
    },
    // Opciones sueltas (lo normal). Para el selector con carril, añadir SEG_SX.
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          gap: 8, flexWrap: 'wrap',
          '& .MuiToggleButton-root': {
            borderRadius: `${R.control} !important`, border: '1px solid var(--mui-palette-divider) !important', marginLeft: '0 !important',
            color: 'var(--mui-palette-text-secondary)', backgroundColor: 'var(--mui-palette-background-paper)', whiteSpace: 'nowrap',
          },
          '& .MuiToggleButton-root.Mui-selected': {
            color: 'var(--mui-palette-primary-main)', borderColor: 'var(--mui-palette-primary-main) !important',
            backgroundColor: 'color-mix(in srgb, var(--mui-palette-primary-main) 12%, var(--mui-palette-background-paper)) !important',
          },
        },
      },
    },
    // Los iconos crecen con la letra, con tope para que quepan en sus cuadritos
    MuiSvgIcon: { styleOverrides: { fontSizeSmall: { fontSize: `min(${fs(20)}, 26px)` }, fontSizeMedium: { fontSize: `min(${fs(24)}, 32px)` } } },
    MuiChip: { styleOverrides: { sizeSmall: { minHeight: 24 }, root: { height: 'auto', minHeight: 32, fontWeight: 500, borderRadius: 8, '&.MuiChip-clickable': { position: 'relative', [TOUCH]: zone(`${OUT} 0`) } } } },
    // Etiqueta de un campo relleno: centrada sobre el borde también con la letra grande
    MuiInputLabel: { styleOverrides: { root: { '&.MuiInputLabel-outlined.MuiInputLabel-shrink': { transform: 'translate(14px, calc(-9px - (1rem - 16px) * .54)) scale(.75)' } } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: R.box,
      // Borde con contraste 3:1: el gris de serie casi no se ve
      '&:not(.Mui-focused, .Mui-error, .Mui-disabled) .MuiOutlinedInput-notchedOutline': { borderColor: 'color-mix(in srgb, var(--mui-palette-text-primary) 55%, transparent)' } } } },
    // Menús y popups al estilo Material 3: esquinas 16 px, sombra suave, superficie elevada.
    MuiPopover: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: R.card,
          backgroundColor: 'rgba(255,255,255,.80)', backdropFilter: 'blur(26px) saturate(190%)', WebkitBackdropFilter: 'blur(26px) saturate(190%)',
          boxShadow: 'var(--glass-edge), 0 10px 36px rgba(60,64,67,.20)',
          '@media (prefers-reduced-transparency: reduce)': { backgroundColor: 'var(--mui-palette-background-paper)', backdropFilter: 'none', WebkitBackdropFilter: 'none' },
          ...theme.applyStyles('dark', {
            backgroundColor: 'rgba(43,44,46,.78)',
            boxShadow: 'var(--glass-edge), 0 12px 40px rgba(0,0,0,.5)',
          }),
        }),
      },
    },
    MuiMenu: { styleOverrides: { list: { paddingTop: 8, paddingBottom: 8 } } },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          minHeight: 48, marginInline: 8, borderRadius: R.control, gap: 4,
          '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: 'color-mix(in srgb, var(--mui-palette-primary-main) 13%, transparent)' },
          '&.Mui-focusVisible': { backgroundColor: 'color-mix(in srgb, var(--mui-palette-text-primary) 8%, transparent)' },
        },
      },
    },
    MuiListItemIcon: { styleOverrides: { root: { minWidth: 36 } } },
    MuiTooltip: {
      defaultProps: { arrow: false, enterDelay: 400 },
      styleOverrides: {
        tooltip: ({ theme }) => ({
          backgroundColor: '#3C4043', color: '#F1F3F4', fontSize: fs(13), fontWeight: 400,
          borderRadius: 8, padding: '6px 10px', maxWidth: 280,
          ...theme.applyStyles('dark', { backgroundColor: '#E3E3E3', color: '#1F1F1F' }),
        }),
      },
    },
    MuiSnackbarContent: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: R.box, backgroundColor: '#303030', color: '#F2F2F2', fontWeight: 500, boxShadow: 'none',
          ...theme.applyStyles('dark', { backgroundColor: '#E3E3E3', color: '#1F1F1F' }),
        }),
      },
    },
    // Gráficas pegadas a los bordes de su tarjeta: el hueco lo pone la tarjeta, no la gráfica.
    MuiBarChart: { defaultProps: { margin: CHART_MARGIN, slotProps: LEGEND } },
    MuiLineChart: { defaultProps: { margin: CHART_MARGIN, slotProps: LEGEND } },
    MuiScatterChart: { defaultProps: { margin: CHART_MARGIN, slotProps: LEGEND } },
    MuiTableCell: { styleOverrides: { root: { borderColor: 'var(--mui-palette-divider)' } } },
  },
},
// Textos de las gráficas en castellano (una gráfica sin datos decía "No data to display")
{ components: { MuiChartsLocalizationProvider: { defaultProps: { localeText: { loading: 'Cargando…', noData: 'Aún no hay datos' } } } } });
