// Pestañas de la cabecera en pantalla grande (en el móvil no se descargan: va la barra de abajo).
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import LockRounded from '@mui/icons-material/LockRounded';
import type { Section } from './App';
import { BRAND_INK, brandTint, sectionInk } from './brand/colors';
import { R } from './theme';

export default function DeskTabs({ value, sections, onChange }: { value: string; sections: Section[]; onChange: (s: Section) => void }) {
  return (
    <Tabs value={value} onChange={(_, v) => onChange(sections.find((x) => x.key === v)!)}
      sx={{ flex: 1, minWidth: 0, ml: 3, '& .MuiTabs-indicator': { height: 36, bottom: 6, borderRadius: R.control, bgcolor: brandTint(15, sectionInk(value)), transition: 'left 420ms cubic-bezier(.3, 1.2, .5, 1), width 320ms cubic-bezier(.22, 1, .36, 1)' }, '& .MuiTab-root': { zIndex: 1 } }}>
      {sections.map((sec) => <Tab key={sec.key} value={sec.key} label={sec.label} icon={sec.owner ? <LockRounded sx={{ fontSize: 14, color: BRAND_INK }} /> : undefined} iconPosition="end" sx={{ minHeight: 48 }} />)}
    </Tabs>
  );
}
