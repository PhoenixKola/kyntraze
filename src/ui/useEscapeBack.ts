import { useEffect, useRef } from 'react';

/** Escape on a game's home goes back the same way its visible back button does, as it already does in Rush, Tactics and Legends. It stands aside while a modal dialog is open, while typing in a field, or when something else has already handled the key. */
export function useEscapeBack(active: boolean, onBack: () => void) {
  const cb = useRef(onBack);
  cb.current = onBack;
  useEffect(() => {
    if (!active) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"], dialog[open]')) return;
      e.preventDefault();
      cb.current();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [active]);
}
