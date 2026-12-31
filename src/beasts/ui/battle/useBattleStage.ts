import { type Disp, snap } from '../battleDisplay';
import type { Cut, Pop, Fx } from '../battleFx';
import { systemReducedMotion } from '../../../core/format';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeOf, standing, type BattleState, type Command, type SideId, type Slot } from '../../core/battle';
import { ECHOES, SPECIES_BY_ID } from '../../content/species';
import type { MoveId } from '../../core/types';
import type { AnimKind, StageAnim } from '../stageAction';
import { creatureUrl, paintingUrl, warmArt } from '../kit';
import { prewarm } from '../../rig/RigCreature';
import type { Family } from '../famFx';
import { sfx } from '../../presentation/audio';
import { aceOf, sleep } from './shared';
import { packName } from '../../world/roam';
import type { Options } from '../../core/progress';
import type { LogRow } from './chronicle';
/** an open log stays open from one battle to the next */
let logOpen = false;
/** the first line of a battle */
export const openingOf = (s: BattleState, past = false) => {
  const up = standing(s, 1).map(n => s.sides[1].fighters[s.sides[1].active[n]]),
    f = up[0] ?? activeOf(s, 1),
    who =
      up.length > 1
        ? `Wild creatures ${past ? 'appeared' : 'appear'}: ${packName(up)}`
        : `A wild ${f.nick} ${past ? 'appeared' : 'appears'}`;
  if (!s.rules.wild) return `${s.sides[1].name} ${past ? 'wanted' : 'wants'} to battle${past ? '.' : '!'}`;
  if (f.boss) return `${f.nick} ${past ? 'was found.' : 'stands before you!'}`;
  if (s.rules.jump === 0) return `You ${past ? 'caught' : 'catch'} ${packName(up)} by surprise${past ? '.' : '!'}`;
  if (s.rules.jump === 1)
    return up.length > 1
      ? `They ${past ? 'caught you from behind.' : 'catch you from behind!'}`
      : `${f.nick} ${past ? 'caught you from behind.' : 'catches you from behind!'}`;
  return up.some(x => x.rare) ? `${who}, in a rare colour!` : `${who}${past ? '.' : '!'}`;
};
export interface Who {
  side: SideId;
  i: number;
}
export const unitKey = (side: SideId, i: number) => `${side}:${i}`;
/** The state of a battle on screen and the small motions it is made of. */
export function useBattleStage({ start, options, title }: { start: BattleState; options: Options; title: string }) {
  const [st, setSt] = useState<BattleState>(start),
    [disp, setDisp] = useState<Disp>(() => snap(start)),
    [line, setLine] = useState<string>(() => openingOf(start));
  const [reveal, setReveal] = useState(
    () => !options.reducedMotion && !systemReducedMotion() && (ECHOES.includes(activeOf(start, 1).species) || !!aceOf(start, title)),
  );
  const ace = useMemo(() => aceOf(start, title), [start, title]),
    star = ace ?? activeOf(start, 1).species,
    [cut, setCut] = useState<Cut | null>(null),
    [aim, setAim] = useState<number | null>(null);
  const [busy, setBusy] = useState(reveal),
    [menu, setMenu] = useState<null | 'switch' | 'bag' | 'bind'>(null),
    [bagItem, setBagItem] = useState<string | null>(null),
    [pops, setPops] = useState<Pop[]>([]),
    [seen, setSeen] = useState<Record<string, MoveId[]>>({}),
    [anim, setAnimRaw] = useState<StageAnim | null>(null);
  /** orders already given this turn, the foe that is aimed at and the partner that is cared for */
  const [orders, setOrders] = useState<Command[]>([]),
    [mark, setMark] = useState<Slot>(0),
    [care, setCare] = useState<Slot | null>(null),
    /** online: the first of two reserves already sent in */ [picked, setPicked] = useState<number | null>(null),
    [combo, setCombo] = useState<{ id: number; name: string; text: string; joint?: boolean } | null>(null);
  const animSeq = useRef(0),
    lastBeat = useRef<Record<string, number>>({}),
    setAnim = (a: { side: SideId; i: number; kind: AnimKind } | null) => {
      if (a) lastBeat.current[unitKey(a.side, a.i)] = ++animSeq.current;
      setAnimRaw(a && { ...a, n: animSeq.current });
    };
  const [bound, setBound] = useState<null | { i: number; is: 'held' | 'taken' }>(null),
    [fx, setFx] = useState<Fx[]>([]),
    [shake, setShake] = useState<{ n: number; k: number }>({ n: 0, k: 0 }),
    stageRef = useRef<Record<string, HTMLElement | null>>({}),
    rootRef = useRef<HTMLElement | null>(null),
    fxId = useRef(1),
    lastUse = useRef<{ aff: string; cat: string; sig?: boolean; side?: SideId; i?: number; move?: string } | null>(null);
  const [speed, setSpeed] = useState<1 | 2>(options.battleSpeed),
    [log, setLog] = useState<LogRow[]>([]),
    [shown, setShownRaw] = useState(logOpen),
    alive = useRef(true),
    popId = useRef(1),
    doneRef = useRef(false);
  const setShown = (on: boolean) => {
    logOpen = on;
    setShownRaw(on);
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // every creature that can appear in this battle is meshed and uploaded in idle time before it is needed
  useEffect(
    () =>
      prewarm(
        [...start.sides[0].fighters, ...start.sides[1].fighters]
          .filter(f => !f.rare)
          .map(f => ({ id: f.species, url: creatureUrl(f.species) })),
      ),
    [start],
  );
  useEffect(() => {
    warmArt([...start.sides[0].fighters, ...start.sides[1].fighters].map(f => paintingUrl(f.species)));
  }, [start]);
  const endReveal = useCallback(() => {
    setReveal(false);
    setBusy(false);
    setLine(openingOf(start));
  }, [start]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the entrance plays once per battle
  useEffect(() => {
    if (!reveal) return;
    sfx('evolve');
    const t = setTimeout(endReveal, 3600);
    return () => clearTimeout(t);
  }, []);
  // the aim stays on a foe that stands
  useEffect(() => {
    const up = standing(st, 1);
    if (up.length && !up.includes(mark)) setMark(up[0]);
  }, [st, mark]);
  const unit = options.reducedMotion ? 200 : 780 / speed,
    delay = (k = 1) => sleep(unit * k);
  const stillMotion = options.reducedMotion || systemReducedMotion();
  /** the opponent just showed this technique */
  const note = (uid: string, move: MoveId) => setSeen(x => (x[uid]?.includes(move) ? x : { ...x, [uid]: [...(x[uid] ?? []), move] }));
  const nameOf = (s: BattleState, side: SideId, i: number) => {
    const f = s.sides[side].fighters[i];
    return side === 1 && s.rules.wild ? `The wild ${f.nick}` : f.nick;
  };
  const pop = (side: SideId, i: number, text: string, kind: Pop['kind']) => {
    const id = popId.current++;
    setPops(p => [...p, { id, side, i, text, kind }]);
    setTimeout(() => setPops(p => p.filter(x => x.id !== id)), 1100);
  };
  const spot = ({ side, i }: Who) => {
    const root = rootRef.current,
      el = stageRef.current[unitKey(side, i)]?.querySelector('.bs-fighter') as HTMLElement | null;
    if (!root || !el) return { x: 0, y: 0 };
    const a = root.getBoundingClientRect(),
      b = el.getBoundingClientRect();
    return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height * 0.5 };
  };
  const addFx = (f: Omit<Fx, 'id'>, ms = 1100) => {
    const id = fxId.current++;
    setFx(l => [...l, { ...f, id }]);
    setTimeout(() => setFx(l => l.filter(x => x.id !== id)), ms);
  };
  const fam = (k: Family, aff: string, from: Who, to: Who, ms: number, status?: string) => {
    if (options.reducedMotion) return;
    const a = spot(from),
      b = spot(to),
      u = unit / 780;
    addFx({ kind: 'fam', fam: k, status, aff, u, x: a.x, y: a.y, x2: b.x, y2: b.y }, ms * u);
  };
  const cutIn = async (side: SideId, species: string, title: string, sub: string) => {
    if (stillMotion || !paintingUrl(species)) return;
    const id = fxId.current++;
    setCut({ id, side, species, title, sub });
    sfx('cast');
    await sleep((1250 * unit) / 780);
    setCut(c => (c?.id === id ? null : c));
  };
  /** the banner of two elements that met */
  const announce = (name: string, text: string, joint?: boolean) => {
    const id = fxId.current++;
    setCombo({ id, name, text, joint });
    setTimeout(() => setCombo(c => (c?.id === id ? null : c)), 1900);
  };
  const kick = (n: number) => {
    if (options.reducedMotion) return;
    setShake(s => ({ n, k: s.k + 1 }));
  };
  return {
    setDisp,
    alive,
    lastUse,
    cutIn,
    nameOf,
    say: setLine,
    setAnim,
    spot,
    unit,
    addFx,
    fam,
    delay,
    pop,
    kick,
    ace,
    setBound,
    doneRef,
    setSt,
    setMenu,
    setBusy,
    st,
    busy,
    setBagItem,
    menu,
    anim,
    setAnimRaw,
    disp,
    aim,
    rootRef,
    shake,
    setShown,
    shown,
    setSpeed,
    speed,
    fx,
    bound,
    stageRef,
    lastBeat,
    stillMotion,
    pops,
    reveal,
    star,
    endReveal,
    cut,
    line,
    log,
    setLog,
    setAim,
    bagItem,
    seen,
    note,
    orders,
    setOrders,
    mark,
    setMark,
    care,
    setCare,
    picked,
    setPicked,
    combo,
    announce,
    foeAff: SPECIES_BY_ID[star].aff,
  };
}
export type BattleStage = ReturnType<typeof useBattleStage>;
