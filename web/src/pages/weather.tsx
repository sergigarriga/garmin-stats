// Icono y color del tiempo (sol, nubes, lluvia...). Lo usan «Hoy» y el Plan.
import WbSunnyRounded from '@mui/icons-material/WbSunnyRounded';
import WbCloudyRounded from '@mui/icons-material/WbCloudyRounded';
import FilterDramaRounded from '@mui/icons-material/FilterDramaRounded';
import CloudRounded from '@mui/icons-material/CloudRounded';
import ThunderstormRounded from '@mui/icons-material/ThunderstormRounded';
import UmbrellaRounded from '@mui/icons-material/UmbrellaRounded';
import AcUnitRounded from '@mui/icons-material/AcUnitRounded';
import { useResolvedMode } from '../theme';

export const WX_COLOR: Record<string, { light: string; dark: string }> = {
  sun: { light: '#E37400', dark: '#FDD663' }, cloud: { light: '#5F6368', dark: '#BDC1C6' },
  rain: { light: '#1A73E8', dark: '#8AB4F8' }, storm: { light: '#9334E6', dark: '#D7AEFB' }, snow: { light: '#00838F', dark: '#78D9EC' },
};

function wxKind(code?: number | null): keyof typeof WX_COLOR {
  if (code == null || code <= 1) return 'sun';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51) return 'rain';
  return 'cloud';
}

export function WeatherIcon({ code, size = 18 }: { code?: number | null; size?: number }) {
  const mode = useResolvedMode();
  const k = wxKind(code);
  const sx = { fontSize: size, color: WX_COLOR[k][mode] };
  if (k === 'sun') return <WbSunnyRounded sx={sx} />;
  if (k === 'storm') return <ThunderstormRounded sx={sx} />;
  if (k === 'snow') return <AcUnitRounded sx={sx} />;
  if (k === 'rain') return <UmbrellaRounded sx={sx} />;
  if (code === 2) return <FilterDramaRounded sx={sx} />;
  if (code === 45 || code === 48) return <CloudRounded sx={sx} />;
  return <WbCloudyRounded sx={sx} />;
}
