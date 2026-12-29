import type { Acc, BodyProps } from './shared';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { NEAR_CELLS } from '../../core/hex';
import { neutralFor } from '../../content/neutrals';
import type { BattleResult } from '../../core/battle/shared';
import type { MatchRecord } from '../../core/progress';
import type { ViewUnit } from '../../presentation/Actor';
import { cvMusic, cvVolume } from '../../presentation/audio';
import { useEased } from '../hooks';
import { prepSeconds } from '../Trial';
import { blankAcc } from '../../save/suspended';
import type { SaleUndo } from '../../core/undo';
import type { UiPhase } from '../../core/lessons';
import type { EndData } from '../EndScreen';
import type { StageApi } from '../Stage';
/** The state of a match on screen: what is shown, chosen, open and announced. */
export function useTableState({ p, api }: { p: BodyProps; api: StageApi }) {
  const { settings, onSettings, session, onExit, onEnd, onAgain } = p,
    { scene, proj, layout, ready: boardReady } = api,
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
  const [phase, setPhase] = useState<UiPhase>(() => (m.phase === 'over' ? 'over' : t && me.eliminated ? 'out' : 'prep')),
    [sel, setSel] = useState<number | null>(null),
    [toast, setToast] = useState<{ text: string; bad: boolean; n: number } | null>(null),
    [menu, setMenu] = useState<null | 'pause' | 'options' | 'leave' | 'panels' | 'board'>(null),
    [relicSel, setRelicSel] = useState<number | null>(null),
    [rdrag, setRdrag] = useState<null | { inst: number; x: number; y: number; uid: number | null }>(null);
  const [time, setTime] = useState(prepSeconds(settings, m.short)),
    [hover, setHover] = useState<number>(-1),
    [cursor, setCursor] = useState<number>(NEAR_CELLS[17]),
    [drag, setDrag] = useState<null | { uid: number; x: number; y: number; hud: boolean }>(null);
  const [banner, setBanner] = useState<string | null>(p.banner ?? `ROUND 1 · ${neutralFor(1)?.name.toUpperCase() ?? ''}`),
    [result, setResult] = useState<BattleResult | null>(null),
    [confirmSell, setConfirmSell] = useState(false),
    [sale, setSale] = useState<{ back: SaleUndo; name: string } | null>(null),
    [paused, setPaused] = useState(false),
    [look, setLook] = useState<string | null>(null),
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
    acc = useRef<Acc>(p.acc ?? blankAcc());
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
    if (!banner || !boardReady) return;
    const x = setTimeout(() => setBanner(null), reduced ? 900 : 1500);
    return () => clearTimeout(x);
  }, [banner, reduced, boardReady]);
  useEffect(() => {
    const v = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, []);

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
  return {
    boardReady,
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
    sel,
    hover,
    cursor,
    drag,
    bump,
    reduced,
    benchRefs,
    stageEl,
    proj,
    flyId,
    setFlyers,
    shopRefs,
    setRelicSel,
    speed,
    look,
    setLook,
    setPaused,
    menu,
    hidden,
    settings,
    time,
    recRef,
    onEnd,
    result,
    setWatchBoard,
    setReplay,
    replay,
    setDrag,
    setHover,
    suppress,
    setRdrag,
    relicSel,
    setCursor,
    peek,
    setPeek,
    did,
    paused,
    session,
    setVersus,
    confirmSell,
    tape,
    clock,
    versus,
    layout,
    toast,
    onExit,
    rdrag,
    flyers,
    banner,
    aether,
    setSpeed,
    onSettings,
    fightLog,
    end,
    onAgain,
    watchBoard,
    sale,
    setSale,
    keep: p.keep,
  };
}
export type TableState = ReturnType<typeof useTableState>;
