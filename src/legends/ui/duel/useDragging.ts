import { type Sel, type Grab, type CardSel, u } from './shared';
import { useEffect, useRef } from 'react';
import { CARD, isUnitCard } from '../../content/cards';
import { problem, specsOf } from '../../core/board';
import { THEM, type DuelController } from '../../presentation/controller';
import { MID, SH, SW } from '../../presentation/layout';
import { dropCard, type Pt } from '../tableMath';
import type { Duel } from './useDuel';
import type { Choices } from './useChoices';
/** Cards and units follow the pointer and ask before they land. */
export function useDragging({ duel, choice, ctl }: { duel: Duel; choice: Choices; ctl: DuelController }) {
  const { view, act, stage, sel, grab, me, setInspect, setHeld, setSel, ghost, swallow, units } = duel;
  const { playable, ready, canAttack, slotChoices, targetChoices, needSlot, choicesFor, toPlay } = choice;
  /* ------------------------------------------------------------------ dragging */
  const rest = (): Sel => (view.phase === 'block' && act ? { kind: 'block', pairs: [], pick: null } : null);
  const stagePoint = (e: { clientX: number; clientY: number }): Pt => {
    const r = stage.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SW, y: ((e.clientY - r.top) / r.height) * SH };
  };
  const take = (kind: Grab['kind'], iid: number) => (e: { button: number; clientX: number; clientY: number }) => {
    if (e.button || !act || (kind === 'card' ? !playable.has(iid) : !ready.includes(iid) || !(canAttack || sel?.kind === 'block'))) return;
    grab.current = { kind, iid, from: stagePoint(e), live: false };
  };
  const dropAsk = (pick: CardSel, e: PointerEvent) => {
    const card = CARD[me.hand.find(c => c.iid === pick.iid)!.card],
      unit = isUnitCard(card);
    return dropCard({
      over: document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop ?? null,
      at: stagePoint(e),
      slots: slotChoices,
      targets: targetChoices,
      needSlot: unit,
      needTarget: !unit && specsOf(card).length > 0,
    });
  };
  const drag = useRef<{ move: (e: PointerEvent) => void; up: (e: PointerEvent, lost?: boolean) => void }>({
    move: () => undefined,
    up: () => undefined,
  });
  drag.current = {
    move: e => {
      const g = grab.current;
      if (!g || !stage.current) return;
      const p = stagePoint(e);
      if (!g.live) {
        if (Math.hypot(p.x - g.from.x, p.y - g.from.y) < 10) return;
        g.live = true;
        ctl.notice = '';
        setInspect(null);
        setHeld({ kind: g.kind, iid: g.iid });
        if (g.kind === 'card') setSel({ kind: 'card', iid: g.iid, slot: null, targets: [] });
        else if (view.phase === 'main' && sel?.kind !== 'attack') setSel({ kind: 'attack', ids: [] });
      }
      if (ghost.current) {
        ghost.current.style.left = u(p.x);
        ghost.current.style.top = u(p.y);
      }
      if (g.kind === 'card' && sel?.kind === 'card' && needSlot) {
        const to = dropAsk(sel, e);
        stage.current
          .querySelectorAll<HTMLElement>('.lg-slot')
          .forEach(s => s.classList.toggle('near', to.kind === 'slot' && s.dataset.drop === `slot:${to.slot}`));
      }
    },
    up: (e, lost) => {
      const g = grab.current;
      grab.current = null;
      if (!g?.live) return;
      swallow.current = true;
      window.setTimeout(() => (swallow.current = false), 0);
      setHeld(null);
      if (lost) return setSel(rest());
      if (g.kind === 'card') {
        if (sel?.kind !== 'card') return;
        const to = dropAsk(sel, e);
        if (to.kind === 'back') return setSel(rest());
        const next: CardSel = to.kind === 'slot' ? { ...sel, slot: to.slot } : to.kind === 'target' ? { ...sel, targets: [to.ref] } : sel;
        if (to.kind !== 'aim' && !choicesFor(next).length && !problem(view, toPlay(next)) && !ctl.act(toPlay(next))) return setSel(null);
        return setSel(next);
      }
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop,
        foe = units.find(x => x.owner === THEM && over === `u:${x.iid}`);
      if (sel?.kind === 'attack') {
        const ids = (foe || stagePoint(e).y < MID) && !sel.ids.includes(g.iid) ? [...sel.ids, g.iid] : sel.ids;
        setSel(ids.length ? { kind: 'attack', ids } : null);
      } else if (sel?.kind === 'block' && foe && view.attack?.lanes.some(l => l.attacker === foe.iid))
        setSel({ kind: 'block', pairs: [...sel.pairs.filter(p => p[0] !== foe.iid && p[1] !== g.iid), [foe.iid, g.iid]], pick: null });
    },
  };
  useEffect(() => {
    const move = (e: PointerEvent) => drag.current.move(e),
      up = (e: PointerEvent) => drag.current.up(e),
      lost = (e: PointerEvent) => drag.current.up(e, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
    };
  }, []);
  return { take };
}
export type Dragging = ReturnType<typeof useDragging>;
