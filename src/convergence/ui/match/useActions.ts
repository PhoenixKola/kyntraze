import { RELIC_NAME } from './shared';
import { useCallback } from 'react';
import {
  buy,
  buyXp,
  canPlace,
  choose,
  equip,
  place,
  reroll,
  rerollCost,
  sell,
  sellValueFor,
  setLock,
  unequip,
  xpCostOf,
  RULES,
  type Loc,
  type Done,
  canBuy,
  canChoose,
  canEquip,
  canSell,
} from '../../core/match';
import { beforeSale, undoSale } from '../../core/undo';
import { fillPlan } from '../../core/fill';
import { defOf } from '../../content/units';
import { cvSfx } from '../../presentation/audio';
import type { TableState } from './useTableState';
import type { OnlineTable } from './useOnlineTable';
import type { Board } from './useBoard';
/** What a player can do between fights. Online the server is asked, locally the rules run at once. */
export function useActions({ state, online, board }: { state: TableState; online: OnlineTable; board: Board }) {
  const {
    say,
    mark,
    bump,
    me,
    reduced,
    benchRefs,
    stageEl,
    proj,
    flyId,
    setFlyers,
    on,
    phase,
    m,
    shopRefs,
    setSel,
    setConfirmSell,
    setRelicSel,
    setScouting,
    sale,
    setSale,
  } = state;
  const { readyOn, away, go } = online;
  const { scoutSeat } = board;
  /* ------------------------------------------------------------------ actions */
  const act = useCallback(
    (r: Done, ok: string | null, sfx: Parameters<typeof cvSfx>[0] = 'place', tag = '') => {
      if (r.ok) {
        setSale(null);
        if (ok) say(ok);
        cvSfx(sfx);
        if (tag) mark(tag);
      } else {
        say(r.reason, true);
        cvSfx('deny');
      }
      bump();
      return r.ok;
    },
    [say, mark, bump, setSale],
  );
  const locOfPiece = (uid: number): Loc | null => {
    const b = me.bench.indexOf(uid);
    if (b >= 0) return { bench: b };
    const c = Object.keys(me.board).find(k => me.board[Number(k)] === uid);
    return c ? { cell: Number(c) } : null;
  };
  const fly = (from: DOMRect | null | undefined, uid: number | null, def: string) => {
    if (reduced || !from || uid === null) return;
    requestAnimationFrame(() => {
      const l = locOfPiece(uid);
      let to: DOMRect | null = null;
      if (l && 'bench' in l) to = benchRefs.current[l.bench]?.getBoundingClientRect() ?? null;
      else if (l && stageEl) {
        const pt = proj.cell(l.cell),
          r = stageEl.getBoundingClientRect();
        to = new DOMRect(r.left + pt.x - 24, r.top + pt.y - 40, 48, 48);
      }
      if (!to) return;
      const id = ++flyId.current;
      setFlyers(f => [...f, { id, from, to: to!, def }]);
      setTimeout(() => setFlyers(f => f.filter(x => x.id !== id)), 460);
    });
  };
  const guard = () => {
    if (on && readyOn) {
      say('Cancel Ready to change your formation.', true);
      cvSfx('deny');
      return true;
    }
    if (on && away) {
      say('A bot is playing your seat. You resume at the start of the next round.', true);
      cvSfx('deny');
      return true;
    }
    if (scoutSeat) {
      say('You are viewing a rival. Return to your board to act.', true);
      cvSfx('deny');
      return true;
    }
    return phase !== 'prep';
  };
  const doBuy = (slot: number) => {
    if (guard()) return;
    if (on) {
      go({ type: 'buy', slot }, canBuy(m, 0, slot), null, 'buy', 'buy');
      return;
    }
    const def = me.shop[slot],
      from = shopRefs.current[slot]?.getBoundingClientRect(),
      before = new Set(Object.keys(me.pieces).map(Number));
    if (!def) {
      say('That offer is empty.', true);
      cvSfx('deny');
      return;
    }
    const ok = act(buy(m, 0, slot), `Bought ${defOf(def).name}.`, 'buy', 'buy');
    if (ok) {
      const fresh =
        Object.keys(me.pieces)
          .map(Number)
          .find(u => !before.has(u)) ?? null;
      fly(from, fresh, def);
    }
  };
  const doPlace = (uid: number, to: Loc) => {
    if (guard()) return;
    if (on) {
      const pre = canPlace(m, 0, uid, to);
      if (!pre.ok) {
        say(pre.reason, true);
        cvSfx('deny');
        return;
      }
      place(m, 0, uid, to);
      if (go({ type: 'place', uid, ...('bench' in to ? { bench: to.bench } : { cell: to.cell }) }, null, null, 'place', 'place')) {
        setSel(null);
        mark('cell' in to ? 'field' : 'bench');
      }
      bump();
      return;
    }
    const r = place(m, 0, uid, to);
    if (act(r, null, 'place', 'place') && r.ok) {
      setSel(null);
      if ('cell' in to) mark('field');
      else mark('bench');
    }
  };
  /** the strongest benched units onto the free places */
  const doFill = () => {
    if (guard()) return;
    const plan = fillPlan(m, 0);
    if (!plan.length) {
      say(me.bench.some(u => u !== null) ? 'No free place for another unit.' : 'Your bench is empty.', true);
      cvSfx('deny');
      return;
    }
    for (const x of plan) doPlace(x.uid, { cell: x.cell });
    say(`Fielded ${plan.map(x => defOf(me.pieces[x.uid].def).name).join(', ')}.`);
  };
  const doSell = (uid: number) => {
    if (guard()) return;
    const pc = me.pieces[uid];
    if (!pc) return;
    if (on) {
      if (go({ type: 'sell', uid }, canSell(m, 0, uid), null, 'sell', 'sell')) {
        setSel(null);
        setConfirmSell(false);
      }
      return;
    }
    const v = sellValueFor(me, pc),
      back = beforeSale(m, 0);
    if (act(sell(m, 0, uid), `Sold ${defOf(pc.def).name} for ${v} Aether.`, 'sell', 'sell')) {
      setSel(null);
      setConfirmSell(false);
      setSale({ back, name: defOf(pc.def).name });
    }
  };
  const doUndo = () => {
    if (!sale || guard() || !undoSale(m, sale.back)) return;
    setSale(null);
    say(`${sale.name} is back.`);
    cvSfx('place');
    bump();
  };
  const doReroll = () => {
    if (guard()) return;
    if (on) {
      go(
        { type: 'reroll' },
        me.aether < rerollCost(me) ? { ok: false, reason: `A reroll costs ${rerollCost(me)} Aether.` } : null,
        null,
        'reroll',
        'reroll',
      );
      return;
    }
    act(reroll(m, 0), null, 'reroll', 'reroll');
  };
  const doXp = () => {
    if (guard()) return;
    if (on) {
      go(
        { type: 'xp' },
        me.level >= RULES.maxLevel
          ? { ok: false, reason: 'You are at the top level.' }
          : me.aether < xpCostOf(me)
            ? { ok: false, reason: `Training costs ${xpCostOf(me)} Aether.` }
            : null,
        null,
        'buy',
        'xp',
      );
      return;
    }
    act(buyXp(m, 0), `Trained: +${RULES.xpBuy} XP.`, 'buy', 'xp');
  };
  const doEquip = (inst: number, uid: number) => {
    if (guard()) return;
    if (on) {
      if (go({ type: 'equip', inst, uid }, canEquip(m, 0, inst, uid), null, 'place', 'equip')) setRelicSel(null);
      return;
    }
    const r = equip(m, 0, inst, uid);
    if (act(r, `Equipped ${RELIC_NAME(m, inst)} on ${defOf(me.pieces[uid].def).name}.`, 'place', 'equip')) setRelicSel(null);
  };
  const doUnequip = (uid: number, inst: number) => {
    if (guard()) return;
    if (on) {
      go({ type: 'unequip', uid, inst }, null, null, 'place', 'unequip');
      return;
    }
    act(unequip(m, 0, uid, inst), 'Relic returned to your inventory.', 'place', 'unequip');
  };
  const doPick = (i: number) => {
    if (guard()) return;
    if (on) {
      go({ type: 'choose', index: i }, canChoose(m, 0, i), null, 'buy', 'choose');
      return;
    }
    act(choose(m, 0, i), 'Choice made.', 'buy', 'choose');
  };
  const doLock = () => {
    if (guard()) return;
    if (on) {
      go({ type: 'shoplock', on: !me.locked }, null, null, 'lock', 'lock');
      return;
    }
    setSale(null);
    setLock(m, 0, !me.locked);
    cvSfx('lock');
    mark('lock');
    say(me.locked ? 'Shop unlocked.' : 'Shop locked: these offers stay next round.');
    bump();
  };
  const scout = (seat: number | null) => {
    if (phase !== 'prep') return;
    setScouting(seat);
    setSel(null);
    if (seat !== null) mark('scout');
  };
  return { doFill, doPlace, doSell, doUndo, doEquip, doBuy, doReroll, doXp, doLock, locOfPiece, doUnequip, scout, doPick };
}
export type Actions = ReturnType<typeof useActions>;
