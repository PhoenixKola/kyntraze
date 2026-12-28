import { useEffect, useMemo } from 'react';
import { canUse, forecast, legalCommands } from '../../core/battle';
import { ITEM } from '../../content/items';
import type { BattleStage } from './useBattleStage';
import type { Playback } from './usePlayback';
/** What you can do this turn and what each choice would cause. */
export function useCommands({ stage, playback, canBind }: { stage: BattleStage; playback: Playback; canBind: boolean }) {
  const { st, me, busy, menu, disp, aim, anim, setMenu, shown, setShown } = stage;
  const { commit } = playback;
  const legal = useMemo(() => legalCommands(st, 0), [st]);
  const moveCards = me.moves.map((_, slot) => ({ slot, fc: forecast(st, 0, slot)!, use: canUse(me, slot) }));
  const canSwitch = legal.some(c => c.t === 'switch'),
    bagItems = Object.entries(st.sides[0].items).filter(
      ([k, n]) =>
        n > 0 &&
        ITEM[k] &&
        ITEM[k].kind !== 'seal' &&
        ITEM[k].kind !== 'care' &&
        ITEM[k].kind !== 'key' &&
        legal.some(c => c.t === 'item' && c.item === k),
    );
  const seals = Object.entries(st.sides[0].items).filter(([k, n]) => n > 0 && ITEM[k]?.kind === 'seal');
  const canSeal = canBind && st.rules.wild,
    sealWhy = st.rules.storageFull ? 'Your team and storage are full.' : !seals.length ? 'No Bind Seals left.' : undefined,
    canFlee = st.rules.wild && st.rules.canFlee;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const c = e.key.toLowerCase();
      if (c === 'l') setShown(!shown);
      if (busy || menu || st.phase !== 'choose') return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && moveCards[n - 1]?.use.ok) commit({ t: 'move', slot: n - 1 });
      else if (c === 'b') commit({ t: 'brace' });
      else if (c === 'q' && canSwitch) setMenu('switch');
      else if (c === 'e' && bagItems.length) setMenu('bag');
      else if (c === 'r' && canSeal && !sealWhy) setMenu('bind');
      else if (c === 'f' && canFlee) commit({ t: 'flee' });
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const hpOf = (side: 0 | 1) => {
    const f = st.sides[side].fighters[disp.active[side]];
    return { f, hp: disp.hp[side][disp.active[side]] ?? f.hp };
  };
  const mine = hpOf(0),
    theirs = hpOf(1),
    hint = aim === null ? null : moveCards[aim],
    ready = !busy && st.phase === 'choose',
    cam = anim && (anim.kind === 'attack' || anim.kind === 'cast') ? (anim.side ? 'foe' : 'me') : undefined;
  const reserve = (side: 0 | 1) =>
    st.sides[side].fighters.map((_, i) => ({
      i,
      down: disp.fainted[side][i] || (disp.hp[side][i] ?? 1) <= 0,
      active: i === disp.active[side],
    }));
  return { cam, theirs, reserve, ready, hint, mine, moveCards, canSwitch, bagItems, seals, legal, canSeal, sealWhy, canFlee };
}
export type Commands = ReturnType<typeof useCommands>;
