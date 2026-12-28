import type { CardSel } from './shared';
import { useCallback, useMemo } from 'react';
import { CARD, isUnitCard } from '../../content/cards';
import { championActions, playsFor, problem, specsOf, targetsFor, unitsOf } from '../../core/board';
import type { Action, SnapUnit } from '../../core/types';
import { YOU, type DuelController } from '../../presentation/controller';
import type { Duel } from './useDuel';
/** What can be chosen now and what choosing it means. */
export function useChoices({ duel, ctl }: { duel: Duel; ctl: DuelController }) {
  const { act, view, me, sel, setSel, grab, setHeld, swallow, setInspect, setLook } = duel;
  /* ------------------------------------------------------------------ what can be chosen */
  const playable = useMemo(
    () => new Set(act && view.phase !== 'mulligan' ? me.hand.filter(c => playsFor(view, YOU, c.iid).length).map(c => c.iid) : []),
    [act, view, me],
  );
  const chosen = sel?.kind === 'card' ? (me.hand.find(c => c.iid === sel.iid) ?? null) : null,
    def = chosen ? CARD[chosen.card] : null;
  const needSlot = !!def && isUnitCard(def),
    plays = useMemo(() => (chosen ? playsFor(view, YOU, chosen.iid) : []), [view, chosen]);
  const slotChoices = new Set(needSlot ? plays.map(p => (p.type === 'play' ? p.slot! : -1)) : []);
  const choicesFor = (pick: CardSel): string[] => {
    const inst = me.hand.find(c => c.iid === pick.iid),
      specs = inst ? specsOf(CARD[inst.card]) : [];
    if (!inst || !specs.length || (isUnitCard(CARD[inst.card]) && pick.slot === null)) return [];
    const last = specs.length - 1,
      max = last + (specs[last].max ?? 1);
    if (pick.targets.length >= max) return [];
    return targetsFor(view, YOU, specs[Math.min(pick.targets.length, last)]).filter(t => !pick.targets.includes(t));
  };
  const toPlay = (pick: CardSel): Action => ({
    type: 'play',
    side: YOU,
    card: pick.iid,
    targets: pick.targets,
    ...(pick.slot === null ? {} : { slot: pick.slot }),
  });
  const targetChoices = sel?.kind === 'card' ? choicesFor(sel) : [];
  const playAction: Action | null = sel?.kind === 'card' ? toPlay(sel) : null;
  const ready = unitsOf(view, YOU)
    .filter(x => !x.exhausted)
    .map(x => x.iid);
  const canAttack = act && view.phase === 'main' && view.token === YOU && !view.tokenUsed && ready.length > 0;
  const growth = useMemo(
    () => (act && view.phase === 'main' ? championActions(view, YOU) : []) as Extract<Action, { type: 'awaken' | 'fuse' }>[],
    [act, view],
  );
  const champion = sel?.kind === 'grow' ? (unitsOf(view, YOU).find(x => x.iid === sel.action.unit) ?? null) : null,
    awakening = growth.find(a => a.type === 'awaken'),
    fusion = growth.find(a => a.type === 'fuse');
  const confirmAction: Action | null = !act
    ? null
    : sel?.kind === 'grow'
      ? sel.action
      : playAction
        ? problem(view, playAction)
          ? null
          : playAction
        : sel?.kind === 'attack'
          ? sel.ids.length
            ? { type: 'attack', side: YOU, attackers: sel.ids }
            : null
          : sel?.kind === 'block'
            ? { type: 'block', side: YOU, blocks: sel.pairs }
            : null;
  const canPass = act && (view.phase === 'main' || view.phase === 'window');
  const confirm = useCallback(() => {
    if (confirmAction) {
      if (!ctl.act(confirmAction)) setSel(null);
    }
  }, [ctl, confirmAction, setSel]);
  const pass = () => {
    if (canPass) {
      setSel(null);
      ctl.act({ type: 'pass', side: YOU });
    }
  };
  const cancel = () => {
    grab.current = null;
    setHeld(null);
    if (sel?.kind === 'block') setSel({ kind: 'block', pairs: [], pick: null });
    else setSel(null);
  };

  const pickCard = (iid: number) => {
    if (swallow.current) return;
    if (!playable.has(iid)) {
      const c = me.hand.find(x => x.iid === iid)!;
      ctl.refuse(whyNot(iid), c.card);
      return;
    }
    ctl.notice = '';
    setSel(s =>
      s?.kind === 'card' && s.iid === iid
        ? view.phase === 'block'
          ? { kind: 'block', pairs: [], pick: null }
          : null
        : { kind: 'card', iid, slot: null, targets: [] },
    );
  };
  function whyNot(iid: number): string {
    const c = me.hand.find(x => x.iid === iid)!,
      card = CARD[c.card];
    if (view.phase === 'mulligan') return '';
    if (!act) return 'Wait for your turn';
    const slot = me.units.findIndex(x => !x),
      base = problem(view, { type: 'play', side: YOU, card: iid, targets: [], ...(isUnitCard(card) ? { slot: Math.max(0, slot) } : {}) });
    if (base && !/target/i.test(base)) return base;
    return 'No legal target right now';
  }
  const pickUnit = (unit: SnapUnit) => {
    if (swallow.current) return;
    if (!sel) {
      setLook({ id: unit.def, unit });
      return;
    }
    setInspect({ card: unit.def, unit });
    const ref = `u:${unit.iid}`;
    if (sel?.kind === 'card') {
      if (targetChoices.includes(ref)) setSel({ ...sel, targets: [...sel.targets, ref] });
      else if (sel.targets.includes(ref)) setSel({ ...sel, targets: sel.targets.filter(t => t !== ref) });
      return;
    }
    if (sel?.kind === 'attack') {
      if (unit.owner === YOU && ready.includes(unit.iid))
        setSel({ kind: 'attack', ids: sel.ids.includes(unit.iid) ? sel.ids.filter(i => i !== unit.iid) : [...sel.ids, unit.iid] });
      return;
    }
    if (sel?.kind === 'block' && view.attack) {
      const attacking = view.attack.lanes.some(l => l.attacker === unit.iid);
      if (attacking) {
        setSel(
          sel.pairs.some(p => p[0] === unit.iid)
            ? { ...sel, pairs: sel.pairs.filter(p => p[0] !== unit.iid), pick: unit.iid }
            : { ...sel, pick: unit.iid },
        );
        return;
      }
      if (unit.owner !== YOU || unit.exhausted) return;
      if (sel.pairs.some(p => p[1] === unit.iid)) {
        setSel({ ...sel, pairs: sel.pairs.filter(p => p[1] !== unit.iid) });
        return;
      }
      const lane = sel.pick ?? view.attack.lanes.find(l => !sel.pairs.some(p => p[0] === l.attacker))?.attacker;
      if (lane === undefined) return;
      setSel({ kind: 'block', pairs: [...sel.pairs.filter(p => p[0] !== lane), [lane, unit.iid]], pick: null });
      return;
    }
  };
  const pickStack = (id: number) => {
    const ref = `s:${id}`;
    if (sel?.kind === 'card' && targetChoices.includes(ref)) setSel({ ...sel, targets: [ref] });
  };
  return {
    playable,
    ready,
    canAttack,
    slotChoices,
    targetChoices,
    needSlot,
    choicesFor,
    toPlay,
    cancel,
    confirm,
    pass,
    awakening,
    fusion,
    pickCard,
    confirmAction,
    def,
    champion,
    playAction,
    chosen,
    pickUnit,
    whyNot,
    pickStack,
    canPass,
  };
}
export type Choices = ReturnType<typeof useChoices>;
