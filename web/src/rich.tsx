import type { ReactNode } from 'react';
import Box from '@mui/material/Box';

// Datos que se resaltan en los textos: 5 h 38 min, 48 ms, 01:30, 4:16 /km, 8-10 km, 87 km/h, 83 kg, 58 lpm, 12 %, 3x10...
// Sin «lookbehind» (los iPhone antiguos no lo admiten): el número entero, su signo y su rango van en el propio patrón.
const N = String.raw`[±+\-−]?\d+(?:[.,:]\d+)*`;
const UNIT = String.raw`(?:min\/km|\/km|\/100 m|km\/semana|km\/h|km|kg|ms|lpm|bpm|%|kcal|min|h|s|W|reps|semanas|noches|días|pasos)`;
const DATA = new RegExp(String.raw`(\*\*[^*]+\*\*|\d+\s?h\s?\d+\s?min|(?:${N}\s?[-–a]\s?)?${N}\s?${UNIT}(?![a-záéíóúñ])|\d+x\d+(?:\s?kg)?|\d{1,2}:\d{2}(?::\d{2})?)`, 'gi');

/** Texto con los datos clave en negrita (y **negrita** explícita). */
export function Rich({ children }: { children: string }): ReactNode {
  const parts = children.split(DATA);
  return parts.map((p, i) => {
    if (i % 2 === 0) return p;
    const own = p.startsWith('**');
    return <Box key={i} component="b" sx={{ fontWeight: own ? 600 : 500, color: 'text.primary' }}>{own ? p.slice(2, -2) : p}</Box>;
  });
}
