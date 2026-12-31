import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { chooseCommand, chooseReplacement } from '../../core/ai';
import {
  legalCommands,
  replaceFainted,
  resolveTurn,
  standing,
  type BattleState,
  type Command,
  type Ev,
  type Grade,
} from '../../core/battle';
import type { Options } from '../../core/progress';
import { hash32 } from '../../core/rng';
import { eventPlayer } from './playEvents';
import type { BattleNet } from './shared';
import type { BattleStage } from './useBattleStage';
import type { BeatApi, BeatEv } from './useBeat';

/** the orders the foes have already given for this turn; they never depend on yours */
export const foeOrders = (st: BattleState, seed: number): Command[] =>
  st.phase === 'choose' ? chooseCommand(st, 1, hash32(seed, st.turn, st.rng)) : [];
/** Orders so far plus every one that is not a choice: a fallen or reeling creature waits, a gathered technique lands, a partner joins the joint attack. */
export function fillForced(st: BattleState, orders: Command[]): Command[] {
  const out = [...orders],
    n = st.sides[0].active.length;
  while (out.length < n) {
    const legal = legalCommands(st, 0, out.length, out[0]);
    if (legal.length !== 1) break;
    out.push(legal[0]);
  }
  return out;
}
/** Resolves a turn, plays it, stops at every press and hands the turn back. */
export function usePlayback({
  stage,
  beats,
  options,
  onDone,
  net,
  seed,
  onItemsChange,
}: {
  stage: BattleStage;
  beats: BeatApi;
  options: Options;
  onDone: (final: BattleState) => void;
  net: BattleNet | undefined;
  seed: number;
  onItemsChange: ((items: Record<string, number>) => void) | undefined;
}) {
  const {
    alive,
    doneRef,
    setSt,
    setMenu,
    setBusy,
    setOrders,
    setCare,
    orders,
    st,
    busy,
    setBagItem,
    menu,
    anim,
    setAnim,
    setAnimRaw,
    disp,
  } = stage;
  const playAll = async (before: BattleState, after: BattleState, evs: Ev[]) => {
    const p = eventPlayer(stage, options, before);
    await p.run(evs);
    if (alive.current) p.end(after);
  };
  const finish = (s: BattleState) => {
    if (doneRef.current) return;
    doneRef.current = true;
    setTimeout(() => alive.current && onDone(s), 400);
  };
  /** after a turn: the opponent fills its empty places, the player is asked, or the battle is over */
  const settle = async (s: BattleState) => {
    let cur = s;
    while (cur.phase === 'replace' && cur.need[1].length) {
      const r = replaceFainted(cur, 1, chooseReplacement(cur, 1)),
        was = cur;
      cur = r.state;
      await playAll(was, cur, r.events);
      if (!alive.current) return;
      setSt(cur);
    }
    if (cur.phase === 'over') return finish(cur);
    if (cur.phase === 'replace') setMenu('switch');
    setBusy(false);
  };
  const turn = async (cmds: Command[]) => {
    const before = st,
      foe = foeOrders(before, seed),
      given: Grade[] = [],
      p = eventPlayer(stage, options, before);
    let r = resolveTurn(before, [cmds, foe], given),
      from = 0;
    for (;;) {
      const stop = r.awaiting === null ? -1 : r.events.findIndex(e => e.k === 'beat' && e.n === r.awaiting);
      await p.run(r.events.slice(from, stop < 0 ? undefined : stop + 1));
      if (!alive.current) return;
      if (stop < 0) break;
      given.push(await beats.ask(r.events[stop] as BeatEv));
      if (!alive.current) return;
      r = resolveTurn(before, [cmds, foe], given);
      from = stop + 1;
    }
    p.end(r.state);
    setSt(r.state);
    onItemsChange?.(r.state.sides[0].items);
    await settle(r.state);
  };
  const now = useRef({ st, playAll, finish });
  now.current = { st, playAll, finish };
  useEffect(() => {
    if (!net) return;
    let live = true;
    (async () => {
      while (live) {
        const u = await net.next();
        if (!live) return;
        const before = now.current.st;
        setBusy(true);
        setMenu(null);
        await now.current.playAll(before, u.state, u.events);
        if (!live) return;
        setSt(u.state);
        now.current.st = u.state;
        setOrders([]);
        if (u.state.phase === 'over') {
          now.current.finish(u.state);
          continue;
        }
        const mine = u.state.phase === 'replace' && u.state.need[0].length > 0;
        if (mine) setMenu('switch');
        setBusy(u.state.phase === 'replace' && !mine);
      }
    })();
    return () => {
      live = false;
    };
  }, [net, setMenu, setBusy, setSt, setOrders]);
  /** Gives the order of the creature whose turn it is to choose; the last one starts the turn. */
  const commit = (cmd: Command) => {
    if (busy || st.phase !== 'choose') return;
    setMenu(null);
    setBagItem(null);
    setCare(null);
    submit(fillForced(st, [...fillForced(st, orders), cmd]));
  };
  /** A joint attack takes the whole side's turn. */
  const commitJoint = (slot: number, cmd: Command) => {
    if (busy || st.phase !== 'choose') return;
    submit(st.sides[0].active.map((_, n) => (n === slot ? cmd : standing(st, 0).includes(n as 0 | 1) ? { t: 'assist' } : { t: 'wait' })));
  };
  const submit = (all: Command[]) => {
    if (all.length < st.sides[0].active.length) {
      setOrders(all);
      return;
    }
    setBusy(true);
    setOrders([]);
    if (net) net.sendCmd(st.turn, all);
    else void turn(all);
  };
  const undo = () => {
    if (!busy) setOrders([]);
  };
  const replace = async (idx: number) => {
    if (st.phase !== 'replace' || !st.need[0].length) return;
    setMenu(null);
    if (net) {
      // two empty places: the second choice follows the first
      const r = replaceFainted(st, 0, idx).state;
      net.sendReplace(st.turn, idx);
      if (r.need[0].length) {
        stage.setPicked(idx);
        setMenu('switch');
      } else setBusy(true);
      return;
    }
    setBusy(true);
    const r = replaceFainted(st, 0, idx);
    await playAll(st, r.state, r.events);
    if (!alive.current) return;
    setSt(r.state);
    await settle(r.state);
  };
  useEffect(() => {
    if (st.phase === 'replace' && st.need[0].length && !busy && menu !== 'switch') setMenu('switch');
  }, [st, busy, menu, setMenu]);
  // a turn in which nobody has a choice plays on by itself
  const auto = useRef<(all: Command[]) => void>(submit);
  auto.current = submit;
  useEffect(() => {
    if (busy || st.phase !== 'choose' || orders.length) return;
    const all = fillForced(st, []);
    if (all.length < st.sides[0].active.length) return;
    const t = setTimeout(() => auto.current(all), 450);
    return () => clearTimeout(t);
  }, [st, busy, orders]);
  const calm = useCallback(() => setAnim(null), [setAnim]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: setAnim only wraps setters
  useEffect(() => {
    if (!anim) return;
    const t = setTimeout(calm, 600);
    return () => clearTimeout(t);
  }, [anim]);
  // a beat belongs to the creature it was played on: a replacement never inherits the previous fighter's faint or recoil
  const places = disp.active.flat().join();
  useLayoutEffect(() => {
    setAnimRaw(null);
  }, [places, setAnimRaw]);
  return { commit, commitJoint, undo, replace };
}
export type Playback = ReturnType<typeof usePlayback>;
