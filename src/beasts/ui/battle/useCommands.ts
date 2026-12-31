import { useEffect, useMemo } from 'react';
import {
  at,
  canShare,
  canUse,
  forecast,
  isSelfOnly,
  jointOf,
  legalCommands,
  partnerOf,
  RES_MAX,
  standing,
  type Command,
  type Slot,
} from '../../core/battle';
import { ITEM } from '../../content/items';
import { MOVE } from '../../content/moves';
import { intents } from '../../core/read';
import type { BattleStage } from './useBattleStage';
import { fillForced, foeOrders, type Playback } from './usePlayback';
/** What the creature that chooses now can do and what each choice would cause. */
export function useCommands({
  stage,
  playback,
  canBind,
  seed,
  online,
}: {
  stage: BattleStage;
  playback: Playback;
  canBind: boolean;
  seed: number;
  online: boolean;
}) {
  const { st, busy, menu, disp, aim, anim, setMenu, shown, setShown, orders, mark, setMark, care, setCare } = stage;
  const { commit, commitJoint, undo } = playback;
  const given = useMemo(() => fillForced(st, orders), [st, orders]),
    places = st.sides[0].active.length,
    slot = given.length < places ? given.length : 0,
    mate = slot ? given[0] : undefined,
    me = at(st, 0, slot),
    myIdx = st.sides[0].active[slot],
    partner = partnerOf(st, 0, myIdx),
    foes = standing(st, 1),
    aimSlot: Slot = foes.includes(mark) ? mark : (foes[0] ?? 0),
    legal = useMemo(() => legalCommands(st, 0, slot, mate), [st, slot, mate]);
  const plans = useMemo(() => (online || st.phase !== 'choose' ? [] : intents(st, foeOrders(st, seed))), [st, online, seed]);
  /** element the partner strikes the aimed foe with this turn */
  const after = (() => {
    if (mate?.t !== 'move') return undefined;
    const mv = MOVE[at(st, 0, 0).moves[mate.slot]];
    return mv.power > 0 && !mv.charge && (mv.spread || (mate.at ?? foes[0]) === aimSlot) ? mv.aff : undefined;
  })();
  const forPartner = care !== null && partner >= 0 && care !== slot;
  const orderOf = (n: number): Command => {
    const mv = MOVE[me.moves[n]];
    if (isSelfOnly(mv)) return { t: 'move', slot: n, ...(forPartner && canShare(mv) ? { ally: true as const } : {}) };
    return { t: 'move', slot: n, ...(foes.length > 1 && !mv.spread ? { at: aimSlot } : {}) };
  };
  const moveCards = me.moves.flatMap((id, n) =>
    MOVE[id].great
      ? []
      : [
          {
            slot: n,
            fc: forecast(st, 0, n, slot, aimSlot, after)!,
            use: canUse(me, n),
            care: canShare(MOVE[id]),
            order: orderOf(n),
          },
        ],
  );
  const canSwitch = legal.some(c => c.t === 'switch'),
    canCover = legal.some(c => c.t === 'cover'),
    canJoint = legal.some(c => c.t === 'joint'),
    joint = st.sides[0].res >= RES_MAX && st.phase === 'choose' ? jointOf(st, 0, slot, aimSlot) : null,
    bagItems = Object.entries(st.sides[0].items).filter(([k, n]) => n > 0 && legal.some(c => c.t === 'item' && c.item === k));
  const seals = Object.entries(st.sides[0].items).filter(([k, n]) => n > 0 && ITEM[k]?.kind === 'seal');
  const canSeal = canBind && st.rules.wild,
    sealWhy = st.rules.storageFull ? 'Your team and storage are full.' : !seals.length ? 'No Bind Seals left.' : undefined,
    canFlee = st.rules.wild && st.rules.canFlee;
  const strikeAsOne = () => commitJoint(slot, { t: 'joint', ...(foes.length > 1 ? { at: aimSlot } : {}) });
  const nextFoe = () => {
    if (foes.length > 1) setMark(foes[(foes.indexOf(aimSlot) + 1) % foes.length]);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const c = e.key.toLowerCase();
      if (c === 'l') setShown(!shown);
      if (busy || menu || st.phase !== 'choose') return;
      const n = Number(e.key),
        card = n >= 1 && n <= 4 ? moveCards[n - 1] : undefined;
      if (card?.use.ok) commit(card.order);
      else if (c === 'b') commit({ t: 'brace' });
      else if (c === 'v' && canCover) commit({ t: 'cover' });
      else if (c === 'j' && canJoint) strikeAsOne();
      else if (c === 't') nextFoe();
      else if (c === 'c' && partner >= 0) setCare(forPartner ? null : ((1 - slot) as Slot));
      else if ((c === 'backspace' || c === 'z') && orders.length) undo();
      else if (c === 'q' && canSwitch) setMenu('switch');
      else if (c === 'e' && bagItems.length) setMenu('bag');
      else if (c === 'r' && canSeal && !sealWhy) setMenu('bind');
      else if (c === 'f' && canFlee) commit({ t: 'flee' });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const hint = aim === null ? null : (moveCards.find(m => m.slot === aim) ?? null),
    ready = !busy && st.phase === 'choose',
    cam = anim && (anim.kind === 'attack' || anim.kind === 'cast') ? (anim.side ? 'foe' : 'me') : undefined;
  const reserve = (side: 0 | 1) => disp.u[side].map((u, i) => ({ i, down: u.fainted || u.hp <= 0, active: disp.active[side].includes(i) }));
  return {
    cam,
    reserve,
    ready,
    hint,
    moveCards,
    canSwitch,
    canCover,
    canJoint,
    joint,
    strikeAsOne,
    nextFoe,
    bagItems,
    seals,
    legal,
    canSeal,
    sealWhy,
    canFlee,
    slot,
    me,
    myIdx,
    partner,
    foes,
    aimSlot,
    plans,
    forPartner,
    given,
  };
}
export type Commands = ReturnType<typeof useCommands>;
