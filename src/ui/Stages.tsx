import { useEffect, useState } from 'react';
import { still } from './feel';
/** A result that plays out in steps: its parts wait on `[data-done]`. The first Enter, Space, pad press or click on the scene completes it instead of leaving it. */
export function useStaged(ms: number) {
  const [done, setDone] = useState(still);
  useEffect(() => {
    if (done) return;
    const t = window.setTimeout(() => setDone(true), ms);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) setDone(true);
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', key, true);
    };
  }, [done, ms]);
  return { 'data-done': done ? '' : undefined, onPointerDown: () => setDone(true) };
}
