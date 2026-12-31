// Cómo fue la sesión, con estrellas.
import { useState } from 'react';
import Rating from '@mui/material/Rating';
import { Tip as Tooltip } from '../later';
import { type CoachView, type PlanSession } from '../data';
import { online, api } from './PlanPage';

export function FeedbackStars({ s, onSaved }: { s: PlanSession; onSaved: (v: CoachView) => void }) {
  const [val, setVal] = useState<number | null>(s.feedback?.rating ?? null);
  if (!online || !(s.status === 'done' || s.status === 'partial')) return null;
  return (
    <Tooltip title="¿Cómo te sentiste? El coach lo usa en el próximo ajuste">
      <Rating size="small" value={val} onChange={async (_, v) => {
        if (!v) return;
        setVal(v);
        // Si no se guarda (sin conexión), la estrella vuelve a como estaba en vez de quedarse marcada en falso
        try { onSaved(await api('./api/plan/feedback', { date: s.date, rating: v })); } catch { setVal(s.feedback?.rating ?? null); }
      }} />
    </Tooltip>
  );
}
