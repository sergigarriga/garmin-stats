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
 * Espacios: rejilla de 4 px (0,5 · 1 · 1,5 · 2 · 2,5 · 3 · 4). Letra: 11, 12, 13, 14, 16, 18, 20, 24, 28 y 32.
 */
export const R = { card: '16px', box: '12px', control: '10px', seg: '14px', tag: '6px', dialog: '20px' } as const;

/** Color del carril de los selectores (pestañas y rangos). */
export const TRACK = 'color-mix(in srgb, var(--mui-palette-text-primary) 6%, transparent)';
/** Ficha elegida dentro del carril: blanca en claro y un gris más claro que la tarjeta en oscuro (si no, no se ve). */
export const SEG_CHIP = 'var(--seg-chip)';
/** Selector con carril: las opciones van juntas y la elegida es una ficha. */
export const SEG_SX = {
  p: 0.5, gap: 0.5, flexWrap: 'nowrap', borderRadius: R.seg, bgcolor: TRACK,
  '& .MuiToggleButton-root': { border: '0 !important', bgcolor: 'transparent' },
  '& .MuiToggleButton-root.Mui-selected': { bgcolor: `${SEG_CHIP} !important`, boxShadow: '0 1px 2px rgba(0,0,0,.12)' },
} as const;

export function useResolvedMode(): 'light' | 'dark' {
  const { mode, systemMode } = useColorScheme();
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const m = mode === 'system' ? systemMode : mode;
  if (m === 'light' || m === 'dark') return m;
  return prefersDark ? 'dark' : 'light';
}

export function useCat() {
  const mode = useResolvedMode();
  return (c: Category) => CATEGORY[c][mode];
}

const font = '"Google Sans Flex Variable", "Google Sans", Roboto, system-ui, -apple-system, sans-serif';

const CHART_MARGIN = { top: 12, right: 8, bottom: 0, left: 0 };
const LEGEND = { legend: { position: { horizontal: 'start' as const } } };

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#5A6B32', contrastText: '#FFFFFF' },  // olivo (marca)
        secondary: { main: '#24496D' },  // mar
        background: { default: '#F6F4EE', paper: '#FFFFFF' },  // crema suave
        text: { primary: '#1F1F1F', secondary: '#444746', disabled: '#8E918F' },
        divider: '#E1E3E1',
        success: { main: '#146C2E' },
        warning: { main: '#B06000' },
        error: { main: '#B3261E' },
      },
    },
    dark: {
      palette: {
        primary: { main: '#B4C784', contrastText: '#1F2A0A' },
        secondary: { main: '#9CC2E6' },
        background: { default: '#0E0E0F', paper: '#1E1F20' },
        text: { primary: '#E3E3E3', secondary: '#C4C7C5', disabled: '#8E918F' },
        divider: '#333537',
        success: { main: '#6DD58C' },
        warning: { main: '#FDD663' },
        error: { main: '#F2B8B5' },
      },
    },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: font,
    h3: { fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.15 },
    h4: { fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.2 },
    h5: { fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1.25 },
    h6: { fontWeight: 500, fontSize: 18, letterSpacing: '-0.005em', lineHeight: 1.35 },
    subtitle1: { fontWeight: 500, lineHeight: 1.4 },
    subtitle2: { fontWeight: 500, lineHeight: 1.4 },
    body1: { lineHeight: 1.5 },
    body2: { lineHeight: 1.45 },
    caption: { display: 'inline-block', lineHeight: 1.4, letterSpacing: 0 },
    overline: { display: 'inline-block', fontSize: 11, fontWeight: 600, lineHeight: 1.5, letterSpacing: '0.04em' },
    button: { textTransform: 'none', fontWeight: 500, letterSpacing: 0 },
  },
  components: {
    MuiCssBaseline: { styleOverrides: { ':root': { '--seg-chip': '#FFFFFF' }, '[data-mui-color-scheme="dark"]': { '--seg-chip': '#3A3C3F' } } },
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
        root: {
          borderRadius: R.control,
          transition: 'transform .18s cubic-bezier(.22, 1, .36, 1), background-color .18s ease, border-color .18s ease, box-shadow .18s ease',
          '&:active': { transform: 'scale(0.97)' },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          transition: 'transform .18s cubic-bezier(.22, 1, .36, 1), background-color .15s ease, color .15s ease',
          '&:active': { transform: 'scale(0.91)' },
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
          ...theme.applyStyles('dark', {
            border: '1px solid rgba(255,255,255,0.08)',
          }),
        }),
      },
    },
    MuiAppBar: { defaultProps: { elevation: 0, color: 'transparent' } },
    MuiTab: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 500, fontSize: 14, minHeight: 48, borderRadius: R.control },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 500, fontSize: 14, lineHeight: 1.45, paddingInline: 12, paddingBlock: 6 },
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
    MuiChip: { styleOverrides: { root: { fontWeight: 500, borderRadius: 8 } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: R.box } } },
    // Menús y popups al estilo Material 3: esquinas 16 px, sombra suave, superficie elevada.
    MuiPopover: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: R.card,
          backgroundColor: '#FFFFFF',
          boxShadow: '0 1px 2px rgba(60,64,67,.20), 0 2px 8px 2px rgba(60,64,67,.12)',
          ...theme.applyStyles('dark', {
            backgroundColor: '#2B2C2E',
            boxShadow: '0 1px 3px rgba(0,0,0,.5), 0 4px 12px 4px rgba(0,0,0,.35)',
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
          backgroundColor: '#3C4043', color: '#F1F3F4', fontSize: 12, fontWeight: 400,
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
