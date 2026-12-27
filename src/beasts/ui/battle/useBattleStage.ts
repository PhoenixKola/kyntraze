import { type Disp, snap } from '../battleDisplay';
import type { Cut, Pop, Fx } from '../battleFx';
import { systemReducedMotion } from '../../../core/format';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeOf, type BattleState } from '../../core/battle';
import { ECHOES, SPECIES_BY_ID } from '../../content/species';
import type { MoveId } from '../../core/types';
import type { AnimKind, StageAnim } from '../stageAction';
import { creatureUrl, paintingUrl, warmArt } from '../kit';
import { prewarm } from '../../rig/RigCreature';
import type { Family } from '../famFx';
import { sfx } from '../../presentation/audio';
import { aceOf, sleep } from './shared';
import type { Options } from '../../core/progress';
/** The state of a battle on screen and the small motions it is made of. */
export function useBattleStage({ start, options, title }: { start: BattleState; options: Options; title: string }) {
  const [st, setSt] = useState<BattleState>(start),
    [disp, setDisp] = useState<Disp>(() => snap(start)),
    [line, setLine] = useState<string>(
      start.rules.wild ? `A wild ${activeOf(start, 1).nick} appears!` : `${start.sides[1].name} wants to battle!`,
    );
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
  const animSeq = useRef(0),
    lastBeat = useRef<[number, number]>([0, 0]),
    setAnim = (a: { side: 0 | 1; kind: AnimKind } | null) => {
      if (a) lastBeat.current[a.side] = ++animSeq.current;
      setAnimRaw(a && { ...a, n: animSeq.current });
    };
  const [bound, setBound] = useState<null | 'held' | 'taken'>(null),
    [fx, setFx] = useState<Fx[]>([]),
    [shake, setShake] = useState<{ n: number; k: number }>({ n: 0, k: 0 }),
    stageRef = useRef<(HTMLElement | null)[]>([null, null]),
    rootRef = useRef<HTMLElement | null>(null),
    fxId = useRef(1),
    lastUse = useRef<{ aff: string; cat: string; sig?: boolean; side?: 0 | 1; move?: string } | null>(null);
  const [speed, setSpeed] = useState<1 | 2>(options.battleSpeed),
    [log, setLog] = useState<string[]>([]),
    [shown, setShown] = useState(false),
    alive = useRef(true),
    popId = useRef(1),
    doneRef = useRef(false),
    logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // every creature that can appear in this battle is meshed and uploaded in idle time before it is needed
  useEffect(
    () => prewarm([...start.sides[0].fighters, ...start.sides[1].fighters].map(f => ({ id: f.species, url: creatureUrl(f.species) }))),
    [start],
  );
  useEffect(() => {
    warmArt([...start.sides[0].fighters, ...start.sides[1].fighters].map(f => paintingUrl(f.species)));
  }, [start]);
  const endReveal = useCallback(() => {
    setReveal(false);
    setBusy(false);
    setLine(start.rules.wild ? `A wild ${activeOf(start, 1).nick} appears!` : `${start.sides[1].name} wants to battle!`);
  }, [start]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the entrance plays once per battle
  useEffect(() => {
    if (!reveal) return;
    sfx('evolve');
    const t = setTimeout(endReveal, 3600);
    return () => clearTimeout(t);
  }, []);
  const unit = options.reducedMotion ? 200 : 780 / speed,
    delay = (k = 1) => sleep(unit * k);
  const stillMotion = options.reducedMotion || systemReducedMotion();
  const me = activeOf(st, 0),
    foe = activeOf(st, 1),
    mySp = SPECIES_BY_ID[me.species],
    foeSp = SPECIES_BY_ID[foe.species];
  useEffect(() => {
    logRef.current?.scrollTo({ top: 1e5 });
  }, [log, shown]);
  const say = useCallback((t: string) => {
    setLine(t);
    setLog(l => [...l.slice(-30), t]);
  }, []);
  /** the opponent just showed this technique */
  const note = (uid: string, move: MoveId) => setSeen(x => (x[uid]?.includes(move) ? x : { ...x, [uid]: [...(x[uid] ?? []), move] }));
  const nameOf = (s: BattleState, side: 0 | 1, idx?: number) => {
    const f = s.sides[side].fighters[idx ?? s.sides[side].active];
    return side === 1 && s.rules.wild ? `The wild ${f.nick}` : f.nick;
  };
  const pop = (side: 0 | 1, text: string, kind: Pop['kind']) => {
    const id = popId.current++;
    setPops(p => [...p, { id, side, text, kind }]);
    setTimeout(() => setPops(p => p.filter(x => x.id !== id)), 1100);
  };

  const spot = (side: 0 | 1) => {
    const root = rootRef.current,
      el = stageRef.current[side]?.querySelector('.bs-fighter') as HTMLElement | null;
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
  const fam = (k: Family, aff: string, from: 0 | 1, to: 0 | 1, ms: number, status?: string) => {
    if (options.reducedMotion) return;
    const a = spot(from),
      b = spot(to),
      u = unit / 780;
    addFx({ kind: 'fam', fam: k, status, aff, u, x: a.x, y: a.y, x2: b.x, y2: b.y }, ms * u);
  };
  const cutIn = async (side: 0 | 1, species: string, title: string, sub: string) => {
    if (stillMotion || !paintingUrl(species)) return;
    const id = fxId.current++;
    setCut({ id, side, species, title, sub });
    sfx('cast');
    await sleep((1250 * unit) / 780);
    setCut(c => (c?.id === id ? null : c));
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
    say,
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
    me,
    aim,
    rootRef,
    shake,
    setShown,
    shown,
    setSpeed,
    speed,
    fx,
    foeSp,
    bound,
    foe,
    stageRef,
    lastBeat,
    stillMotion,
    pops,
    mySp,
    reveal,
    star,
    endReveal,
    cut,
    line,
    logRef,
    log,
    setAim,
    bagItem,
    seen: seen[foe.uid] ?? [],
    note,
  };
}
export type BattleStage = ReturnType<typeof useBattleStage>;
