import { createElement } from 'react';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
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
 * Aspecto: letra Google Sans Flex, cifras grandes (la principal de cada pantalla, de puntos: figures.tsx), bordes de un
 * pelo, esquinas suaves y mucho aire. Los colores son los de siempre: olivo, crema y uno por categoría.
 *
 * Esquinas: suaves, sin píldoras, y lo de dentro siempre algo menos que lo de fuera. `card` tarjetas · `box` cajas dentro de tarjetas,
 * avisos y campos · `control` botones y opciones · `seg` carril de un selector y `chip` su ficha (4 px menos) · `tag` etiquetas ·
 * `dialog` ventanas y barra de abajo. Solo van redondos los botones de un icono, los puntos y las barras finas.
 * Espacios: 24 al borde de la pantalla, entre tarjetas y por dentro; 12 entre casillas pequeñas; 48 entre secciones (ui.tsx).
 *
 * Un tamaño por función, y nada más (el gris y el tamaño marcan el orden; la negrita, no):
 * 32/300 titular de página (40 en ordenador), que dice la conclusión · 24/300 título de ventana · 16/400 título de tarjeta y texto ·
 * 14 texto de apoyo · 13 gris notas · 12 en mayúsculas espaciadas, rótulos de sección · 12 ejes de gráficas.
 * Cifras (peso `DISPLAY`): 68 de puntos la principal, 40, 26 y 20 las demás.
 * El color solo dice algo: verde o rojo = bien u ojo; el de la categoría, en su icono y su gráfica, no en el texto.
 * Gris: `color="textSecondary"` en Typography. `color="text.secondary"` no hace nada en MUI 9 (sale en negro).
 */
export const R = { card: '18px', box: '12px', control: '12px', seg: '13px', chip: '9px', tag: '7px', dialog: '22px' } as const;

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
export const TRACK = 'var(--track)';
/** Ficha elegida dentro del carril: blanca en claro y un gris más claro que la tarjeta en oscuro (si no, no se ve). */
export const SEG_CHIP = 'var(--seg-chip)';
/** Selector con carril: las opciones van juntas y la elegida es una ficha. Se usa con el componente `Seg` (liquid.tsx). */
export const SEG_SX = {
  p: 0.5, gap: 0.5, flexWrap: 'nowrap', borderRadius: R.seg, bgcolor: TRACK, boxShadow: 'inset 0 0 0 1px var(--hair)',
  '& .MuiToggleButton-root': { border: '0 !important', bgcolor: 'transparent', backgroundImage: 'none', color: 'text.secondary', minHeight: '0 !important', fontSize: fsMax(14, 5.1),
    '&::after': { content: '""', position: 'absolute', inset: '-4px 0' } },  // el borde del carril también cuenta como botón
  '& .MuiToggleButton-root.Mui-selected': { bgcolor: 'transparent !important', color: 'text.primary' },
  // La ficha la coloca `Seg` (liquid.tsx): se estira hacia la opción nueva
  position: 'relative', isolation: 'isolate',
  '&::before': { content: '""', position: 'absolute', zIndex: -1, top: 4, bottom: 4, left: 'var(--seg-l, 4px)', right: 'var(--seg-r, 50%)', opacity: 'var(--seg-o, 0)',
    borderRadius: R.chip, bgcolor: SEG_CHIP, boxShadow: 'var(--chip-edge)' },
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

const font = '"Google Sans Flex", "Google Sans", system-ui, -apple-system, Roboto, sans-serif';
/** Peso de títulos y cifras grandes, el mismo en toda la app. */
export const DISPLAY = 500;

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
    h3: { fontWeight: DISPLAY, letterSpacing: '-0.02em', lineHeight: 1.15 },
    h4: { fontWeight: DISPLAY, letterSpacing: '-0.02em', lineHeight: 1.18 },
    h5: { fontWeight: DISPLAY, letterSpacing: '-0.015em', lineHeight: 1.25, textWrap: 'balance' },
    h6: { fontWeight: DISPLAY, fontSize: fs(22), letterSpacing: '-0.01em', lineHeight: 1.28, textWrap: 'balance' },
    subtitle1: { fontWeight: 400, lineHeight: 1.4 },
    subtitle2: { fontWeight: 400, lineHeight: 1.4 },
    body1: { lineHeight: 1.5 },
    body2: { lineHeight: 1.45 },
    caption: { display: 'inline-block', fontSize: fs(13), lineHeight: 1.4, letterSpacing: 0 },
    // Rótulo: mayúsculas pequeñas y espaciadas
    // (con la letra del iPhone muy grande crece menos que el texto, como los pies de foto de iOS)
    overline: { display: 'inline-block', fontSize: fsMax(12, 5.4), fontWeight: 400, lineHeight: 1.5, letterSpacing: '0.14em', textTransform: 'uppercase' },
    button: { textTransform: 'none', fontWeight: 500, letterSpacing: 0 },
  },
  // Todo lo que se abre o se mueve arranca rápido y frena suave
  transitions: { easing: { easeInOut: 'cubic-bezier(.22, 1, .36, 1)', easeOut: 'cubic-bezier(.22, 1, .36, 1)' } },
  components: {
    MuiCssBaseline: { styleOverrides: {
      'b, strong': { fontWeight: 500 },
      // Con el teclado, marco bien visible en lo que está elegido (los campos ya tienen el suyo)
      ':is(button, a, summary, [role="button"], [tabindex="0"], .MuiButtonBase-root):focus-visible': {
        outline: '2px solid var(--mui-palette-primary-main)', outlineOffset: 2 },
      '.MuiChartsSurface-root:has(> [tabindex="0"]:focus-visible)': {  // una gráfica: se recorre con las flechas
        outline: '2px solid var(--mui-palette-primary-main)', outlineOffset: 2, borderRadius: 8 },
      // `--card`: la superficie de una tarjeta (deja pasar la luz del fondo) · `--hair`: borde de un pelo · `--glow`: la luz de arriba ·
      // `--glass-edge`: luz en el borde de las piezas de cristal · `--good`/`--watch`: bien u ojo
      ':root': { '--window': '#F8F6F1', '--seg-chip': '#FFFFFF', '--nav-on': 'rgba(31,31,31,.06)', '--hair': 'rgba(31,31,31,.10)', '--track': 'rgba(31,31,31,.045)', '--block-off': 'rgba(31,31,31,.05)',
        '--chip-edge': '0 0 0 1px rgba(31,31,31,.07), 0 2px 6px rgba(31,31,31,.07)',
        '--card': 'linear-gradient(175deg, #FFFFFF, rgba(255,255,255,.66))', '--good': '#146C2E', '--watch': '#BF4522',
        '--glow': 'radial-gradient(85% 300px at 26% 210px, rgba(255,255,255,.95), rgba(255,255,255,0) 100%)',
        '--glass-edge': 'inset 0 1px 0 rgba(255,255,255,.95), inset 0 0 0 1px rgba(255,255,255,.45), 0 0 0 1px rgba(31,31,31,.08)' },
      '[data-mui-color-scheme="dark"]': { '--window': '#161718', '--seg-chip': '#2C2D2F', '--nav-on': 'rgba(0,0,0,.34)', '--hair': 'rgba(255,255,255,.13)', '--track': 'rgba(255,255,255,.045)', '--block-off': 'rgba(255,255,255,.06)',
        '--chip-edge': 'inset 0 1px 0 rgba(255,255,255,.18), 0 0 0 1px rgba(255,255,255,.10)',
        '--card': 'linear-gradient(175deg, rgba(255,255,255,.085), rgba(255,255,255,.035))', '--good': '#6DD58C', '--watch': '#F08A66',
        '--glow': 'radial-gradient(85% 320px at 26% 220px, rgba(160,172,128,.20), rgba(160,172,128,0) 100%)',
        '--glass-edge': 'inset 0 1px 0 rgba(255,255,255,.20), inset 0 0 0 1px rgba(255,255,255,.10), 0 0 0 1px rgba(0,0,0,.4)' },
    } },
    // Los títulos de tarjeta son títulos de verdad para un lector de pantalla (y sin saltarse niveles); lo demás, texto.
    MuiTypography: { defaultProps: { variantMapping: { h5: 'h2', h6: 'h2', subtitle1: 'h2', subtitle2: 'p' } } },
    MuiCircularProgress: { defaultProps: { 'aria-label': 'Cargando' } },
    // Casillas redondas: un círculo vacío que se llena
    MuiCheckbox: { defaultProps: { icon: createElement(RadioButtonUncheckedRounded), checkedIcon: createElement(CheckCircleRounded) } },
    MuiLinearProgress: { defaultProps: { 'aria-label': 'Progreso' } },
    // Separación con `gap`: así lo que salta de línea o va tras un campo oculto no queda sangrado
    MuiStack: { defaultProps: { useFlexGap: true } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: R.card,
          backgroundColor: 'transparent', backgroundImage: 'var(--card)',
          border: '1px solid var(--hair)',
          transition: 'transform .22s cubic-bezier(.22, 1, .36, 1), box-shadow .22s ease, border-color .2s ease',
        },
      },
    },
    // La principal, lisa en olivo; las demás, con borde de un pelo y letra del color del texto
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        startIcon: ({ ownerState }) => buttonIcon(ownerState.size),
        endIcon: ({ ownerState }) => buttonIcon(ownerState.size),
        sizeLarge: { fontSize: fs(16), minHeight: 54, paddingInline: 24 },
        sizeMedium: { minHeight: 44, paddingInline: 20 },
        sizeSmall: { fontSize: fs(14), paddingInline: 14 },
        outlined: { borderColor: 'var(--hair)', backgroundImage: 'var(--card)', '&:hover': { borderColor: 'color-mix(in srgb, var(--mui-palette-text-primary) 35%, transparent)' } },
        text: { paddingInline: 12 },
        root: {
          borderRadius: R.control,
          transition: 'transform .18s cubic-bezier(.22, 1, .36, 1), background-color .18s ease, border-color .18s ease, box-shadow .18s ease',
          '&.MuiButton-outlinedPrimary:not(.Mui-disabled)': { color: 'var(--mui-palette-text-primary)' },
          '&:active': { transform: 'scale(0.97)' },
          [TOUCH]: { minHeight: 36, ...zone(`${OUT} 0`), '&.MuiButton-sizeMedium': { minHeight: 44 }, '&.MuiButton-sizeLarge': { minHeight: 54 } },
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
          border: '1px solid var(--hair)', backgroundColor: 'transparent', backgroundImage: 'var(--card)', color: 'var(--mui-palette-text-primary)',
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
          borderRadius: R.dialog, backgroundColor: 'var(--window)',
          // Cerrar: círculo gris pequeño, como en iOS (la zona de toque sigue siendo de 48 px)
          '& .MuiIconButton-root[aria-label="Cerrar"]': { width: 34, height: 34, flexShrink: 0, backgroundColor: 'var(--hair)', color: 'var(--mui-palette-text-secondary)', '& svg': { fontSize: 19 } },
          '&.MuiDialog-paperFullScreen': { borderRadius: 0 },
          '&:not(.MuiDialog-paperFullScreen)': { animation: 'gsPop 420ms cubic-bezier(.3, 1.25, .5, 1)',
            '@media (max-width: 599px)': { margin: 16, width: 'calc(100% - 32px)', maxHeight: 'calc(100% - 32px)' } },
          ...theme.applyStyles('dark', {
            border: '1px solid rgba(255,255,255,0.08)',
          }),
        }),
      },
    },
    MuiDialogTitle: { styleOverrides: { root: { padding: '24px var(--edge) 16px', fontSize: fsMax(24, 8) } } },
    MuiDialogContent: { styleOverrides: { root: { padding: '0 var(--edge) var(--edge)' } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '12px var(--edge) var(--edge)' } } },
    // Interruptor como el de iOS
    MuiSwitch: {
      styleOverrides: {
        root: {
          width: 50, height: 30, padding: 0, flexShrink: 0,
          '& .MuiSwitch-switchBase': { padding: 0, margin: 2, '&:hover': { backgroundColor: 'transparent' },
            '&.Mui-checked': { transform: 'translateX(20px)', color: 'var(--mui-palette-primary-contrastText)',
              '& + .MuiSwitch-track': { opacity: 1, backgroundColor: 'var(--mui-palette-primary-main)' } } },
          '& .MuiSwitch-thumb': { width: 26, height: 26, boxShadow: '0 1px 4px rgba(0,0,0,.25)' },
          '& .MuiSwitch-track': { borderRadius: 999, opacity: 1, backgroundColor: 'color-mix(in srgb, var(--mui-palette-text-primary) 34%, transparent)' },
          '&.MuiSwitch-sizeSmall': { width: 42, height: 26, '& .MuiSwitch-thumb': { width: 22, height: 22 }, '& .MuiSwitch-switchBase': { padding: 0, '&.Mui-checked': { transform: 'translateX(16px)' } } },
        },
      },
    },
    MuiAppBar: { defaultProps: { elevation: 0, color: 'transparent' } },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 400, fontSize: fs(14), minHeight: 48, borderRadius: R.control },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 400, fontSize: fs(14), lineHeight: 1.45, paddingInline: 14, paddingBlock: 6, [TOUCH]: { paddingBlock: 10, minHeight: 44 } },
      },
    },
    // Opciones sueltas (lo normal). Para el selector con carril, añadir SEG_SX.
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          gap: 8, flexWrap: 'wrap',
          '& .MuiToggleButton-root': {
            borderRadius: `${R.control} !important`, border: '1px solid var(--hair) !important', marginLeft: '0 !important',
            color: 'var(--mui-palette-text-primary)', backgroundColor: 'transparent', backgroundImage: 'var(--card)', whiteSpace: 'nowrap',
          },
          '& .MuiToggleButton-root.Mui-selected': {
            color: 'var(--mui-palette-primary-contrastText)', borderColor: 'transparent !important', backgroundImage: 'none',
            backgroundColor: 'var(--mui-palette-primary-main) !important',
          },
        },
      },
    },
    // Los iconos crecen con la letra, con tope para que quepan en sus cuadritos
    MuiSvgIcon: { styleOverrides: { fontSizeSmall: { fontSize: `min(${fs(20)}, 26px)` }, fontSizeMedium: { fontSize: `min(${fs(24)}, 32px)` } } },
    MuiChip: { styleOverrides: { sizeSmall: { minHeight: 24 }, root: { height: 'auto', minHeight: 32, fontSize: fs(14), fontWeight: 400, borderRadius: R.tag,
      '&.MuiChip-outlined.MuiChip-colorDefault': { borderColor: 'var(--hair)', backgroundImage: 'var(--card)' },
      '&.MuiChip-clickable:not(.MuiChip-sizeSmall)': { minHeight: 40, paddingInline: 4, borderRadius: R.control },
      '&.MuiChip-clickable': { position: 'relative', [TOUCH]: zone(`${OUT} 0`) } } } },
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
          borderRadius: R.box, backgroundColor: '#303030', color: '#F2F2F2', fontWeight: 400, boxShadow: 'none',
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
