import { useEffect, useMemo, useRef, useState } from 'react';
import { traitStates, type Done } from '../../core/match';
import { standings } from '../../core/tournament';
import { neutralFor } from '../../content/neutrals';
import { simulate } from '../../core/battle';
import type { BattleResult } from '../../core/battle/shared';
import type { ViewUnit } from '../../presentation/Actor';
import { cvSfx } from '../../presentation/audio';
import type { OnlineNote } from '../../save/save';
import type { Presence } from '../Standings';
import { Countdown } from '../../net/clock';
import type { FightMsg, IntentBody } from '../../net/protocol';
import type { TableState } from './useTableState';
/** An online table: every frame comes from the server. */
export function useOnlineTable({ state }: { state: TableState }) {
  const {
    view,
    on,
    net,
    setTime,
    say,
    mark,
    scouting,
    scene,
    setPhase,
    setBanner,
    gearOf,
    setFightLog,
    setTape,
    setResult,
    setSel,
    setScouting,
    t,
    endSent,
    me,
    acc,
    nameOf,
    setEnd,
    setConfirmSell,
    setMenu,
    m,
    phase,
  } = state;
  /* ------------------------------------------------------------------ online table: every frame comes from the server */
  const [played, setPlayed] = useState(0),
    [desync, setDesync] = useState(false),
    [onlineNote, setOnlineNote] = useState<OnlineNote | null>(null),
    [noteSaved, setNoteSaved] = useState(true);
  const H = useRef({ round: 0, fight: -1, over: -1, fightRound: 0 }),
    cd = useRef(new Countdown()),
    fightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const meSrv = view?.seat ?? 0,
    myPub = view?.seats.find(s => s.seat === meSrv),
    readyOn = !!on && !!myPub?.ready,
    away = !!on && myPub?.control === 'away',
    loc = on?.rep.loc ?? ((x: number) => x);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the replica is new whenever its seats move, and seq covers the roster
  const marks = useMemo(() => {
    if (!on || !view) return undefined;
    const live = net!.roster,
      o: Record<number, Presence> = {};
    for (const s of view.seats) {
      const r = live?.find(x => x.seat === s.seat);
      o[loc(s.seat)] = {
        human: s.human,
        ready: r ? r.ready : s.ready,
        away: (r ? r.control : s.control) === 'away',
        off: !(r ? r.connected : s.connected),
      };
    }
    return o;
  }, [on, view, net?.seq]);
  useEffect(() => {
    if (!on || !net) return;
    const tick = () => {
      const left = cd.current.read(net.view?.deadline ?? null, net.serverNow());
      setTime(left === null ? 0 : Math.ceil(left / 1000));
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [on, net, setTime]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: one notice per refusal
  useEffect(() => {
    const r = net?.reject;
    if (!r) return;
    say(r.msg, true);
    cvSfx('deny');
  }, [net?.reject?.n]);
  const go = (body: IntentBody, pre: Done | null, okText: string | null, sfx: Parameters<typeof cvSfx>[0], tag: string): boolean => {
    if (pre && !pre.ok) {
      say(pre.reason, true);
      cvSfx('deny');
      return false;
    }
    const r = net!.intent(body);
    if ('error' in r) {
      say(r.error, true);
      cvSfx('deny');
      return false;
    }
    if (okText) say(okText);
    cvSfx(sfx);
    if (tag) mark(tag);
    return true;
  };
  const onlineReady = () => {
    if (!net || !view) return;
    if (scouting !== null) {
      say('You are viewing a rival. Return to your board first.', true);
      cvSfx('deny');
      return;
    }
    const r = net.intent({ type: 'lockin', on: !readyOn });
    if ('error' in r) {
      say(r.error, true);
      cvSfx('deny');
      return;
    }
    cvSfx('ready');
    mark('ready');
  };
  const playOnline = (fm: FightMsg) => {
    if (!scene || !net) return;
    H.current.fightRound = fm.round;
    const res = simulate(fm.specs, fm.seed);
    if (res.hash !== fm.hash) {
      setDesync(true);
      setPhase('combat');
      setBanner(null);
      return;
    }
    const swap = !fm.first,
      orient = (r: BattleResult): BattleResult =>
        swap
          ? {
              ...r,
              winner: r.winner === null ? null : ((1 - r.winner) as 0 | 1),
              hpLeft: [r.hpLeft[1], r.hpLeft[0]],
              hpStart: [r.hpStart[1], r.hpStart[0]],
            }
          : r;
    const units: ViewUnit[] = fm.specs.map(s => ({
        uid: s.uid,
        def: s.def,
        rank: s.rank,
        side: swap ? ((1 - s.side) as 0 | 1) : s.side,
        cell: s.cell,
        gear: gearOf(s.uid),
      })),
      ores = orient(res);
    on!.setFlip(swap);
    setFightLog({ round: fm.round, seats: units });
    setTape({ key: Date.now(), r: ores, seats: units });
    setResult(null);
    setPhase('locked');
    setSel(null);
    setScouting(null);
    setBanner('FORMATIONS LOCKED');
    cvSfx('ready');
    const wait = Math.max(0, fm.startsAt - net.serverNow());
    if (fightTimer.current) clearTimeout(fightTimer.current);
    fightTimer.current = setTimeout(() => {
      scene.play(res, units, () => {
        setResult(ores);
        setPlayed(fm.round);
        cvSfx(ores.winner === 0 ? 'win' : ores.winner === 1 ? 'lose' : 'tick');
      });
      scene.setSpeed(1);
      const late = net.serverNow() - fm.startsAt;
      if (late > 200) scene.seek(late / 50);
      setPhase('combat');
      setBanner(null);
    }, wait);
  };
  const finishOnline = () => {
    if (!net?.over || !view || !t || endSent.current) return;
    endSent.current = true;
    const o = net.over;
    setPhase('over');
    scene?.clearUnits();
    const tr = traitStates(me).filter(x => x.tier >= 0),
      field = Object.values(me.board).map(u => me.pieces[u].def),
      best = Object.entries(view.stats.byDef).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null,
      place = t.match.placements.indexOf(0) + 1;
    acc.current = {
      damage: view.stats.damage,
      byDef: view.stats.byDef,
      forms: view.stats.forms,
      fusions: view.stats.fusions,
      rank3: view.stats.rank3,
      hist: view.hist.map(h => ({
        round: h.round,
        kind: h.kind,
        foe: h.kind === 'neutral' ? (neutralFor(h.round)?.name ?? 'Neutral') : h.foe === null ? 'an echo' : nameOf(loc(h.foe)),
        res: h.res,
        lost: h.lost,
        secs: Math.round(h.ticks / 20),
      })),
    };
    setEnd({
      rows: standings(t),
      traits: tr.map(x => ({ id: x.id, tier: x.tier, count: x.count })),
      field,
      best,
      seed: 0,
      difficulty: view.difficulty,
    });
    const note: OnlineNote = {
      id: o.matchId,
      receipt: o.receipt,
      place,
      humans: view.seats.filter(s => s.human).length,
      rounds: t.match.history.length,
      difficulty: view.difficulty,
      arena: view.arena,
      ts: Date.now(),
    };
    setOnlineNote(note);
    setNoteSaved(on!.onNote ? on!.onNote(note) : true);
  };
  useEffect(() => {
    if (!on || !net || !view || !scene) return;
    const h = H.current;
    if (view.phase === 'prep' && h.round !== view.round) {
      h.round = view.round;
      if (fightTimer.current) {
        clearTimeout(fightTimer.current);
        fightTimer.current = null;
      }
      scene.clearUnits();
      on.setFlip(false);
      setResult(null);
      setSel(null);
      setScouting(null);
      setConfirmSell(false);
      setMenu(x => (x === 'board' ? null : x));
      setPhase(ph => (me.eliminated ? (ph === 'watch' ? 'watch' : 'out') : 'prep'));
      const n = neutralFor(view.round),
        foe = view.foe !== null && !view.neutral ? loc(view.foe) : null;
      setBanner(
        n
          ? `ROUND ${view.round} · ${n.name.toUpperCase()}`
          : foe !== null
            ? `ROUND ${view.round} · VS ${nameOf(foe).toUpperCase()}`
            : `ROUND ${view.round}`,
      );
    }
    if (net.fight && net.fight.rev !== h.fight) {
      h.fight = net.fight.rev;
      playOnline(net.fight);
    }
    // net is live: `over` can land after this render drew the `result` frame (already phase over, no placements yet); finish on the frame that carries them
    if (net.over && net.over.rev !== h.over && m.placements.length === m.seats.length) {
      h.over = net.over.rev;
      finishOnline();
    }
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: seq covers the result
  useEffect(() => {
    if (
      on &&
      net?.result &&
      played === net.result.round &&
      H.current.fightRound === net.result.round &&
      (phase === 'combat' || phase === 'locked')
    )
      setPhase('result');
  }, [on, net?.seq, played, phase]);
  useEffect(
    () => () => {
      if (fightTimer.current) clearTimeout(fightTimer.current);
    },
    [],
  );
  return { readyOn, away, go, onlineReady, loc, marks, desync, played, H, onlineNote, noteSaved };
}
export type OnlineTable = ReturnType<typeof useOnlineTable>;
