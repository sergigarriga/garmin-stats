// La tarjeta que lleva de Comida a la compra.
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import { R, useResolvedMode } from '../theme';
import { CARD_SX, IconBubble } from '../ui';

export const COLOR = { light: '#E8710A', dark: '#FCAD70' };

/** Tarjeta en la página de Comida que lleva al menú semanal (siempre visible: es la puerta de entrada). */
export function ShoppingEntryCard({ go }: { go: (k: string) => void }) {
  const mode = useResolvedMode() as 'light' | 'dark';
  return (
    <ButtonBase onClick={() => go('compra')} sx={{ display: 'block', width: '100%', textAlign: 'left', borderRadius: R.card }}>
      <Card data-new="shopping" sx={{ ...CARD_SX, display: 'flex', gap: 2, alignItems: 'center' }}>
        <IconBubble color={COLOR[mode]}><ShoppingCartRounded /></IconBubble>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>Plan de comidas y compra semanal</Typography>
          <Typography variant="body2" color="text.secondary">Un menú para tu semana de entreno y la lista del súper con precios.</Typography>
        </Box>
        <ChevronLeftRounded sx={{ transform: 'rotate(180deg)', color: 'text.secondary' }} />
      </Card>
    </ButtonBase>
  );
}
