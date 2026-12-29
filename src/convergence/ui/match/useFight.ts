import { useCallback, useEffect } from 'react';
import { battleSpecs, fight, resolve, traitStates, type FightLog, pairingsFor } from '../../core/match';
import { prepareBot } from '../../core/bot';
import { finishRound, isOver, playRound, replayFight, spectateToEnd, standings } from '../../core/tournament';
import { defOf } from '../../content/units';
import { neutralAt } from '../../core/pace';
import type { BattleResult } from '../../core/battle/shared';
import type { MatchRecord } from '../../core/progress';
import type { ViewUnit } from '../../presentation/Actor';
import { cvSfx } from '../../presentation/audio';
import { prepSeconds } from '../Trial';
import type { EndData } from '../EndScreen';
import type { TableState } from './useTableState';
import type { OnlineTable } from './useOnlineTable';
import type { BodyProps } from './shared';
/** From a locked formation to the result, and watching on after an elimination. */
export function useFight({ state, online, p }: { state: TableState; online: OnlineTable; p: BodyProps }) {
  const {
    boardReady,
    acc,
    me,
    phase,
    scene,
    setPhase,
    setSel,
    setScouting,
    setBanner,
    mark,
    t,
    m,
    setResult,
    gearOf,
    setFightLog,
    setTape,
    bump,
    reduced,
    speed,
    setPaused,
    on,
    menu,
    hidden,
    settings,
    setTime,
    time,
    endSent,
    recRef,
    setEnd,
    onEnd,
    nameOf,
    result,
    setWatchBoard,
    setMenu,
    setReplay,
    replay,
    setSale,
    keep,
  } = state;
  const { onlineReady } = online;
  // planning is kept as it goes: closing the page or hiding it is the last moment the page can write
  useEffect(() => {
    if (!keep || phase !== 'prep') return;
    const save = () => keep(acc.current),
      hide = () => document.visibilityState === 'hidden' && save();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', hide);
    save();
    return () => {
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', hide);
      save();
    };
  }, [keep, phase, acc]);
  /* ------------------------------------------------------------------ the fight */
  const tally = (r: BattleResult, specs: ViewUnit[]) => {
    const mine = new Set(specs.filter(s => s.side === 0).map(s => s.uid)),
      a = acc.current;
    let dmg = 0;
    for (const s of specs)
      if (s.side === 0) {
        const d = r.tally[s.uid]?.dealt ?? 0;
        dmg += d;
        a.byDef[s.def] = (a.byDef[s.def] ?? 0) + d;
      }
    a.damage += dmg;
    for (const e of r.events) {
      if (!mine.has(e.actor) && !(e.kind === 'merge' && mine.has(e.target))) continue;
      if (e.kind === 'form' && e.dur > 0) a.forms++;
      else if (e.kind === 'merge') a.fusions++;
    }
    a.rank3 = Math.max(a.rank3, Object.values(me.pieces).filter(x => x.rank === 3).length);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: the helpers read the match, which is changed in place
  const startFight = useCallback(() => {
    if (phase !== 'prep' || !scene) return;
    setPhase('locked');
    setSale(null);
    setSel(null);
    setScouting(null);
    setBanner('FORMATIONS LOCKED');
    cvSfx('ready');
    mark('ready');
    let res: BattleResult | null;
    if (t) res = playRound(t, 0);
    else {
      prepareBot(m);
      res = fight(m);
    }
    if (!res) return;
    setResult(null);
    const units: ViewUnit[] = battleSpecs(m).map(s => ({
      uid: s.uid,
      def: s.def,
      rank: s.rank,
      side: s.side,
      cell: s.cell,
      gear: gearOf(s.uid),
    }));
    setFightLog({ round: m.round, seats: units });
    setTape({ key: Date.now(), r: res, seats: units });
    tally(res, units);
    keep?.(acc.current);
    bump();
    setTimeout(
      () => {
        scene.play(res, units, rr => {
          setResult(rr);
          cvSfx(rr.winner === 0 ? 'win' : rr.winner === 1 ? 'lose' : 'tick');
          scene.celebrate(rr.winner);
          setBanner(rr.winner === 0 ? 'VICTORY' : rr.winner === 1 ? 'DEFEAT' : 'DRAW');
          setTimeout(
            () => {
              setBanner(null);
              setPhase('result');
            },
            reduced ? 400 : 1500,
          );
        });
        scene.setSpeed(speed);
        setPaused(false);
        setPhase('combat');
        setBanner(null);
      },
      reduced ? 350 : 900,
    );
  }, [phase, scene, m, t, speed, reduced]);
  const ready = on ? onlineReady : startFight;
  const pausedClock = !!menu || hidden || !boardReady;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a table is online or not for its whole life
  useEffect(() => {
    if (on || phase !== 'prep' || !prepSeconds(settings, m.short) || pausedClock) return;
    const id = setInterval(() => setTime(x => x - 1), 1000);
    return () => clearInterval(id);
  }, [phase, settings, pausedClock, m.short]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a table is online or not for its whole life
  useEffect(() => {
    if (!on && phase === 'prep' && prepSeconds(settings, m.short) && time <= 0 && !pausedClock) ready();
  }, [time, phase, settings, pausedClock, ready, m.short]);

  const finishMatch = useCallback(() => {
    if (endSent.current || !t) return;
    endSent.current = true;
    setPhase('over');
    const pl = t.match.placements.indexOf(0) + 1,
      f = Object.values(me.board).map(u => me.pieces[u].def),
      defs = f,
      tr = traitStates(me).filter(x => x.tier >= 0);
    const best = Object.entries(acc.current.byDef).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null,
      top = [...tr].sort((a, b) => b.tier - a.tier || b.count - a.count || (a.id < b.id ? -1 : 1))[0];
    const rec: MatchRecord = {
      id: t.id,
      seed: t.seed,
      difficulty: t.difficulty,
      arena: settings.arena,
      place: pl,
      rounds: t.match.history.length,
      integrity: me.integrity,
      wins: me.wins,
      losses: me.losses,
      heroes: [...new Set(defs.filter(d => defOf(d).hero))],
      bestUnit: best,
      topTrait: top ? `${top.id}:${top.tier + 1}` : 'none',
      traitTiers: Math.max(0, ...tr.map(x => x.tier + 1)),
      damage: acc.current.damage,
      rank3: acc.current.rank3,
      forms: acc.current.forms,
      fusions: acc.current.fusions,
      ts: Date.now(),
      field: defs,
      ...(m.short ? { short: true as const } : {}),
    };
    recRef.current = rec;
    const data: EndData = {
      rows: standings(t),
      traits: tr.map(x => ({ id: x.id, tier: x.tier, count: x.count })),
      field: defs,
      best,
      seed: t.seed,
      difficulty: t.difficulty,
    };
    setEnd(data);
    onEnd?.(rec, data);
  }, [t, me, settings.arena, onEnd, setPhase, setEnd, endSent, acc, recRef, m.short]);
  // a tournament continued after its last fight goes straight to the final result
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the match this screen opened with
  useEffect(() => {
    if (!on && t && m.phase === 'over') finishMatch();
  }, []);
  const record = (res: BattleResult | null) => {
    const L = m.last;
    if (!L || !res) return;
    const foe = L.kind === 'neutral' ? (neutralAt(m, L.round)?.name ?? 'Neutral') : nameOf(L.foe ?? -1);
    const won = L.winner === 0;
    acc.current.hist.push({
      round: L.round,
      kind: L.kind,
      foe,
      res: L.winner === null ? 'draw' : won ? 'win' : 'loss',
      lost: L.damage[0],
      secs: Math.round(res.ticks / 20),
    });
  };
  const next = () => {
    if (phase !== 'result') return;
    record(result);
    p.onLessonRound?.(m.last?.winner === 0);
    const r = resolve(m);
    if (!r.ok) return;
    scene?.clearUnits();
    setResult(null);
    mark('round');
    if (m.phase === 'over') {
      if (t) finishMatch();
      else setPhase('over');
    } else if (me.eliminated && t) {
      setPhase('out');
    } else {
      setPhase('prep');
      setTime(prepSeconds(settings, m.short));
      const n = neutralAt(m),
        pr = pairingsFor(m).find(x => x.a === 0 || x.b === 0),
        foeId = pr ? (pr.a === 0 ? pr.b : pr.a) : null;
      setBanner(
        n
          ? `ROUND ${m.round} · ${n.name.toUpperCase()}`
          : t && foeId !== null
            ? `ROUND ${m.round} · VS ${nameOf(foeId).toUpperCase()}`
            : `ROUND ${m.round}`,
      );
    }
    keep?.(acc.current);
    bump();
  };
  /* eliminated: watch the rest or finish at once; every step is one real round of the bots */
  const stepWatch = () => {
    if (!t || phase !== 'watch') return;
    if (m.phase === 'prep') {
      playRound(t, null);
      setWatchBoard(true);
      setMenu('board');
      bump();
    }
  };
  const continueWatch = () => {
    if (!t) return;
    setMenu(null);
    setWatchBoard(false);
    finishRound(t);
    bump();
    if (isOver(t)) finishMatch();
  };
  const skipToEnd = () => {
    if (!t) return;
    if (m.phase === 'combat') finishRound(t);
    spectateToEnd(t);
    setMenu(null);
    bump();
    finishMatch();
  };
  const playPair = (f: FightLog, label: string) => {
    if (!scene) return;
    const r = replayFight(f),
      units: ViewUnit[] = f.specs.map(s => ({ uid: s.uid, def: s.def, rank: s.rank, side: s.side, cell: s.cell })),
      back = phase;
    setMenu(null);
    setTape({ key: Date.now(), r, seats: units, names: label.toUpperCase().split(' VS ') as [string, string] });
    setReplay({ label, done: false, back });
    setPhase('replay');
    setBanner(null);
    scene.setUnits([], {});
    scene.play(r, units, () => setReplay(x => (x ? { ...x, done: true } : x)));
    scene.setSpeed(speed);
    setPaused(false);
  };
  const closeReplay = () => {
    scene?.clearUnits();
    const back = replay?.back ?? 'result';
    setReplay(null);
    setPhase(back);
    if (back === 'watch' || back === 'result') setMenu('board');
  };
  return { ready, stepWatch, skipToEnd, closeReplay, next, playPair, continueWatch };
}
export type Fight = ReturnType<typeof useFight>;
