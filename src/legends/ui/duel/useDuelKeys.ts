import { useEffect, useRef } from 'react';
import { usePadLost } from '../../../ui/padLost';
import type { Duel } from './useDuel';
import type { Choices } from './useChoices';
import { YOU, type DuelController } from '../../presentation/controller';
/** The keyboard of a duel. */
export function useDuelKeys({ duel, choice, ctl, online }: { duel: Duel; choice: Choices; ctl: DuelController; online: boolean }) {
  const { look, chain, setChain, sel, setMenu, menu, history, piles, setPiles, view, setSel, me, root } = duel;
  const { cancel, confirm, pass, canAttack, ready, awakening, fusion, pickCard, confirmAction } = choice;
  usePadLost(() => {
    if (!ctl.over && !menu && !online) setMenu('pause');
  });
  /* ------------------------------------------------------------------ keyboard */
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (look) return; // the open card closes itself
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      if (chain) setChain(null);
      else if (sel && !(sel.kind === 'block' && !sel.pairs.length)) cancel();
      else if (!ctl.over) setMenu('pause');
      return;
    }
    if (chain || menu || history || piles !== null || ctl.over || view.phase === 'mulligan') return;
    const focused = document.activeElement instanceof HTMLButtonElement;
    if (k === 'enter' && !focused) {
      e.preventDefault();
      confirm();
    } else if (k === 'p') pass();
    else if (k === 's') ctl.skip();
    else if (k === 'u' && !sel) ctl.takeBack();
    else if (k === 'd') setPiles(YOU);
    else if (k === 'o') root.current?.querySelector<HTMLElement>('[data-testid="lg-outcome"]')?.click();
    else if (k === 't') root.current?.querySelector<HTMLElement>('[data-testid="lg-talk"]')?.click();
    else if (k === 'a' && canAttack) setSel({ kind: 'attack', ids: ready });
    else if (k === 'w' && awakening) setSel({ kind: 'grow', action: awakening });
    else if (k === 'f' && fusion) setSel({ kind: 'grow', action: fusion });
    else if (/^[1-8]$/.test(k)) {
      const c = me.hand[Number(k) - 1];
      if (c) pickCard(c.iid);
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  // the next decision is always one Enter away
  useEffect(() => {
    if ((sel?.kind === 'card' || sel?.kind === 'grow') && confirmAction)
      root.current?.querySelector<HTMLElement>('[data-testid="lg-confirm"]')?.focus();
  }, [sel, confirmAction, root]);
}
