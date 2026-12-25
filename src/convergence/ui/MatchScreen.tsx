/** The match screen for the eight-seat Tournament and for Academy lessons. Everything that decides anything lives in the pure core (match.ts, tournament.ts, ai.ts); this file draws it, routes input (pointer, drag, keyboard), and keeps the clock honest: planning pauses while the tab is hidden or a menu is open, and one Ready or one Next advances exactly one round. */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import {
  battleSpecs,
  buy,
  buyXp,
  canPlace,
  cap,
  choose,
  costOf,
  equip,
  fielded,
  fight,
  incomeBreakdown,
  isNeutralRound,
  neutralSpecs,
  place,
  reroll,
  rerollCost,
  resolve,
  sell,
  sellValueFor,
  setLock,
  traitStates,
  unequip,
  xpCostOf,
  xpToNext,
  RULES,
  type FightLog,
  type Loc,
  type Match,
  type Done,
} from '../core/match';
import { prepareBot } from '../core/bot';
import { finishRound, isOver, playRound, replayFight, spectateToEnd, standings, type Tournament } from '../core/tournament';
import { pairingsFor } from '../core/match';
import { mirror } from '../core/hex';
import { UNIT, defOf } from '../content/units';
import { neutralFor } from '../content/neutrals';
import { RELIC } from '../content/relics';
import { DOCTRINE } from '../content/doctrines';
import { NEAR_CELLS, centre, colOf, neighbors, rowOf } from '../core/hex';
import type { BattleResult } from '../core/battle';
import type { MatchRecord } from '../core/progress';
import type { ViewUnit } from '../presentation/Actor';
import type { ArtTables } from '../presentation/art';
import { cvMusic, cvSfx, cvVolume } from '../presentation/audio';
import type { Settings } from '../save/save';
import { Stage, type StageApi } from './Stage';
import { Btn, Ico, Portrait, Stars, Stat, Tip, unitPainting } from './kit';
import { ShopGallery } from './Shop';
import { Meter } from './Meter';
import { Ascend } from './Ascend';
import { TraitPanel } from './Traits';
import { ItemsPanel, RelicIcon } from './Items';
import { ChoiceOverlay } from './Choice';
import { Inspector } from './Inspector';
import { TIER, doctrineIcon, neutralIcon } from './data';
import { useEased } from './hooks';
import { OptionsPanel } from './Options';
import { ReportButton } from './Report';
import { Modal, prepSeconds } from './Trial';
import { Ask, PauseMenu } from '../../ui/Frame';
import { Face, ScoutCard, Standings, ordinal } from './Standings';
import type { Snap, UiPhase } from '../core/lessons';
import { EndScreen, type After, type EndData } from './EndScreen';
import { simulate } from '../core/battle';
import { canBuy, canChoose, canEquip, canSell } from '../core/match';
import { buildReplica, applyOver, applyResult, type Replica } from '../net/replica';
import { Countdown } from '../net/clock';
import type { ConvergenceNet } from '../net/client';
import type { FightMsg, IntentBody } from '../net/protocol';
import type { OnlineNote } from '../save/save';
import type { Presence } from './Standings';

export type { UiPhase };
export type Session = { kind: 'tournament'; t: Tournament } | { kind: 'lesson'; m: Match; title: string; foe: string };
export type OnlineSession = { kind: 'online'; net: ConvergenceNet };
/** what the match screen needs to run an online table: the live link, a read-only copy of the last server frame, and the hooks back to the lobby */
export interface OnlineCtl {
  net: ConvergenceNet;
  rep: Replica;
  setFlip: (f: boolean) => void;
  onNote?: (n: OnlineNote) => boolean;
}
const ALL_DEFS = Object.keys(UNIT);
const RELIC_NAME = (m: Match, inst: number) => RELIC[m.relics[inst]].name;
export interface Acc {
  damage: number;
  byDef: Record<string, number>;
  forms: number;
  fusions: number;
  rank3: number;
  hist: { round: number; kind: 'neutral' | 'pvp'; foe: string; res: 'win' | 'loss' | 'draw'; lost: number; secs: number }[];
}

type Props = {
  art: ArtTables;
  settings: Settings;
  onSettings: (s: Settings) => void;
  session: Session;
  onExit: () => void;
  onEnd?: (rec: MatchRecord, data: EndData) => void;
  onAgain?: () => void;
  onLessonRound?: (won: boolean) => void;
  coach?: (s: Snap) => ReactNode;
  onSnap?: (s: Snap) => void;
  banner?: string;
  after?: After | null;
  onSetup?: () => void;
  focus?: (s: Snap) => string;
};
export function MatchScreen(
  p: Omit<Props, 'session'> & { session: Session | OnlineSession; onNote?: (n: OnlineNote) => boolean; onLobby?: () => void },
) {
  if (p.session.kind === 'online') return <OnlineGate {...(p as Omit<Props, 'session'>)} net={p.session.net} onNote={p.onNote} />;
  const q = p as Props;
  return (
    <Stage art={q.art} defs={ALL_DEFS} settings={q.settings} className="trial tourney">
      {api => <MatchBody api={api} {...q} />}
    </Stage>
  );
}
/** the online table: a read-only picture of the last server frame (my seat first), re-drawn on every message, with my own pending placements laid over it until the server answers */
function OnlineGate(p: Omit<Props, 'session'> & { net: ConvergenceNet; onNote?: (n: OnlineNote) => boolean }) {
  const { net } = p,
    [, bump] = useReducer((n: number) => n + 1, 0),
    [flip, setFlip] = useState(false),
    repRef = useRef<Replica | null>(null);
  useEffect(() => net.on(bump), [net]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rep = useMemo(() => {
    if (!net.view) return null;
    const r = buildReplica(net.view, repRef.current);
    if (net.result) applyResult(r, net.result);
    if (net.over) applyOver(r, net.over);
    for (const b of net.pending.values())
      if (b.type === 'place') place(r.m, 0, b.uid, b.bench !== undefined ? { bench: b.bench } : { cell: b.cell! });
    repRef.current = r;
    return r;
  }, [net, net.seq]);
  if (!rep)
    return (
      <main className="cv-online cv-ol-joining" role="status" data-testid="cv-ol-joining">
        <p>Joining the table…</p>
      </main>
    );
  return (
    <Stage art={p.art} defs={ALL_DEFS} settings={p.settings} flip={flip} online className="trial tourney">
      {api => <MatchBody api={api} {...p} session={{ kind: 'tournament', t: rep.t }} online={{ net, rep, setFlip, onNote: p.onNote }} />}
    </Stage>
  );
}

function MatchBody({ api, ...p }: { api: StageApi } & Props & { online?: OnlineCtl }) {
  const { settings, onSettings, session, onExit, onEnd, onAgain } = p,
    { scene, proj, layout } = api,
    [, bump] = useReducer((n: number) => n + 1, 0);
  const t = session.kind === 'tournament' ? session.t : null,
    m = session.kind === 'tournament' ? session.t.match : session.m,
    me = m.seats[0],
    ids = t?.ids,
    on = p.online,
    net = on?.net,
    view = net?.view ?? null;
  const nameOf = useCallback(
    (seat: number) => (seat === 0 ? 'You' : ids ? ids[seat].name : session.kind === 'lesson' ? session.foe : `Seat ${seat}`),
    [ids, session],
  );
  const [phase, setPhase] = useState<UiPhase>('prep'),
    [sel, setSel] = useState<number | null>(null),
    [toast, setToast] = useState<{ text: string; bad: boolean; n: number } | null>(null),
    [menu, setMenu] = useState<null | 'pause' | 'options' | 'leave' | 'panels' | 'board'>(null),
    [relicSel, setRelicSel] = useState<number | null>(null),
    [rdrag, setRdrag] = useState<null | { inst: number; x: number; y: number }>(null);
  const [time, setTime] = useState(prepSeconds(settings)),
    [hover, setHover] = useState<number>(-1),
    [cursor, setCursor] = useState<number>(NEAR_CELLS[17]),
    [drag, setDrag] = useState<null | { uid: number; x: number; y: number; hud: boolean }>(null);
  const [banner, setBanner] = useState<string | null>(p.banner ?? `ROUND 1 · ${neutralFor(1)?.name.toUpperCase() ?? ''}`),
    [result, setResult] = useState<BattleResult | null>(null),
    [confirmSell, setConfirmSell] = useState(false),
    [paused, setPaused] = useState(false),
    [speed, setSpeed] = useState<1 | 1.5 | 2>(settings.speed),
    [hidden, setHidden] = useState(typeof document !== 'undefined' && document.visibilityState === 'hidden');
  const [scouting, setScouting] = useState<number | null>(null),
    [flyers, setFlyers] = useState<{ id: number; from: DOMRect; to: DOMRect; def: string }[]>([]),
    [replay, setReplay] = useState<null | { label: string; done: boolean; back: UiPhase }>(null);
  const did = useRef(new Set<string>()),
    flyId = useRef(0),
    suppress = useRef(false),
    shopRefs = useRef<(HTMLButtonElement | null)[]>([]),
    benchRefs = useRef<(HTMLElement | null)[]>([]),
    stageEl = api.host,
    endSent = useRef(false);
  const recRef = useRef<MatchRecord | null>(null),
    acc = useRef<Acc>({ damage: 0, byDef: {}, forms: 0, fusions: 0, rank3: 0, hist: [] });
  const [end, setEnd] = useState<EndData | null>(null),
    [fightLog, setFightLog] = useState<{ round: number; seats: ViewUnit[] }>({ round: 0, seats: [] }),
    [watchBoard, setWatchBoard] = useState(false),
    [tape, setTape] = useState<{ key: number; r: BattleResult; seats: ViewUnit[]; names?: [string, string] } | null>(null),
    [peek, setPeek] = useState<number | null>(null);
  const [versus, setVersus] = useState<{ seat: number | null; name: string; neutral?: string } | null>(null);
  const clock = useCallback(() => scene?.stats().t ?? 0, [scene]);
  const reduced = settings.reducedMotion,
    aether = useEased(me.aether, reduced),
    mark = useCallback((k: string) => {
      did.current.add(k);
    }, []);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __CV_MATCH__?: unknown };
    w.__CV_MATCH__ = { match: m, tournament: t, refresh: bump, acc };
    return () => {
      delete w.__CV_MATCH__;
    };
  }, [m, t]);
  const say = useCallback((text: string, bad = false) => {
    setToast({ text, bad, n: Date.now() });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const x = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(x);
  }, [toast]);
  useEffect(() => {
    cvVolume(settings);
  }, [settings]);
  useEffect(() => {
    cvMusic(!settings.mute && settings.music > 0);
    return () => cvMusic(false);
  }, [settings.mute, settings.music]);
  useEffect(() => {
    if (!banner) return;
    const x = setTimeout(() => setBanner(null), reduced ? 900 : 1500);
    return () => clearTimeout(x);
  }, [banner, reduced]);
  useEffect(() => {
    const v = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, []);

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
    return o; // eslint-disable-next-line react-hooks/exhaustive-deps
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
  }, [on, net]);
  useEffect(() => {
    const r = net?.reject;
    if (!r) return;
    say(r.msg, true);
    cvSfx('deny'); /* eslint-disable-next-line react-hooks/exhaustive-deps */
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
  useEffect(() => {
    if (
      on &&
      net?.result &&
      played === net.result.round &&
      H.current.fightRound === net.result.round &&
      (phase === 'combat' || phase === 'locked')
    )
      setPhase('result');
  }, [on, net?.seq, played, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      if (fightTimer.current) clearTimeout(fightTimer.current);
    },
    [],
  );

  /* ------------------------------------------------------------------ the board mirrors the match */
  const { setFight } = api;
  useEffect(() => {
    setFight(phase !== 'prep');
  }, [setFight, phase]);
  const gearOf = useCallback(
    (uid: number) => {
      for (const s of m.seats) {
        const pc = s.pieces[uid];
        if (pc) return pc.gear.map(i => m.relics[i]).filter(Boolean);
      }
      return [];
    },
    [m],
  );
  const pieceView = useCallback(
    (uid: number): ViewUnit => {
      const pc = me.pieces[uid];
      const cell = Number(Object.keys(me.board).find(c => me.board[Number(c)] === uid));
      return { uid, def: pc.def, rank: pc.rank, side: 0, cell, gear: pc.gear.map(i => m.relics[i]) };
    },
    [me, m],
  );
  const onBoard = Object.values(me.board).map(pieceView),
    boardKey = onBoard.map(u => `${u.uid}:${u.cell}:${u.rank}:${u.gear}`).join('|');
  const lead = [...onBoard, ...me.bench.filter(b => b !== null).map(pieceView)].sort(
    (a, b) => b.rank * 10 + defOf(b.def).tier - a.rank * 10 - defOf(a.def).tier,
  )[0];
  const encounter = phase === 'prep' && isNeutralRound(m.round) ? neutralFor(m.round) : null;
  const scoutSeat = scouting !== null && phase === 'prep' ? m.seats[scouting] : null;
  const foeView: ViewUnit[] = scoutSeat
    ? Object.entries(scoutSeat.board).map(([c, u]) => ({
        uid: 100000 + u,
        def: scoutSeat.pieces[u].def,
        rank: scoutSeat.pieces[u].rank,
        side: 1 as const,
        cell: mirror(Number(c)),
        gear: gearOf(u),
      }))
    : encounter
      ? neutralSpecs(encounter).map(x => ({ uid: x.uid, def: x.def, rank: x.rank, side: 1 as const, cell: x.cell }))
      : [];
  const foeKey = foeView.map(u => `${u.uid}:${u.cell}:${u.rank}`).join('|');
  useEffect(() => {
    if (scene && phase === 'prep')
      scene.setUnits([...onBoard, ...foeView], {
        selected: scoutSeat ? null : sel,
      }); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [scene, boardKey, sel, phase, foeKey]);
  const benchKey = me.bench.join();
  /* eslint-disable react-hooks/exhaustive-deps */
  const live = phase === 'prep' && !scoutSeat;
  const legal = useMemo(
    () => (sel !== null && live ? NEAR_CELLS.filter(c => canPlace(m, 0, sel, { cell: c }).ok && me.board[c] !== sel) : []),
    [sel, live, boardKey, me.level, benchKey],
  );
  const illegal = useMemo(
    () =>
      sel !== null && live
        ? NEAR_CELLS.filter(
            c =>
              me.board[c] !== sel &&
              !canPlace(m, 0, sel, { cell: c }).ok &&
              (c === hover || (c === cursor && document.activeElement?.matches('.cv-cellbtn:focus-visible'))),
          )
        : [],
    [sel, live, hover, cursor, boardKey, me.level],
  );
  /* eslint-enable react-hooks/exhaustive-deps */
  const selCell = sel !== null ? Number(Object.keys(me.board).find(c => me.board[Number(c)] === sel) ?? -1) : -1;
  const reachCell = sel !== null && live ? (drag && legal.includes(hover) ? hover : selCell) : -1,
    reach = reachCell >= 0 && sel !== null && me.pieces[sel] ? { cell: reachCell, r: defOf(me.pieces[sel].def).range } : null;
  useEffect(() => {
    scene?.setMarks({
      selected: selCell,
      legal,
      illegal,
      hover: live ? hover : -1,
      cursor: live && document.activeElement?.matches('.cv-cellbtn:focus-visible') ? cursor : -1,
      range: reach,
    });
  }, [scene, selCell, legal, illegal, hover, cursor, live, reach?.cell, reach?.r]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------------------------------------------ actions */
  const act = useCallback(
    (r: Done, ok: string | null, sfx: Parameters<typeof cvSfx>[0] = 'place', tag = '') => {
      if (r.ok) {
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
    [say, mark],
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
    const v = sellValueFor(me, pc);
    if (act(sell(m, 0, uid), `Sold ${defOf(pc.def).name} for ${v} Aether.`, 'sell', 'sell')) {
      setSel(null);
      setConfirmSell(false);
    }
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
  const startFight = useCallback(() => {
    if (phase !== 'prep' || !scene) return;
    setPhase('locked');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, scene, m, t, speed, reduced]);
  const ready = on ? onlineReady : startFight;
  const pausedClock = !!menu || hidden;
  useEffect(() => {
    if (on || phase !== 'prep' || !prepSeconds(settings) || pausedClock) return;
    const id = setInterval(() => setTime(x => x - 1), 1000);
    return () => clearInterval(id);
  }, [phase, settings, pausedClock]);
  useEffect(() => {
    if (!on && phase === 'prep' && prepSeconds(settings) && time <= 0 && !pausedClock) ready();
  }, [time, phase, settings, pausedClock, ready]); // eslint-disable-line react-hooks/exhaustive-deps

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, me, settings.arena, onEnd]);
  const record = (res: BattleResult | null) => {
    const L = m.last;
    if (!L || !res) return;
    const foe = L.kind === 'neutral' ? (neutralFor(L.round)?.name ?? 'Neutral') : nameOf(L.foe ?? -1);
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
      setTime(prepSeconds(settings));
      const n = isNeutralRound(m.round) ? neutralFor(m.round) : null,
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
  const startRelicDrag = (e: React.PointerEvent, inst: number) => {
    if (!live || e.button > 0) return;
    const x0 = e.clientX,
      y0 = e.clientY;
    let started = false;
    const move = (ev: PointerEvent) => {
      if (!started && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
      started = true;
      setRelicSel(inst);
      setRdrag({ inst, x: ev.clientX, y: ev.clientY });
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
      setRdrag(null);
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null,
        bench = el?.closest<HTMLElement>('[data-bench]'),
        r = stageEl?.getBoundingClientRect();
      let target: number | null = null;
      if (bench) target = me.bench[Number(bench.dataset.bench)] ?? null;
      else if (r && !el?.closest('.cv-dock, .cv-top, .cv-side, .cv-rail')) {
        const c = proj.cellAt(ev.clientX - r.left, ev.clientY - r.top);
        if (c >= 0 && me.board[c] !== undefined) target = me.board[c];
      }
      if (target !== null) doEquip(inst, target);
      else {
        say('Drop a relic on one of your units.');
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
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
      else if (e.key === 'g' || e.key === 'G') ready();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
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

  /* ------------------------------------------------------------------ derived view */
  const hoverUid = hover >= 0 && me.board[hover] !== undefined ? me.board[hover] : null,
    inspUid = sel !== null ? sel : phase === 'prep' ? peek : null;
  // a hovered unit opens its sheet after a short rest, so that crossing the board does not flicker the column
  useEffect(() => {
    const x = setTimeout(() => setPeek(hoverUid), hoverUid === null ? 120 : 380);
    return () => clearTimeout(x);
  }, [hoverUid]);
  const spotOf = (uid: number) => {
    const l = locOfPiece(uid);
    if (!l) return null;
    if ('bench' in l) {
      const b = benchRefs.current[l.bench]?.getBoundingClientRect();
      return b ? { x: b.left + b.width / 2, y: b.top } : null;
    }
    const q = proj.cell(l.cell),
      h = stageEl?.getBoundingClientRect();
    return h ? { x: h.left + q.x, y: h.top + q.y - q.s * 0.9 } : null;
  };
  useEffect(() => {
    scene?.setHover(hoverUid);
  }, [scene, hoverUid]);
  const snap: Snap = { m, phase, sel, did: did.current, scouting, won: m.last ? m.last.winner === 0 : null, round: m.round };
  useEffect(() => {
    p.onSnap?.(snap); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  });
  const phaseLabel =
    phase === 'prep'
      ? encounter
        ? 'ENCOUNTER'
        : 'PLANNING'
      : phase === 'locked'
        ? 'LOCKED'
        : phase === 'combat'
          ? 'COMBAT'
          : phase === 'result'
            ? 'RESULT'
            : phase === 'out'
              ? 'ELIMINATED'
              : phase === 'watch'
                ? 'WATCHING'
                : phase === 'replay'
                  ? 'REPLAY'
                  : 'FINISHED';
  const clockOn = on ? true : !!prepSeconds(settings),
    fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
  const timeText = on
    ? phase === 'prep'
      ? fmt(time)
      : phase === 'result'
        ? `NEXT ${time}s`
        : phase === 'combat' || phase === 'locked'
          ? 'LIVE'
          : ''
    : phase === 'prep' && prepSeconds(settings)
      ? `${Math.floor(Math.max(0, time) / 60)}:${String(Math.max(0, time) % 60).padStart(2, '0')}`
      : phase === 'prep'
        ? 'NO LIMIT'
        : phase === 'combat' || phase === 'replay'
          ? paused
            ? 'PAUSED'
            : `${speed}×`
          : '';
  const costFail = (def: string | null) => (def && me.aether < costOf(def) ? `Need ${costOf(def) - me.aether} more Aether` : null);
  const inc = incomeBreakdown(me),
    pend = phase === 'prep' && !scoutSeat ? me.pending[0] : undefined,
    rc = rerollCost(me),
    xc = xpCostOf(me),
    blocked = phase !== 'prep' || !!pend || !!scoutSeat;
  const why = (x?: string) =>
    blocked ? (scoutSeat ? 'Return to your board first.' : pend ? 'Make your choice first.' : 'Combat has started.') : x;
  const pr = !on && t && phase === 'prep' && !isNeutralRound(m.round) ? pairingsFor(m).find(x => x.a === 0 || x.b === 0) : null,
    nextSeat = on
      ? phase === 'prep' && view && view.foe !== null && !view.neutral
        ? loc(view.foe)
        : null
      : pr
        ? pr.a === 0
          ? pr.b
          : pr.a
        : null;
  const rows = t ? standings(t) : [];
  const incomeTip = (
    <ul className="cv-income tip">
      <li>
        <span>Base</span>
        <b>+{inc.base}</b>
      </li>
      <li>
        <span>Interest ({me.aether} Aether)</span>
        <b>+{inc.interest}</b>
      </li>
      {inc.doctrine > 0 && (
        <li>
          <span>Doctrines</span>
          <b>+{inc.doctrine}</b>
        </li>
      )}
      <li>
        <span>Win bonus</span>
        <b>+{inc.winBonus} if you win</b>
      </li>
      <li>
        <span>{inc.streakKind ? `${inc.streakLen} ${inc.streakKind} streak` : 'Streak'}</span>
        <b>{inc.streakIfContinued ? `+${inc.streakIfContinued} if it continues` : 'none yet'}</b>
      </li>
      <li className="sum">
        <span>Guaranteed</span>
        <b>+{inc.sure}</b>
      </li>
    </ul>
  );
  const foeSeat = session.kind === 'lesson' ? m.seats[1] : null;
  useEffect(() => {
    if (phase === 'prep')
      setVersus(
        encounter
          ? { seat: null, name: encounter.name, neutral: encounter.id }
          : nextSeat !== null && t
            ? { seat: nextSeat, name: t.ids[nextSeat].name }
            : null,
      );
  }, [phase, encounter, nextSeat, t]);
  const sheet =
    inspUid !== null && !scoutSeat ? (
      <Inspector
        m={m}
        s={me}
        uid={inspUid}
        canAct={live && sel !== null}
        confirm={confirmSell}
        onSell={() => (confirmSell ? doSell(sel!) : setConfirmSell(true))}
        onCancel={() => setConfirmSell(false)}
        onUnequip={doUnequip}
      />
    ) : null;
  const meter =
    tape && (phase === 'combat' || phase === 'replay') ? (
      <Meter
        key={tape.key}
        r={tape.r}
        units={tape.seats}
        clock={clock}
        names={tape.names ?? ['YOU', versus ? versus.name.split(' ')[0].toUpperCase() : 'RIVAL']}
      />
    ) : null;
  const scoutInfo =
    scoutSeat && t ? (
      <ScoutCard
        id={t.ids[scoutSeat.id]}
        level={scoutSeat.level}
        units={Object.keys(scoutSeat.board).length}
        doctrines={scoutSeat.doctrines}
      />
    ) : null;
  const table = (rail: boolean) =>
    t && (
      <Standings
        rows={rows}
        scouting={scouting}
        onScout={scout}
        next={nextSeat}
        canScout={phase === 'prep'}
        compact={layout.tiny || api.size.h < 800}
        rail={rail}
        marks={marks}
      />
    );
  const holdings = (
    <>
      {me.doctrines.length > 0 && (
        <section className="cv-docs" data-testid="cv-doctrines">
          <ul>
            {me.doctrines.map(id => (
              <li key={id}>
                <Tip
                  text={
                    <div className="cv-brief">
                      <strong>{DOCTRINE[id].name}</strong>
                      <p className="cv-note">{DOCTRINE[id].text}</p>
                    </div>
                  }
                >
                  <button type="button" className="cv-doc" aria-label={`${DOCTRINE[id].name}: ${DOCTRINE[id].text}`}>
                    <img src={doctrineIcon(id)} alt="" />
                  </button>
                </Tip>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ItemsPanel m={m} s={me} sel={relicSel} unit={sel ?? hoverUid} onSel={setRelicSel} onEquip={doEquip} drag={startRelicDrag} />
    </>
  );
  const traits = <TraitPanel states={traitStates(scoutSeat ?? me)} />;
  const rival = (
    <>
      {t
        ? table(false)
        : encounter || (phase !== 'prep' && m.last?.kind === 'neutral' && phase !== 'locked')
          ? (() => {
              const n = encounter ?? neutralFor(m.last!.round)!;
              return (
                <section className="cv-card rival neutral" data-testid="cv-neutral">
                  <h3>NEUTRAL ENCOUNTER</h3>
                  <div className="cv-nrow">
                    <img src={neutralIcon(n.id)} alt="" />
                    <div>
                      <strong>{n.name}</strong>
                      <p className="cv-sub">{n.lesson}</p>
                    </div>
                  </div>
                  <p className="cv-sub">Win for a reward. Lose and you pay {RULES.neutralFail} Integrity.</p>
                </section>
              );
            })()
          : foeSeat && (
              <section className="cv-card rival">
                <h3>{session.kind === 'lesson' ? session.foe.toUpperCase() : 'RIVAL'}</h3>
                <div className="cv-strip">
                  <Stat k="LEVEL" v={foeSeat.level} />
                  <Stat k="WINS" v={foeSeat.wins} />
                </div>
                <p className="cv-sub" data-testid="cv-rival-state">
                  {phase === 'prep'
                    ? 'Preparing a formation…'
                    : `Formation locked · ${Object.keys(foeSeat.board).length}/${foeSeat.level} fielded`}
                </p>
              </section>
            )}
    </>
  );
  const readyN = t ? t.match.seats.filter(s => !s.eliminated && s.id !== 0).length : 0;
  const humansLive = marks ? Object.entries(marks).filter(([i, x]) => x.human && !x.away && !x.off && !m.seats[Number(i)].eliminated) : [],
    humanCount = humansLive.length,
    readyCount = humansLive.filter(([, x]) => x.ready).length;
  const nextName = nextSeat !== null && t ? t.ids[nextSeat].name : null,
    foeSeatNo = versus?.seat ?? null;

  return (
    <main
      className="cv-play"
      data-testid="cv-trial"
      data-mode={session.kind}
      data-coach={p.focus?.(snap) ?? ''}
      data-result={phase === 'result' || phase === 'over' ? '1' : '0'}
      style={{ ['--top' as string]: `${layout.insets.top}px`, ['--bottom' as string]: `${layout.insets.bottom}px` }}
      aria-label={session.kind === 'tournament' ? 'Fracture Convergence tournament' : `Academy lesson: ${session.title}`}
    >
      <div className="cv-sr" role="status" aria-live="polite" data-testid="cv-live">
        {toast?.text ?? ''}
      </div>
      <header className="cv-top" style={{ height: layout.insets.top }}>
        <Btn
          v="quiet"
          className="cv-back"
          onClick={() => setMenu('leave')}
          data-pad-cancel
          data-testid="cv-leave"
          aria-label="Leave to the Convergence menu"
        >
          ‹<span className="wd"> MENU</span>
        </Btn>
        <div className="cv-seat you">
          <Ico n="integrity" />
          <span className="who">YOU</span>
          <i className="cv-bar">
            <u style={{ width: `${(me.integrity / RULES.integrity) * 100}%` }} />
          </i>
          <b data-testid="cv-integrity">{me.integrity}</b>
        </div>
        <div className={`cv-phase p-${phase}`} data-testid="cv-phase" data-phase={phase}>
          <small>
            ROUND <b data-testid="cv-round">{Math.min(m.round, m.roundCap)}</b> / {m.roundCap}
          </small>
          <strong>{phaseLabel}</strong>
          <span className="cv-clock" data-testid="cv-clock" data-low={phase === 'prep' && clockOn && time <= 10 ? '1' : '0'}>
            {timeText}
          </span>
        </div>
        {t ? (
          <div
            className="cv-next"
            data-testid="cv-next-opp"
            aria-label={nextName ? `Next opponent: ${nextName}` : encounter ? `Neutral encounter: ${encounter.name}` : 'Round status'}
          >
            {versus && ['prep', 'locked', 'combat', 'result'].includes(phase) ? (
              <>
                {foeSeatNo !== null ? (
                  <Face id={t.ids[foeSeatNo]} size={28} />
                ) : (
                  <img src={neutralIcon(versus.neutral!)} alt="" width={28} height={28} />
                )}
                <span>
                  <small>{versus.neutral ? 'ENCOUNTER' : phase === 'prep' ? 'NEXT OPPONENT' : 'OPPONENT'}</small>
                  <b>{versus.name}</b>
                </span>
              </>
            ) : (
              <span>
                <small>RIVALS</small>
                <b>{readyN} alive</b>
              </span>
            )}
          </div>
        ) : (
          foeSeat && (
            <div className="cv-seat foe">
              <b data-testid="cv-foe-integrity">{foeSeat.integrity}</b>
              <i className="cv-bar">
                <u style={{ width: `${(foeSeat.integrity / RULES.integrity) * 100}%` }} />
              </i>
              <span className="who">RIVAL</span>
              <Ico n="integrity" />
            </div>
          )
        )}
        {layout.compact && (
          <Btn
            v="quiet"
            onClick={() => setMenu('panels')}
            data-testid="cv-panels-btn"
            aria-label="Traits, standings, relics and unit details"
          >
            <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
              <path d="M2 2h6v6H2zM10 2h6v6h-6zM2 10h6v6H2zM10 10h6v6h-6z" fill="currentColor" />
            </svg>
            <span className="wd">PANELS ▾</span>
          </Btn>
        )}
        <Btn
          v="quiet"
          className="cv-pause"
          onClick={() => setMenu('pause')}
          data-testid="cv-pause"
          aria-label={on ? 'Menu (the clock keeps running)' : 'Pause menu'}
        >
          {on ? '☰' : '❚❚'}
        </Btn>
      </header>
      {on && net && phase !== 'over' && (net.link !== 'open' || away || desync) && (
        <div
          className={`cv-ol-banner ${net.link !== 'open' ? 'warn' : ''}`}
          role="status"
          data-testid="cv-ol-banner"
          style={{ top: layout.insets.top + 6 }}
        >
          {net.link !== 'open' ? (
            <>
              <i className="cv-spin" aria-hidden="true" />
              <span>
                <b>Connection lost.</b> Reconnecting. Your seat is held for about 90 seconds; a bot plays it if you are away longer.
              </span>
            </>
          ) : desync ? (
            <span>
              <b>This build and the server disagree about this fight.</b> Update the game so every player sees the same battle. The result
              shown is still the server's.
            </span>
          ) : (
            <span>
              <b>A bot is playing your seat.</b> You resume at the start of the next round.
            </span>
          )}
        </div>
      )}

      {!layout.compact && (
        <aside
          className="cv-side left"
          style={{ top: layout.insets.top + 8, width: layout.sideW, bottom: layout.insets.bottom + 8 }}
          aria-label="Traits, doctrines and relics"
        >
          {scoutInfo}
          {traits}
          {!scoutSeat && holdings}
        </aside>
      )}
      {!layout.compact && (
        <aside
          className="cv-side right"
          style={{ top: layout.insets.top + 8, width: layout.sideW, bottom: layout.insets.bottom + 8 }}
          aria-label={meter ? 'Damage meter' : sheet ? 'Unit details' : 'Standings'}
        >
          {meter ?? sheet ?? rival}
        </aside>
      )}

      {layout.compact && phase === 'prep' && (
        <>
          <aside className="cv-rail left" style={{ top: layout.insets.top + 6, bottom: layout.insets.bottom + 4 }} aria-label="Traits">
            <TraitPanel states={traitStates(scoutSeat ?? me)} rail />
          </aside>
          <aside className="cv-rail right" style={{ top: layout.insets.top + 6, bottom: layout.insets.bottom + 4 }} aria-label="Standings">
            {table(true)}
          </aside>
        </>
      )}

      {scoutSeat && t && (
        <div className="cv-scoutbanner" role="status" data-testid="cv-scout-banner">
          <Face id={t.ids[scoutSeat.id]} size={30} />
          <span>
            VIEWING <b>{t.ids[scoutSeat.id].name.toUpperCase()}</b>
            <small>Public board · you cannot act on it</small>
          </span>
          <Btn v="primary" onClick={() => setScouting(null)} data-testid="cv-scout-return">
            BACK TO MY BOARD
          </Btn>
        </div>
      )}

      <div className="cv-cells" role="group" aria-label="Your half of the board" data-testid="cv-cells">
        {live &&
          NEAR_CELLS.map(id => {
            const rc2 = proj.rect(id),
              uid = me.board[id],
              pc = uid !== undefined ? me.pieces[uid] : null,
              isSel = uid !== undefined && uid === sel;
            return (
              <button
                key={id}
                type="button"
                data-cell={id}
                data-testid={`cv-cell-${id}`}
                className={`cv-cellbtn ${isSel ? 'sel' : ''} ${pc ? 'has' : ''}`}
                style={{ left: rc2.left, top: rc2.top, width: rc2.width, height: rc2.height, clipPath: rc2.clip }}
                tabIndex={id === cursor ? 0 : -1}
                aria-label={`Row ${rowOf(id) - 3}, column ${colOf(id) + 1}: ${pc ? `${UNIT[pc.def].name}, rank ${pc.rank}${isSel ? ', selected' : ''}${relicSel !== null ? ', press to equip the selected relic' : ''}` : 'empty'}`}
                aria-pressed={pc ? isSel : undefined}
                onClick={() => clickCell(id)}
                onPointerEnter={() => setHover(id)}
                onPointerLeave={() => setHover(h0 => (h0 === id ? -1 : h0))}
                onFocus={() => setCursor(id)}
                onKeyDown={e => moveCursor(e, id)}
                onPointerDown={e => {
                  if (uid !== undefined) startDrag(e, uid);
                }}
              />
            );
          })}
      </div>

      {drag?.hud && me.pieces[drag.uid] && (
        <div className="cv-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <Portrait def={me.pieces[drag.uid].def} />
        </div>
      )}
      {rdrag && (
        <div className="cv-ghost relic" style={{ left: rdrag.x, top: rdrag.y }} aria-hidden="true">
          <RelicIcon id={RELIC[m.relics[rdrag.inst]].id} />
        </div>
      )}
      {flyers.map(f => (
        <div
          key={f.id}
          className="cv-fly"
          aria-hidden="true"
          style={{
            left: f.from.left,
            top: f.from.top,
            width: f.from.width,
            height: f.from.height,
            ['--dx' as string]: `${f.to.left + f.to.width / 2 - f.from.left - f.from.width / 2}px`,
            ['--dy' as string]: `${f.to.top + f.to.height / 2 - f.from.top - f.from.height / 2}px`,
          }}
        >
          <Portrait def={f.def} wide />
        </div>
      ))}

      {toast && (
        <div
          className={`cv-toast ${toast.bad ? 'bad' : ''}`}
          style={{ bottom: layout.insets.bottom + 10 }}
          data-testid="cv-toast"
          key={toast.n}
          aria-hidden="true"
        >
          {toast.text}
        </div>
      )}
      {banner && (
        <div className={`cv-banner ${reduced ? 'calm' : ''}`} data-testid="cv-banner" aria-hidden="true">
          <span>{banner}</span>
        </div>
      )}
      {pend && <ChoiceOverlay pending={pend} onPick={doPick} seconds={clockOn ? Math.max(0, time) : null} />}

      <footer className={`cv-dock ${phase !== 'prep' ? 'folded' : ''}`} style={{ height: layout.insets.bottom }}>
        <div className="cv-econ" aria-label="Economy">
          <div className="cv-aether" data-testid="cv-aether" data-value={me.aether}>
            <Ico n="aether" />
            <b>{aether}</b>
            <Tip text={incomeTip}>
              <button
                type="button"
                className="cv-incbtn"
                data-testid="cv-income-btn"
                aria-label={`Next income: ${inc.sure} guaranteed, ${inc.winBonus} more on a win.`}
              >
                +{inc.sure}
                <small>NEXT</small>
              </button>
            </Tip>
          </div>
          <div className="cv-lvl">
            <b className="lv" aria-label={`Level ${me.level}`}>
              {me.level}
            </b>
            <div className="cv-xp" aria-label={`Experience ${me.xp}`} data-testid="cv-xpbar">
              <i style={{ width: me.level >= RULES.maxLevel ? '100%' : `${(me.xp / (me.xp + xpToNext(me))) * 100}%` }} />
              <small>{me.level >= RULES.maxLevel ? 'MAX LEVEL' : `${me.xp} / ${me.xp + xpToNext(me)} XP`}</small>
            </div>
            <span className="units" data-full={fielded(me) >= cap(me) ? '1' : '0'} title="Units on the board">
              <Ico n="combat" />
              <span data-testid="cv-field">
                {fielded(me)}/{cap(me)}
              </span>
            </span>
          </div>
          <div className="cv-acts">
            <Btn
              onClick={doXp}
              why={why(me.level >= RULES.maxLevel ? 'Top level.' : me.aether < xc ? `Need ${xc - me.aether} more Aether` : undefined)}
              data-testid="cv-xp"
              title={`Buy ${RULES.xpBuy} XP for ${xc} Aether (E)`}
            >
              <kbd>E</kbd>TRAIN
              <em>
                <Ico n="aether" />
                {xc}
              </em>
            </Btn>
            <Btn
              onClick={doReroll}
              why={why(me.aether < rc ? `Need ${rc - me.aether} more Aether` : undefined)}
              data-testid="cv-reroll"
              title="Reroll the shop (R)"
            >
              <kbd>R</kbd>REROLL
              <em>
                {rc === 0 ? (
                  'FREE'
                ) : (
                  <>
                    <Ico n="aether" />
                    {rc}
                  </>
                )}
              </em>
            </Btn>
            <Btn
              className="cv-lockbtn"
              v={me.locked ? 'primary' : 'secondary'}
              onClick={doLock}
              why={why()}
              data-testid="cv-lock"
              aria-pressed={me.locked}
              title="Keep these offers next round (L)"
              aria-label={me.locked ? 'Shop locked' : 'Lock the shop'}
              icon={<Ico n="lock" />}
            />
          </div>
        </div>
        <div className="cv-mid">
          <div className="cv-bench" role="group" aria-label="Bench">
            {me.bench.map((uid, i) => {
              const pc = uid !== null ? me.pieces[uid] : null;
              return (
                <div
                  key={i}
                  ref={el => {
                    benchRefs.current[i] = el;
                  }}
                  className={`cv-slot ${pc ? 'has' : ''} ${pc && uid === sel ? 'sel' : ''} ${pc && uid === drag?.uid ? 'held' : ''} ${pc ? `tier-${UNIT[pc.def].tier}` : ''}`}
                  style={pc ? { ['--tier' as string]: TIER[UNIT[pc.def].tier].c } : undefined}
                  data-bench={i}
                  data-testid={`cv-bench-${i}`}
                >
                  <button
                    type="button"
                    aria-label={
                      pc
                        ? `Bench ${i + 1}: ${UNIT[pc.def].name}, rank ${pc.rank}${pc.gear.length ? `, ${pc.gear.length} relics` : ''}${uid === sel ? ', selected' : ''}`
                        : `Bench slot ${i + 1}, empty`
                    }
                    aria-pressed={pc ? uid === sel : undefined}
                    onClick={() => clickBench(i)}
                    onPointerDown={e => {
                      if (uid !== null) startDrag(e, uid);
                    }}
                  >
                    {pc ? (
                      <>
                        <Portrait def={pc.def} wide />
                        <Stars rank={pc.rank} />
                        {pc.gear.length > 0 && (
                          <span className="gear" aria-hidden="true">
                            {pc.gear.map(g => (
                              <RelicIcon key={g} id={RELIC[m.relics[g]].id} />
                            ))}
                          </span>
                        )}
                      </>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="cv-shopwrap" data-sell="" data-sellable={drag ? '1' : '0'}>
            {drag && me.pieces[drag.uid] && (
              <div className="cv-selldrop" data-testid="cv-selldrop">
                DROP HERE TO SELL <b>+{sellValueFor(me, me.pieces[drag.uid])}</b>
              </div>
            )}
            <ShopGallery
              s={me}
              phase={scoutSeat ? 'locked' : phase}
              pending={!!pend}
              onBuy={doBuy}
              refs={shopRefs}
              compact={layout.compact}
              afford={costFail}
            />
          </div>
        </div>
        <div className="cv-go">
          {phase === 'prep' && (
            <Btn
              v="primary"
              className="cv-ready"
              onClick={ready}
              data-testid="cv-ready"
              data-pad-default
              title="Lock your formation and fight (G)"
              why={scoutSeat ? 'Return to your board first.' : away ? 'A bot is playing your seat.' : undefined}
              aria-pressed={on ? readyOn : undefined}
            >
              {on && readyOn ? 'READY ✓' : 'READY'}
              <small>
                {on ? (
                  <>
                    <span className="fl">{readyOn ? 'TAP TO CANCEL' : `${fielded(me)}/${cap(me)} FIELDED`} · </span>
                    {readyCount}/{humanCount} READY
                  </>
                ) : Object.keys(me.board).length === 0 ? (
                  'NO UNITS FIELDED'
                ) : (
                  `${fielded(me)}/${cap(me)} FIELDED`
                )}
              </small>
            </Btn>
          )}
          {phase === 'locked' && (
            <div className="cv-wait" data-testid="cv-locked">
              FORMATIONS LOCKED
            </div>
          )}
          {on && phase === 'combat' && (
            <div className="cv-wait" data-testid="cv-live">
              {played > 0 && played === H.current.fightRound ? 'WAITING FOR THE OTHER FIGHTS' : 'LIVE · 1×'}
            </div>
          )}
          {(phase === 'replay' || (phase === 'combat' && !on)) && (
            <div className="cv-ctl">
              <Btn
                onClick={() => {
                  const pp = !paused;
                  scene?.pause(pp);
                  setPaused(pp);
                }}
                data-testid="cv-ctl-pause"
              >
                {paused ? 'RESUME' : 'PAUSE'}
              </Btn>
              <Btn
                onClick={() => {
                  const n = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
                  setSpeed(n);
                  scene?.setSpeed(n);
                  onSettings({ ...settings, speed: n });
                }}
                data-testid="cv-ctl-speed"
              >
                SPEED {speed}×
              </Btn>
              <Btn v="quiet" onClick={() => scene?.skip()} data-testid="cv-ctl-skip">
                SKIP
              </Btn>
            </div>
          )}
          {phase === 'result' && <div className="cv-wait">ROUND OVER</div>}
          {phase === 'watch' && (
            <div className="cv-ctl">
              {on ? (
                <>
                  <Btn
                    v="primary"
                    onClick={() => setMenu('board')}
                    why={m.history.length === 0 ? 'No round has finished yet.' : undefined}
                    data-testid="cv-watch-board"
                  >
                    LAST ROUND'S FIGHTS
                  </Btn>
                  <Btn v="quiet" onClick={onExit} data-testid="cv-watch-leave">
                    LEAVE TABLE
                  </Btn>
                </>
              ) : (
                <>
                  <Btn v="primary" onClick={stepWatch} data-testid="cv-watch-next">
                    PLAY NEXT ROUND
                  </Btn>
                  <Btn v="quiet" onClick={skipToEnd} data-testid="cv-watch-skip">
                    SKIP TO RESULT
                  </Btn>
                </>
              )}
            </div>
          )}
        </div>
      </footer>

      {phase === 'replay' && replay && (
        <div className="cv-replaybar" role="status" data-testid="cv-replaybar">
          <span>
            REPLAY · <b>{replay.label}</b>
          </span>
          {replay.done && (
            <Btn v="primary" onClick={closeReplay} data-testid="cv-replay-close">
              BACK TO RESULTS
            </Btn>
          )}
          {!replay.done && (
            <Btn v="quiet" onClick={closeReplay}>
              CLOSE
            </Btn>
          )}
        </div>
      )}
      {phase === 'result' && result && (
        <ResultCard
          m={m}
          r={result}
          seats={fightLog.seats}
          onNext={next}
          nameOf={nameOf}
          tournament={!!t}
          onBoard={() => {
            mark('board');
            setMenu('board');
          }}
          online={on ? { eliminated: me.eliminated, left: time, onContinue: () => setPhase('out') } : undefined}
        />
      )}
      {phase === 'out' && t && (
        <div className="cv-scrim" data-pad-root="">
          <section className="cv-modal end loss" role="dialog" aria-modal="true" aria-label="You were eliminated" data-testid="cv-out">
            <h2>ELIMINATED</h2>
            <p className="cv-lede">
              Your Integrity reached zero in round {m.history[m.history.length - 1]?.round}. You placed{' '}
              <b>{ordinal(m.seats.filter(s => !s.eliminated).length + 1)}</b> or lower.{' '}
              {on
                ? 'The other conductors keep fighting. Stay to watch the standings change round by round, or leave the table.'
                : 'Rival Conductors keep fighting; you can watch every remaining round, or go straight to the final result.'}
            </p>
            <div className="cv-modal-actions">
              <Btn
                v="primary"
                onClick={() => {
                  setPhase('watch');
                  setScouting(null);
                  setBanner('SPECTATING');
                }}
                data-testid="cv-out-watch"
                data-pad-default
              >
                WATCH THE REST
              </Btn>
              {!on && (
                <Btn onClick={skipToEnd} data-testid="cv-out-skip">
                  SEE FINAL RESULT
                </Btn>
              )}
              <Btn v="quiet" onClick={onExit} data-testid="cv-out-leave">
                LEAVE
              </Btn>
            </div>
          </section>
        </div>
      )}
      {phase === 'over' && t && end && (
        <EndScreen
          t={t}
          data={end}
          acc={acc.current}
          rec={recRef.current}
          after={p.after}
          onExit={onExit}
          onAgain={onAgain}
          onSetup={p.onSetup}
          online={
            on && onlineNote && net
              ? {
                  note: onlineNote,
                  humans: onlineNote.humans,
                  abandoned: !!net.over?.abandoned,
                  here: net.room ? 1 : 0,
                  saved: noteSaved,
                  onRematch: () => net.rematch(),
                  link: net.link,
                }
              : undefined
          }
        />
      )}
      {phase === 'over' && !t && <LessonOver m={m} onExit={onExit} />}
      {menu === 'board' && t && (
        <RoundBoard
          t={t}
          onWatch={playPair}
          onClose={() => {
            if (!on && (phase === 'watch' || watchBoard)) continueWatch();
            else setMenu(null);
          }}
          spectating={!on && (phase === 'watch' || watchBoard)}
        />
      )}
      {menu === 'panels' && (
        <Modal title="Overview" size="xl" onClose={() => setMenu(null)}>
          <div className="cv-panels">
            {sheet}
            {scoutInfo}
            {traits}
            {holdings}
            {rival}
          </div>
        </Modal>
      )}
      {menu === 'pause' && (
        <PauseMenu
          title={on ? 'Menu' : 'Paused'}
          kicker={`Round ${m.round}`}
          note={on ? 'The table plays on while this menu is open.' : 'The planning clock is stopped.'}
          onClose={() => setMenu(null)}
          entries={[
            {
              id: 'resume',
              label: 'Resume',
              hint: on ? 'Back to the table.' : 'Back to the table, exactly where it stopped.',
              testId: 'cv-resume',
              run: () => setMenu(null),
            },
            {
              id: 'options',
              label: 'Options',
              hint: 'Sound, arena, battle speed and the planning timer.',
              testId: 'cv-open-options',
              run: () => setMenu('options'),
            },
            {
              id: 'leave',
              label: t ? 'Leave tournament' : 'Leave lesson',
              hint: on ? 'A bot takes your seat.' : t ? 'The tournament ends here and is not counted.' : 'Return to the Academy.',
              tone: 'danger',
              testId: 'cv-pause-leave',
              run: () => setMenu('leave'),
            },
          ]}
          art={lead && { src: unitPainting(lead.def), className: 'cv-pause-star' }}
          side={
            <dl className="kz-facts">
              <div>
                <dt>Integrity</dt>
                <dd>{me.integrity}</dd>
              </div>
              <div>
                <dt>Level</dt>
                <dd>{me.level}</dd>
              </div>
              <div>
                <dt>Aether</dt>
                <dd>{me.aether}</dd>
              </div>
              {t && (
                <div>
                  <dt>Conductors left</dt>
                  <dd>{m.seats.filter(x => x.integrity > 0).length}</dd>
                </div>
              )}
            </dl>
          }
        />
      )}
      {menu === 'options' && (
        <OptionsPanel
          settings={settings}
          onChange={s => {
            onSettings(s);
            setSpeed(s.speed);
          }}
          onClose={() => setMenu('pause')}
          doneTestId="cv-options-back"
        />
      )}
      {menu === 'leave' && (
        <Ask
          title={t ? 'Leave the tournament?' : 'Leave this lesson?'}
          yes="Leave"
          no="Keep playing"
          yesTestId="cv-leave-yes"
          noTestId="cv-leave-no"
          onYes={onExit}
          onNo={() => setMenu(null)}
        >
          {on
            ? 'A bot plays your seat for the rest of the tournament and you cannot rejoin this table. Nothing is added to your records.'
            : t
              ? 'It cannot be resumed after you leave, and it will not be counted or rewarded. Your records stay as they are.'
              : 'Your progress in this lesson is not kept. Completed lessons stay completed.'}
        </Ask>
      )}
      {live && onBoard.length === 0 && !pend && !p.coach && (
        <p className="cv-coach" role="status">
          {me.bench.some(b => b !== null)
            ? 'Select a unit on your bench, then a cell on your half of the board.'
            : 'Buy a unit from the shop below to begin.'}
        </p>
      )}
      {p.coach && phase !== 'over' && p.coach(snap)}
      <Ascend s={me} spot={spotOf} noMotion={reduced} />
    </main>
  );
}
function RoundBoard({
  t,
  onWatch,
  onClose,
  spectating,
}: {
  t: Tournament;
  onWatch: (f: FightLog, label: string) => void;
  onClose: () => void;
  spectating: boolean;
}) {
  const m = t.match,
    out = m.outcome ?? m.last?.pairs ?? [],
    round = m.outcome ? m.round : (m.last?.round ?? m.round),
    nm = (s: number) => (s === 0 ? 'You' : t.ids[s].name);
  return (
    <Modal
      title="All fights"
      kicker={`Round ${round}`}
      onClose={onClose}
      actions={
        <button type="button" className="kz-b primary" onClick={onClose} data-pad-default data-testid="cv-board-close">
          {spectating ? 'Continue' : 'Done'}
        </button>
      }
    >
      <ul className="cv-fights" data-testid="cv-fights">
        {out.map((o, i) => {
          const f = m.fights.find(x => x.a === o.a && x.b === o.b && x.neutral === o.neutral),
            label = o.neutral
              ? `${nm(o.a)} vs ${neutralFor(round)?.name ?? 'Neutral'}`
              : `${nm(o.a)} vs ${o.b !== null ? nm(o.b) : `${nm(o.a)}'s echo`}`;
          const win = o.winner === null ? 'Draw' : o.neutral ? (o.winner === o.a ? 'Cleared' : 'Failed') : `${nm(o.winner)} won`;
          return (
            <li key={i} className={o.a === 0 || o.b === 0 ? 'mine' : ''}>
              <span className="who">
                <Face id={t.ids[o.a]} you={o.a === 0} size={26} />
                <b>{label}</b>
              </span>
              <span className="res">{win}</span>
              <small>
                {o.neutral
                  ? o.damage[0]
                    ? `−${o.damage[0]} Integrity`
                    : 'no loss'
                  : `${o.b === null ? '' : `${nm(o.a)} −${o.damage[0]} · ${nm(o.b)} −${o.damage[1]}`}${o.b === null ? `−${o.damage[0]} Integrity (echo)` : ''}`}{' '}
                · {Math.round(o.ticks / 20)}s
              </small>
              {f && (
                <Btn v="quiet" onClick={() => onWatch(f, label)} data-testid={`cv-watch-${i}`}>
                  WATCH
                </Btn>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
function ResultCard({
  m,
  r,
  seats,
  onNext,
  nameOf,
  tournament,
  onBoard,
  online,
}: {
  m: Match;
  r: BattleResult;
  seats: ViewUnit[];
  onNext: () => void;
  nameOf: (s: number) => string;
  tournament: boolean;
  onBoard: () => void;
  online?: { eliminated: boolean; left: number; onContinue: () => void };
}) {
  const L = m.last!,
    you = L.winner === 0 ? 'win' : L.winner === null ? 'draw' : 'loss',
    n = L.kind === 'neutral' ? neutralFor(L.round) : null,
    foeName = n ? n.name : nameOf(L.foe ?? -1);
  const gain = L.income[0] ?? 0,
    me = m.seats[0],
    lastRound = m.phase !== 'over' && (m.round >= m.roundCap || me.integrity - L.damage[0] <= 0);
  return (
    <section
      className={`cv-result ${you}`}
      role="region"
      aria-label="Round result"
      data-testid="cv-result"
      data-outcome={you}
      data-kind={L.kind}
    >
      <header>
        <strong>{you === 'win' ? 'VICTORY' : you === 'loss' ? 'DEFEAT' : 'DRAW'}</strong>
        <small>
          {n ? `${n.name} · ` : tournament ? `vs ${foeName}${L.echo ? ' (echo of their formation)' : ''} · ` : ''}
          {r.reason === 'cap'
            ? 'Time ran out: decided by remaining health'
            : r.reason === 'draw'
              ? 'Nothing left standing on either side'
              : `Round ${L.round} · ${(r.ticks / 20).toFixed(1)} s`}
        </small>
      </header>
      <Meter r={r} units={seats} names={['YOU', foeName.split(' ')[0].toUpperCase()]} />
      <footer>
        <span className="loss">
          {L.damage[0] > 0 ? `You lose ${L.damage[0]} Integrity` : 'You keep your Integrity'}
          {L.kind === 'pvp' && L.damage[1] > 0 && !L.echo ? ` · ${foeName} loses ${L.damage[1]}` : ''}
          {n && L.winner === 0 ? ' · Reward waiting' : ''}
          {gain > 0 ? ` · +${gain} Aether next planning` : ''}
        </span>
        <ReportButton r={r} units={seats} you={0} />
        {tournament && (
          <Btn v="secondary" onClick={onBoard} data-testid="cv-allfights">
            ALL FIGHTS
          </Btn>
        )}
        {online ? (
          online.eliminated ? (
            <Btn v="primary" onClick={online.onContinue} data-testid="cv-ol-continue" data-pad-default>
              CONTINUE
            </Btn>
          ) : (
            <span className="cv-nextin" role="timer" data-testid="cv-ol-nextin">
              NEXT ROUND IN {online.left}s
            </span>
          )
        ) : (
          <Btn v="primary" onClick={onNext} data-testid="cv-next" data-pad-default>
            {lastRound ? 'CONTINUE' : `NEXT: ROUND ${m.round + 1}`}
          </Btn>
        )}
      </footer>
    </section>
  );
}
function LessonOver({ m, onExit }: { m: Match; onExit: () => void }) {
  return (
    <div className="cv-scrim over" data-pad-root="">
      <section className="cv-modal end" role="dialog" aria-modal="true" aria-label="Lesson finished">
        <h2>PRACTICE MATCH OVER</h2>
        <p className="cv-lede">{m.winner === 0 ? 'You won the practice rounds.' : 'The practice rival won this time.'}</p>
        <div className="cv-modal-actions">
          <Btn v="primary" onClick={onExit} data-pad-default>
            BACK
          </Btn>
        </div>
      </section>
    </div>
  );
}
