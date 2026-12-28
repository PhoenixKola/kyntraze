import { useEffect } from 'react';
import { NEAR_CELLS, centre, neighbors } from '../../core/hex';
import type { Board } from './useBoard';
import type { TableState } from './useTableState';
import type { Actions } from './useActions';
import type { Fight } from './useFight';
import { usePadLost } from '../../../ui/padLost';
/** Pointer, touch and keyboard on the board. */
export function useTableInput({ board, state, actions, bout }: { board: Board; state: TableState; actions: Actions; bout: Fight }) {
  const { live } = board;
  const {
    setSel,
    stageEl,
    me,
    setDrag,
    setHover,
    proj,
    scene,
    gearOf,
    suppress,
    say,
    setRelicSel,
    setRdrag,
    setConfirmSell,
    mark,
    relicSel,
    sel,
    menu,
    scouting,
    setScouting,
    phase,
    setMenu,
    on,
    setPaused,
    setCursor,
    hover,
    confirmSell,
  } = state;
  const { doPlace, doSell, doEquip, doBuy, doReroll, doXp, doLock, doUndo, doFill } = actions;
  const { ready } = bout;
  /* ------------------------------------------------------------------ pointer: select, click-to-place, drag */
  const startDrag = (e: React.PointerEvent, uid: number) => {
    if (!live || e.button > 0) return;
    const x0 = e.clientX,
      y0 = e.clientY;
    let started = false;
    const move = (ev: PointerEvent) => {
      if (!started && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
      started = true;
      setSel(uid);
      const r = stageEl?.getBoundingClientRect(),
        pc = me.pieces[uid],
        hud = !!document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.cv-dock, .cv-top, .cv-side, .cv-rail');
      if (!r || !pc) return;
      setDrag(d => (d && !d.hud && !hud ? d : { uid, x: ev.clientX, y: ev.clientY, hud }));
      setHover(hud ? -1 : proj.cellAt(ev.clientX - r.left, ev.clientY - r.top));
      scene?.setHeld({ uid, def: pc.def, rank: pc.rank, gear: gearOf(uid), x: ev.clientX - r.left, y: ev.clientY - r.top, hidden: hud });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!started) return;
      suppress.current = true;
      setTimeout(() => {
        suppress.current = false;
      }, 60);
      setDrag(null);
      setHover(-1);
      scene?.setHeld(null);
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null,
        bench = el?.closest<HTMLElement>('[data-bench]'),
        sellZone = el?.closest('[data-sell]'),
        r = stageEl?.getBoundingClientRect();
      if (bench) doPlace(uid, { bench: Number(bench.dataset.bench) });
      else if (sellZone) doSell(uid);
      else if (r && !el?.closest('.cv-dock, .cv-top, .cv-side, .cv-rail')) {
        const c = proj.cellAt(ev.clientX - r.left, ev.clientY - r.top);
        if (c >= 0) doPlace(uid, { cell: c });
        else {
          say('Dropped outside the board: nothing changed.');
          setSel(null);
        }
      } else setSel(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const cellOf = (uid: number) => Number(Object.keys(me.board).find(c => me.board[Number(c)] === uid) ?? -1);
  /** your unit under the pointer: its body or cell on the board, or its place on the bench */
  const under = (ev: PointerEvent): number | null => {
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null,
      bench = el?.closest<HTMLElement>('[data-bench]'),
      r = stageEl?.getBoundingClientRect();
    if (bench) return me.bench[Number(bench.dataset.bench)] ?? null;
    if (!r || el?.closest('.cv-dock, .cv-top, .cv-side, .cv-rail')) return null;
    return me.board[proj.unitAt(Object.keys(me.board).map(Number), ev.clientX - r.left, ev.clientY - r.top)] ?? null;
  };
  const startRelicDrag = (e: React.PointerEvent, inst: number) => {
    if (!live || e.button > 0) return;
    const x0 = e.clientX,
      y0 = e.clientY;
    let started = false;
    const move = (ev: PointerEvent) => {
      if (!started && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
      if (!started) setMenu(null);
      started = true;
      setRelicSel(inst);
      const uid = under(ev);
      setRdrag({ inst, x: ev.clientX, y: ev.clientY, uid });
      setHover(uid === null ? -1 : cellOf(uid));
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      if (!started) return;
      suppress.current = true;
      setTimeout(() => {
        suppress.current = false;
      }, 60);
      setRdrag(null);
      setHover(-1);
      const target = under(ev);
      if (target !== null) doEquip(inst, target);
      else say('Drop it on one of your units, on the board or the bench. It is still in your hand: click a unit to equip it.');
    };
    // capture: the panels sheet of small windows keeps pointer events to itself
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  };
  const pick = (uid: number) => {
    if (suppress.current) return;
    setConfirmSell(false);
    setSel(s => (s === uid ? null : uid));
    mark('select');
  };
  const clickCell = (id: number) => {
    if (suppress.current || !live) return;
    const here = me.board[id];
    if (relicSel !== null && here !== undefined) {
      doEquip(relicSel, here);
      return;
    }
    if (sel !== null && here !== sel) {
      doPlace(sel, { cell: id });
      return;
    }
    if (here !== undefined) pick(here);
    else setSel(null);
  };
  const clickBench = (i: number) => {
    if (suppress.current || !live) return;
    const u = me.bench[i];
    if (relicSel !== null && u !== null) {
      doEquip(relicSel, u);
      return;
    }
    if (sel !== null && u !== sel) {
      doPlace(sel, { bench: i });
      return;
    }
    if (u !== null) pick(u);
    else setSel(null);
  };

  /* ------------------------------------------------------------------ keyboard */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        if (menu) return;
        if (scouting !== null) setScouting(null);
        else if (sel !== null) setSel(null);
        else if (phase === 'prep' || phase === 'combat' || phase === 'result') setMenu('pause');
        return;
      }
      if (menu || phase !== 'prep' || e.ctrlKey || e.metaKey || e.altKey || me.pending.length) return;
      if (e.key >= '1' && e.key <= '5') {
        doBuy(Number(e.key) - 1);
        e.preventDefault();
      } else if (e.key === 'r' || e.key === 'R') doReroll();
      else if (e.key === 'e' || e.key === 'E') doXp();
      else if (e.key === 'l' || e.key === 'L') doLock();
      else if (e.key === 'z' || e.key === 'Z') doUndo();
      else if (e.key === 'f' || e.key === 'F') doFill();
      else if (e.key === 's' || e.key === 'S') {
        const uid = sel ?? (hover >= 0 ? (me.board[hover] ?? null) : null);
        if (uid === null) say('Select a unit to sell it.', true);
        else if (!on || confirmSell) doSell(uid);
        else {
          setSel(uid);
          setConfirmSell(true);
        }
      } else if (e.key === 'g' || e.key === 'G') ready();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  usePadLost(() => {
    if (!on && !menu && phase !== 'over') setMenu('pause');
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a table is online or not for its whole life
  useEffect(() => {
    if (on) return;
    if (menu && menu !== 'board') {
      scene?.pause(true);
      setPaused(true);
    } else if (phase === 'combat' || phase === 'replay') {
      scene?.pause(false);
      setPaused(false);
    }
  }, [menu, scene, phase]);
  const moveCursor = (e: React.KeyboardEvent, id: number) => {
    const dir = e.key === 'ArrowLeft' ? 'W' : e.key === 'ArrowRight' ? 'E' : e.key === 'ArrowUp' ? 'N' : e.key === 'ArrowDown' ? 'S' : null;
    if (!dir) return;
    e.preventDefault();
    const c0 = centre(id);
    let best = -1,
      bd = Infinity;
    for (const n of neighbors(id)) {
      if (!NEAR_CELLS.includes(n)) continue;
      const c = centre(n),
        dx = c.x - c0.x,
        dy = c.y - c0.y;
      const ok =
        dir === 'W' ? dx < -0.4 && Math.abs(dy) < 0.3 : dir === 'E' ? dx > 0.4 && Math.abs(dy) < 0.3 : dir === 'N' ? dy < -0.3 : dy > 0.3;
      if (ok && Math.abs(dx) < bd) {
        bd = Math.abs(dx);
        best = n;
      }
    }
    if (best >= 0) {
      setCursor(best);
      requestAnimationFrame(() => stageEl?.querySelector<HTMLElement>(`[data-cell="${best}"]`)?.focus());
    }
  };
  return { startRelicDrag, clickCell, moveCursor, startDrag, clickBench };
}
export type TableInput = ReturnType<typeof useTableInput>;
