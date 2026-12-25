/** Battle screen. The engine resolves a whole turn at once; this component replays its typed events one by one so health, energy and statuses move the way the player sees them. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  activeOf,
  bindChance,
  canUse,
  fleeChance,
  forecast,
  legalCommands,
  replaceFainted,
  resolveTurn,
  type BattleState,
  type Command,
  type Ev,
} from '../core/battle';
import { chooseCommand, chooseReplacement } from '../core/ai';
import { MOVE } from '../content/moves';
import { ITEM } from '../content/items';
import { ECHOES, SPECIES_BY_ID } from '../content/species';
import { GUARDIAN_IDS } from '../content/guardians';
import { OPPONENTS } from '../content/campaign';
import { BEATS } from '../core/stats';
import { Num } from '../../ui/Num';
import { motionOf } from '../content/motion';
import { type AnimKind, type StageAnim, stageAction } from './stageAction';
import { TEAM_MAX, type Options } from '../core/progress';
import { hash32 } from '../core/rng';
import {
  AFF_COLOR,
  AFF_NAME,
  ActBtn,
  AffChip,
  AffIcon,
  Bar,
  Btn,
  CreatureImg,
  Icon,
  Modal,
  STATUS_LABEL,
  bArt,
  creatureUrl,
  paintingUrl,
  warmArt,
} from './kit';
import { RigCreature, prewarm } from '../rig/RigCreature';
import { SIGNATURE_FX, SigFx } from './sigFx';
import { FamFx, type Family } from './famFx';
import { sfx } from '../presentation/audio';
import type { StatusId } from '../core/types';

type Mood = 'meadow' | 'ember' | 'water' | 'storm' | 'stone' | 'rift';
export const MOOD_OF: Record<string, Mood> = {
  haven: 'meadow',
  canopy: 'meadow',
  ashen: 'ember',
  basin: 'water',
  spire: 'storm',
  quarry: 'stone',
  rift: 'rift',
  heart: 'rift',
};
interface Disp {
  active: [number, number];
  hp: [number[], number[]];
  fainted: [boolean[], boolean[]];
  energy: [number, number];
  st: [StatusId[], StatusId[]];
  ward: [boolean, boolean];
  turn: number;
}
const snap = (s: BattleState): Disp => ({
  active: [s.sides[0].active, s.sides[1].active],
  hp: [s.sides[0].fighters.map(f => f.hp), s.sides[1].fighters.map(f => f.hp)],
  fainted: [s.sides[0].fighters.map(f => f.fainted), s.sides[1].fighters.map(f => f.fainted)],
  energy: [activeOf(s, 0).energy, activeOf(s, 1).energy],
  st: [
    Object.keys(activeOf(s, 0).st).filter(k => activeOf(s, 0).st[k as StatusId]) as StatusId[],
    Object.keys(activeOf(s, 1).st).filter(k => activeOf(s, 1).st[k as StatusId]) as StatusId[],
  ],
  ward: [activeOf(s, 0).wardAmt > 0, activeOf(s, 1).wardAmt > 0],
  turn: s.turn,
});
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const SELF_SIGS = new Set(['veilmist']),
  GROUND_SIGS = new Set(['fault_line']);
const STATUS_PHRASE: Record<StatusId, string> = {
  scorch: 'is scorched',
  snare: 'is snared',
  daze: 'is dazed',
  ward: 'is warded',
  exposed: 'is exposed',
  mend: 'is mending',
  silence: 'is silenced',
};
interface Fx {
  id: number;
  kind:
    | 'proj'
    | 'impact'
    | 'slash'
    | 'aura'
    | 'heal'
    | 'seal'
    | 'sign'
    | 'bloom'
    | 'gather'
    | 'throw'
    | 'bindhold'
    | 'shatter'
    | 'sig'
    | 'fam';
  fam?: Family;
  status?: string;
  move?: string;
  u?: number;
  ground?: boolean;
  aff: string;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  big?: boolean;
  ok?: boolean;
}
const FX_COLOR = (a: string) => (a in AFF_COLOR ? AFF_COLOR[a as keyof typeof AFF_COLOR] : '#e9d9a0');
interface Pop {
  id: number;
  side: 0 | 1;
  text: string;
  kind: 'dmg' | 'heal' | 'info' | 'crit';
}

interface Cut {
  id: number;
  side: 0 | 1;
  species: string;
  title: string;
  sub: string;
}
/** a guardian fight is introduced by its guardian, even while lesser creatures are sent out first */
const aceOf = (s: BattleState, title: string) =>
  s.sides[1].fighters.find(f => GUARDIAN_IDS.has(f.species) && SPECIES_BY_ID[f.species].name === title)?.species ?? null;
export interface BattleNet {
  sendCmd(turn: number, cmd: Command): void;
  sendReplace(turn: number, idx: number): void;
  next(): Promise<{ state: BattleState; events: Ev[] }>;
  deadline: number | null;
  link?: string;
}
function Countdown({ deadline }: { deadline: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span className={`bs-clock ${left <= 8 ? 'hot' : ''}`} data-testid="bs-clock" aria-label={`${left} seconds left`}>
      {left}s
    </span>
  );
}
export function Battle({
  start,
  mood,
  options,
  title,
  seed,
  canBind,
  onDone,
  onItemsChange,
  net,
  portrait,
}: {
  portrait?: string;
  start: BattleState;
  mood: Mood;
  options: Options;
  title: string;
  seed: number;
  canBind: boolean;
  onDone: (final: BattleState) => void;
  onItemsChange?: (items: Record<string, number>) => void;
  net?: BattleNet;
}) {
  const [st, setSt] = useState<BattleState>(start),
    [disp, setDisp] = useState<Disp>(() => snap(start)),
    [line, setLine] = useState<string>(
      start.rules.wild ? `A wild ${activeOf(start, 1).nick} appears!` : `${start.sides[1].name} wants to battle!`,
    );
  const [reveal, setReveal] = useState(
    () =>
      !options.reducedMotion &&
      !(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) &&
      (ECHOES.includes(activeOf(start, 1).species) || !!aceOf(start, title)),
  );
  const ace = useMemo(() => aceOf(start, title), [start, title]),
    star = ace ?? activeOf(start, 1).species,
    [cut, setCut] = useState<Cut | null>(null),
    [aim, setAim] = useState<number | null>(null);
  const [busy, setBusy] = useState(reveal),
    [menu, setMenu] = useState<null | 'switch' | 'bag' | 'bind'>(null),
    [bagItem, setBagItem] = useState<string | null>(null),
    [pops, setPops] = useState<Pop[]>([]),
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
  useEffect(() => {
    if (!reveal) return;
    sfx('evolve');
    const t = setTimeout(endReveal, 3600);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const unit = options.reducedMotion ? 200 : 780 / speed,
    delay = (k = 1) => sleep(unit * k);
  const stillMotion =
    options.reducedMotion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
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

  const play = useCallback(
    async (before: BattleState, after: BattleState, evs: Ev[]) => {
      let d = snap(before);
      const upd = (fn: (x: Disp) => void) => {
        d = JSON.parse(JSON.stringify(d)) as Disp;
        fn(d);
        setDisp(d);
      };
      let itemTarget = 0;
      for (const e of evs) {
        if (!alive.current) return;
        switch (e.k) {
          case 'turn':
            upd(x => {
              x.turn = e.n;
            });
            break;
          case 'use': {
            const mv = MOVE[e.move];
            lastUse.current = { aff: mv.aff, cat: mv.cat, sig: !!mv.signature, side: e.side, move: e.move };
            if (mv.signature)
              await cutIn(
                e.side,
                before.sides[e.side].fighters[d.active[e.side]].species,
                mv.name,
                nameOf(after, e.side, d.active[e.side]),
              );
            if (!alive.current) return;
            say(`${nameOf(after, e.side, d.active[e.side])} used ${mv.name}!`);
            setAnim({ side: e.side, kind: mv.cat === 'status' ? 'cast' : 'attack' });
            const own = mv.signature && !options.reducedMotion && SIGNATURE_FX.includes(e.move);
            if (own) {
              const a = spot(e.side),
                b = SELF_SIGS.has(e.move) ? a : spot(e.side === 0 ? 1 : 0),
                u = unit / 780;
              addFx(
                { kind: 'sig', move: e.move, ground: GROUND_SIGS.has(e.move), aff: mv.aff, u, x: a.x, y: a.y, x2: b.x, y2: b.y },
                ((mv.hits ?? 1) > 1 ? 2900 : 2100) * u,
              );
            } else {
              if (mv.signature && mv.aff !== 'neutral' && !options.reducedMotion)
                addFx({ kind: 'gather', aff: mv.aff, ...spot(e.side) }, 900);
              if (mv.cat === 'status') {
                const atFoe = mv.effects.some(x => (x.k === 'inflict' && x.to === 'foe') || (x.k === 'energy' && x.to === 'foe'));
                addFx({ kind: 'aura', aff: mv.aff, ...spot(e.side) }, atFoe ? 700 : 1100);
                if (atFoe) fam('hex', mv.aff, e.side, e.side === 0 ? 1 : 0, 1500);
              } else if (mv.cat === 'phys') fam('rush', mv.aff, e.side, e.side === 0 ? 1 : 0, 900);
              else if (mv.cat === 'spirit') {
                const a = spot(e.side),
                  b = spot(e.side === 0 ? 1 : 0);
                addFx({ kind: 'proj', aff: mv.aff, x: a.x, y: a.y, x2: b.x, y2: b.y }, 900);
              }
            }
            sfx(MOVE[e.move].cat === 'status' ? 'cast' : 'strike');
            await delay(own ? 1.05 : 0.9);
            break;
          }
          case 'charge':
            say(`${nameOf(after, e.side, d.active[e.side])} gathers power…`);
            setAnim({ side: e.side, kind: 'cast' });
            if (!options.reducedMotion) addFx({ kind: 'gather', aff: lastUse.current?.aff ?? 'neutral', ...spot(e.side) }, 1000);
            await delay();
            break;
          case 'miss':
            fam('whiff', MOVE[e.move]?.aff ?? 'neutral', e.side, e.side === 0 ? 1 : 0, 900);
            say('It missed!');
            pop(e.side === 0 ? 1 : 0, 'Miss', 'info');
            await delay(0.8);
            break;
          case 'hit': {
            upd(x => {
              x.hp[e.side][x.active[e.side]] = e.hp;
            });
            setAnim({ side: e.side, kind: 'hurt' });
            sfx(e.mul === 'advantage' ? 'crit' : 'hit');
            {
              const lu = lastUse.current,
                big = e.crit || e.mul === 'advantage';
              if (lu && lu.cat === 'phys') addFx({ kind: 'slash', aff: lu.aff, big, ...spot(e.side) }, 700);
              addFx({ kind: 'impact', aff: lu?.aff ?? 'neutral', big, ...spot(e.side) }, 1000);
              if (lu && lu.aff !== 'neutral' && e.amount > 0 && (big || lu.cat === 'spirit' || lu.sig || e.n === e.of))
                addFx({ kind: 'sign', aff: lu.aff, big: big || lu.sig, ...spot(e.side) }, 1300);
              if (big && !options.reducedMotion) addFx({ kind: 'bloom', aff: lu?.aff ?? 'neutral', ...spot(e.side) }, 600);
              kick(big ? 3 : e.mul === 'resisted' ? 1 : 2);
            }
            pop(e.side, e.absorbed && !e.amount ? 'Warded' : `-${e.amount}`, e.crit ? 'crit' : 'dmg');
            const t = [
              e.crit ? 'A critical hit!' : '',
              e.mul === 'advantage' ? 'It’s super effective!' : e.mul === 'resisted' ? 'It’s not very effective…' : '',
              e.of > 1 && e.n === e.of ? `Hit ${e.of} times!` : '',
            ]
              .filter(Boolean)
              .join(' ');
            if (t) say(t);
            await delay(0.85);
            break;
          }
          case 'status':
            upd(x => {
              const l = x.st[e.side];
              if (e.on && !l.includes(e.status)) l.push(e.status);
              if (!e.on) x.st[e.side] = l.filter(s => s !== e.status);
            });
            if (e.on) {
              fam('mark', lastUse.current?.aff ?? 'neutral', e.side, e.side, 1500, e.status);
              say(`${nameOf(after, e.side, d.active[e.side])} ${STATUS_PHRASE[e.status]}.`);
              pop(e.side, STATUS_LABEL[e.status].name, 'info');
              await delay(0.7);
            }
            break;
          case 'tick':
            upd(x => {
              x.hp[e.side][x.active[e.side]] = e.hp;
            });
            pop(e.side, e.status === 'mend' ? `+${e.amount}` : `-${e.amount}`, e.status === 'mend' ? 'heal' : 'dmg');
            await delay(0.6);
            break;
          case 'heal':
            {
              const lu = lastUse.current;
              if (lu?.move && lu.side === e.side && MOVE[lu.move]?.effects.some(x => x.k === 'drain'))
                fam('drain', lu.aff, e.side === 0 ? 1 : 0, e.side, 1300);
            }
            addFx({ kind: 'heal', aff: 'verdant', ...spot(e.side) }, 1200);
            upd(x => {
              const i = e.side === 0 ? itemTarget : x.active[e.side];
              x.hp[e.side][i] = e.hp;
              if (x.fainted[e.side][i] && e.hp > 0) x.fainted[e.side][i] = false;
            });
            pop(e.side, `+${e.amount}`, 'heal');
            sfx('heal');
            await delay(0.7);
            break;
          case 'item':
            itemTarget = e.target;
            lastUse.current = null;
            say(`${before.sides[e.side].name} used ${ITEM[e.item].name}.`);
            await delay(0.7);
            break;
          case 'energy':
            {
              const lu = lastUse.current,
                ef = lu?.move ? MOVE[lu.move]?.effects.find(x => x.k === 'energy') : undefined;
              if (ef && ef.k === 'energy' && e.delta > 0 && ef.to === 'self' && lu!.side === e.side)
                fam('surge', lu!.aff, e.side, e.side, 1200);
              else if (ef && ef.k === 'energy' && e.delta < 0 && ef.to === 'foe' && lu!.side !== e.side)
                fam('sap', lu!.aff, e.side, lu!.side!, 1200);
            }
            upd(x => {
              x.energy[e.side] = e.energy;
            });
            break;
          case 'ward':
            fam('ward', lastUse.current?.aff ?? 'neutral', e.side, e.side, 1700);
            upd(x => {
              x.ward[e.side] = true;
            });
            say(`${nameOf(after, e.side, d.active[e.side])} raises a ward.`);
            await delay(0.6);
            break;
          case 'guard':
            fam('guard', lastUse.current?.aff ?? 'stone', e.side, e.side === 0 ? 1 : 0, 1300);
            say(`${nameOf(after, e.side, d.active[e.side])} braces against the next blow.`);
            await delay(0.5);
            break;
          case 'brace':
            fam('surge', 'neutral', e.side, e.side, 1200);
            say(`${nameOf(after, e.side, d.active[e.side])} braces and catches its breath.`);
            await delay(0.7);
            break;
          case 'delay':
            say('The strike is still to come…');
            await delay(0.6);
            break;
          case 'daze':
            say(`${nameOf(after, e.side, d.active[e.side])} is dazed and slow to act.`);
            pop(e.side, 'Dazed', 'info');
            await delay(0.6);
            break;
          case 'immune':
            say('It shrugs off the daze.');
            await delay(0.5);
            break;
          case 'silenced':
            say('Its signature technique is silenced!');
            await delay(0.7);
            break;
          case 'recoil':
            fam('recoil', lastUse.current?.aff ?? 'neutral', e.side, e.side, 700);
            upd(x => {
              x.hp[e.side][x.active[e.side]] = e.hp;
            });
            pop(e.side, `-${e.amount}`, 'dmg');
            say('It was hurt by the recoil!');
            await delay(0.6);
            break;
          case 'faint':
            kick(2);
            upd(x => {
              x.fainted[e.side][e.idx] = true;
              x.hp[e.side][e.idx] = 0;
            });
            setAnim({ side: e.side, kind: 'faint' });
            say(`${nameOf(after, e.side, e.idx)} fainted!`);
            sfx('faint');
            await delay(1.2);
            break;
          case 'switch':
            upd(x => {
              x.active[e.side] = e.to;
            });
            say(`${before.sides[e.side].name} sent out ${after.sides[e.side].fighters[e.to].nick}.`);
            sfx('switch');
            await delay(0.8);
            break;
          case 'send':
            upd(x => {
              x.active[e.side] = e.idx;
            });
            say(`${before.sides[e.side].name} sent out ${after.sides[e.side].fighters[e.idx].nick}.`);
            sfx('switch');
            if (e.side === 1 && after.sides[1].fighters[e.idx].species === ace)
              await cutIn(1, ace!, SPECIES_BY_ID[ace!].name, 'The guardian enters');
            await delay(0.8);
            break;
          case 'bind': {
            const seal = ITEM[e.seal].name,
              at = spot(1),
              fa = SPECIES_BY_ID[activeOf(before, 1).species].aff,
              nick = activeOf(before, 1).nick,
              dest = before.sides[0].fighters.length < TEAM_MAX ? 'joins your team' : 'is sent to your storage';
            if (options.reducedMotion) {
              addFx({ kind: 'seal', aff: 'neutral', ok: e.ok, ...at }, 1500);
              say(e.ok ? `Bound! ${nick} ${dest}.` : `The ${seal} shatters. It broke free!`);
              sfx(e.ok ? 'bind' : 'miss');
              if (e.ok) setBound('taken');
              await delay(1.4);
              break;
            }
            // the ceremony: the seal arcs over, rings close, the creature strains against them (three times when it holds, fewer when it will not), then light or shards
            const from = spot(0);
            say(`You raise the ${seal}…`);
            addFx({ kind: 'throw', aff: 'neutral', x: from.x, y: from.y, x2: at.x, y2: at.y }, 800);
            sfx('cast');
            await delay(0.75);
            setBound('held');
            addFx({ kind: 'bindhold', aff: fa, ...at }, 4200);
            say(`The ${seal} resonates…`);
            const beats = e.ok ? 3 : e.p >= 0.45 ? 2 : 1;
            for (let i = 0; i < beats; i++) {
              await delay(0.7);
              setAnim({ side: 1, kind: 'hurt' });
              sfx('ui');
              kick(1);
            }
            await delay(0.7);
            if (e.ok) {
              setBound('taken');
              addFx({ kind: 'seal', aff: fa, ok: true, ...at }, 1500);
              addFx({ kind: 'bloom', aff: fa, ...at }, 900);
              say(`Bound! ${nick} answers the ${seal} and ${dest}.`);
              sfx('bind');
              await delay(1.6);
            } else {
              setBound(null);
              addFx({ kind: 'shatter', aff: fa, ...at }, 1000);
              setAnim({ side: 1, kind: 'attack' });
              say(`The ${seal} shatters. It broke free!`);
              sfx('miss');
              kick(2);
              await delay(1.1);
            }
            break;
          }
          case 'flee':
            say(e.ok ? 'You got away safely.' : 'You couldn’t get away!');
            await delay(0.8);
            break;
          case 'end':
            break;
        }
      }
      setAnim(null);
      setDisp(snap(after));
    },
    [say, delay],
  );

  const finish = useCallback(
    (s: BattleState) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setTimeout(() => alive.current && onDone(s), 400);
    },
    [onDone],
  );
  const settle = useCallback(
    async (s: BattleState) => {
      // after a turn: auto-replace for the opponent, ask the player when needed, finish if over
      let cur = s;
      if (cur.phase === 'replace' && cur.need[1]) {
        const idx = chooseReplacement(cur, 1);
        const r = replaceFainted(cur, 1, idx);
        const b = cur;
        cur = r.state;
        setSt(cur);
        await play(b, cur, r.events);
      }
      if (cur.phase === 'over') {
        finish(cur);
        return;
      }
      if (cur.phase === 'replace' && cur.need[0]) {
        setMenu('switch');
        setBusy(false);
        return;
      }
      setBusy(false);
    },
    [play, finish],
  );

  const stRef = useRef(st);
  stRef.current = st;
  const playRef = useRef(play);
  playRef.current = play;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!net) return;
    let live = true;
    (async () => {
      while (live) {
        const u = await net.next();
        if (!live) return;
        const before = stRef.current;
        stRef.current = u.state;
        setSt(u.state);
        setBusy(true);
        setMenu(null);
        await playRef.current(before, u.state, u.events);
        if (!live) return;
        if (u.state.phase === 'over') {
          finishRef.current(u.state);
          continue;
        }
        if (u.state.phase === 'replace' && u.state.need[0]) {
          setMenu('switch');
          setBusy(false);
        } else setBusy(u.state.phase === 'replace');
      }
    })();
    return () => {
      live = false;
    };
  }, [net]);
  const commit = useCallback(
    async (cmd: Command) => {
      if (net) {
        if (busy || st.phase !== 'choose') return;
        setBusy(true);
        setMenu(null);
        setBagItem(null);
        net.sendCmd(st.turn, cmd);
        return;
      }
      if (busy || st.phase !== 'choose') return;
      setBusy(true);
      setMenu(null);
      setBagItem(null);
      const foeCmd = chooseCommand(st, 1, hash32(seed, st.turn, st.rng));
      const r = resolveTurn(st, [cmd, foeCmd]);
      const before = st;
      setSt(r.state);
      onItemsChange?.(r.state.sides[0].items);
      await play(before, r.state, r.events);
      await settle(r.state);
    },
    [busy, st, seed, play, settle, onItemsChange, net],
  );
  const replace = useCallback(
    async (idx: number) => {
      if (st.phase !== 'replace' || !st.need[0]) return;
      setBusy(true);
      setMenu(null);
      if (net) {
        net.sendReplace(st.turn, idx);
        return;
      }
      const r = replaceFainted(st, 0, idx);
      const b = st;
      setSt(r.state);
      await play(b, r.state, r.events);
      await settle(r.state);
    },
    [st, play, settle, net],
  );
  useEffect(() => {
    if (st.phase === 'replace' && st.need[0] && !busy && menu !== 'switch') setMenu('switch');
  }, [st, busy, menu]);
  useEffect(() => {
    if (!anim) return;
    const t = setTimeout(() => setAnim(null), 600);
    return () => clearTimeout(t);
  }, [anim]);
  // a beat belongs to the creature it was played on: a replacement never inherits the previous fighter's faint or recoil
  useLayoutEffect(() => {
    setAnimRaw(null);
  }, [disp.active[0], disp.active[1]]);

  const legal = useMemo(() => legalCommands(st, 0), [st]);
  const moveCards = me.moves.map((_, slot) => ({ slot, fc: forecast(st, 0, slot)!, use: canUse(me, slot) }));
  const canSwitch = legal.some(c => c.t === 'switch'),
    bagItems = Object.entries(st.sides[0].items).filter(
      ([k, n]) =>
        n > 0 &&
        ITEM[k] &&
        ITEM[k].kind !== 'seal' &&
        ITEM[k].kind !== 'care' &&
        ITEM[k].kind !== 'key' &&
        legal.some(c => c.t === 'item' && c.item === k),
    );
  const seals = Object.entries(st.sides[0].items).filter(([k, n]) => n > 0 && ITEM[k]?.kind === 'seal');
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (busy || menu || st.phase !== 'choose') return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && moveCards[n - 1]?.use.ok) commit({ t: 'move', slot: n - 1 });
      else if (e.key.toLowerCase() === 'b') commit({ t: 'brace' });
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [busy, menu, st.phase, moveCards, commit]);
  const hpOf = (side: 0 | 1) => {
    const f = st.sides[side].fighters[disp.active[side]];
    return { f, hp: disp.hp[side][disp.active[side]] ?? f.hp };
  };
  const mine = hpOf(0),
    theirs = hpOf(1),
    hint = aim === null ? null : moveCards[aim],
    ready = !busy && st.phase === 'choose',
    cam = anim && (anim.kind === 'attack' || anim.kind === 'cast') ? (anim.side ? 'foe' : 'me') : undefined;
  const reserve = (side: 0 | 1) =>
    st.sides[side].fighters.map((_, i) => ({
      i,
      down: disp.fainted[side][i] || (disp.hp[side][i] ?? 1) <= 0,
      active: i === disp.active[side],
    }));

  return (
    <main
      ref={rootRef}
      className={`bs-battle mood-${mood} ${shake.n ? `shake-${shake.n}-${shake.k % 2}` : ''}`}
      data-testid="bs-battle"
      data-pad-self
      data-turn={disp.turn}
      data-phase={st.phase}
    >
      <div className="bs-scene" data-cam={cam} aria-hidden>
        <img className="bs-bg" src={bArt(`bg/${mood}.webp`)} alt="" draggable={false} />
      </div>
      <div className="bs-vig" />
      <header className="bs-btop">
        <div className="bs-bplate">
          {portrait && <img src={portrait} alt="" draggable={false} />}
          <span className="bs-bkind">{net ? 'Friend duel' : canBind ? 'Wild encounter' : ace ? 'Guardian battle' : 'Keeper battle'}</span>
          <b>{canBind ? title.replace(/^an? wild /i, '') : title}</b>
        </div>
        <span className="bs-turn">
          <small>Turn</small>
          <b>{disp.turn}</b>
        </span>
        {net && <Countdown deadline={net.deadline} />}
        {net?.link && net.link !== 'open' && (
          <span className="bs-relink" role="status" data-testid="bs-relink">
            Reconnecting…
          </span>
        )}
        <span className="bs-spacer" />
        <button type="button" className="bs-mini" onClick={() => setShown(s => !s)} aria-pressed={shown}>
          Log
        </button>
        <button type="button" className="bs-mini" onClick={() => setSpeed(s => (s === 1 ? 2 : 1))} aria-label={`Battle speed ${speed}x`}>
          {speed}×
        </button>
      </header>
      <div className="bs-fx ground" aria-hidden>
        {fx
          .filter(f => f.ground)
          .map(f => (
            <FxView key={f.id} f={f} />
          ))}
      </div>
      <section className="bs-field foe" aria-label="Opponent">
        <Plate
          side={1}
          name={theirs.f.nick}
          level={theirs.f.level}
          aff={foeSp.aff}
          hp={theirs.hp}
          max={theirs.f.max.hp}
          sts={disp.st[1]}
          ward={disp.ward[1]}
          team={reserve(1)}
          hit={ready && hint && hint.use.ok && hint.fc.max > 0 ? [hint.fc.min, hint.fc.max] : undefined}
        />
        <div
          className="bs-stage"
          style={{ ['--bind' as string]: FX_COLOR(foeSp.aff) }}
          data-bind={bound ?? undefined}
          data-motion={motionOf(foe.species, foeSp.family)}
          data-action={stageAction(anim, 1, !!disp.fainted[1][disp.active[1]])}
          data-testid="stage-foe"
          ref={e => {
            stageRef.current[1] = e;
          }}
        >
          <div className="bs-shadow" />
          <RigCreature
            key={`${foe.species}:${lastBeat.current[1]}`}
            id={foe.species}
            url={creatureUrl(foe.species)}
            alt={foeSp.name}
            facing="left"
            className="bs-creature bs-fighter foe"
            style={{ ['--sc' as string]: foeSp.scale }}
            action={stageAction(anim, 1, !!disp.fainted[1][disp.active[1]])}
            motion={motionOf(foe.species, foeSp.family)}
            still={stillMotion}
          />
          {pops
            .filter(p => p.side === 1)
            .map(p => (
              <span key={p.id} className={`bs-pop ${p.kind}`}>
                {p.text}
              </span>
            ))}
        </div>
      </section>
      <section className="bs-field me" aria-label="Your creature">
        <div
          className="bs-stage"
          data-motion={motionOf(me.species, mySp.family)}
          data-action={stageAction(anim, 0, !!disp.fainted[0][disp.active[0]])}
          data-testid="stage-me"
          ref={e => {
            stageRef.current[0] = e;
          }}
        >
          <div className="bs-shadow" />
          <RigCreature
            key={`${me.species}:${lastBeat.current[0]}`}
            id={me.species}
            url={creatureUrl(me.species)}
            alt={mySp.name}
            facing="right"
            className="bs-creature bs-fighter me"
            style={{ ['--sc' as string]: mySp.scale }}
            action={stageAction(anim, 0, !!disp.fainted[0][disp.active[0]])}
            motion={motionOf(me.species, mySp.family)}
            still={stillMotion}
          />
          {pops
            .filter(p => p.side === 0)
            .map(p => (
              <span key={p.id} className={`bs-pop ${p.kind}`}>
                {p.text}
              </span>
            ))}
        </div>
        <Plate
          side={0}
          name={mine.f.nick}
          level={mine.f.level}
          aff={mySp.aff}
          hp={mine.hp}
          max={mine.f.max.hp}
          sts={disp.st[0]}
          ward={disp.ward[0]}
          team={reserve(0)}
          energy={disp.energy[0]}
          cost={ready && hint?.use.ok ? hint.fc.cost : 0}
        />
      </section>
      {reveal && (
        <div className="bs-entry" style={{ ['--aff' as string]: FX_COLOR(SPECIES_BY_ID[star].aff) }} onClick={endReveal}>
          <img src={paintingUrl(star) ?? ''} alt="" draggable={false} />
          <div className="bs-entry-t" data-testid="bs-echo-reveal">
            <small>{ace ? 'Guardian' : 'Legendary Echo'}</small>
            <b>{SPECIES_BY_ID[star].name}</b>
            {!st.rules.wild && <span>{ace ? OPPONENTS.find(o => o.name === title)?.title : title}</span>}
          </div>
        </div>
      )}
      {cut && (
        <div
          key={cut.id}
          className={`bs-cut ${cut.side ? 'foe' : 'me'}`}
          style={{ ['--aff' as string]: FX_COLOR(SPECIES_BY_ID[cut.species].aff), ['--t' as string]: `${(1250 * unit) / 780}ms` }}
          aria-hidden
        >
          <span className="bs-cut-band">
            <img src={paintingUrl(cut.species) ?? ''} alt="" draggable={false} />
          </span>
          <span className="bs-cut-t">
            <small>{cut.sub}</small>
            <b>{cut.title}</b>
          </span>
        </div>
      )}
      <div className="bs-fx" aria-hidden>
        {fx
          .filter(f => !f.ground)
          .map(f => (
            <FxView key={f.id} f={f} />
          ))}
      </div>
      <div className="bs-narr" role="status" aria-live="polite" data-testid="bs-line">
        {line}
      </div>
      {shown && (
        <aside className="bs-log" aria-label="Battle log">
          <header>
            <b>Battle log</b>
            <button type="button" onClick={() => setShown(false)} aria-label="Close log">
              ✕
            </button>
          </header>
          <div className="bs-log-body" ref={logRef}>
            {log.length === 0 && <p className="empty">Nothing has happened yet.</p>}
            {log.slice(-30).map((l, i, a) => (
              <p key={i} className={i === a.length - 1 ? 'new' : ''}>
                {l}
              </p>
            ))}
          </div>
        </aside>
      )}
      <footer className="bs-dock" aria-label="Commands" data-ready={ready || undefined}>
        <div className="bs-moves">
          {moveCards.map(({ slot, fc, use }) => {
            const m = fc.move,
              hit = m.cat !== 'status',
              tag = !options.battleHints
                ? ''
                : hit && fc.min >= theirs.hp && theirs.hp > 0
                  ? 'ko'
                  : hit && fc.mul === 'advantage'
                    ? 'up'
                    : hit && fc.mul === 'resisted'
                      ? 'down'
                      : '';
            return (
              <button
                key={slot}
                type="button"
                className={`bs-move ${tag} ${m.signature ? 'sig' : ''}`}
                data-aff={m.aff}
                style={{ ['--aff' as string]: FX_COLOR(m.aff) }}
                disabled={!ready || !use.ok}
                data-testid={`move-${slot}`}
                onClick={() => commit({ t: 'move', slot })}
                onPointerEnter={() => setAim(slot)}
                onPointerLeave={() => setAim(null)}
                onFocus={() => setAim(slot)}
                onBlur={() => setAim(null)}
              >
                <span className="bs-move-gem">
                  <AffIcon a={m.aff} size={26} />
                  <kbd>{slot + 1}</kbd>
                </span>
                <span className="bs-move-b">
                  <b>{m.name}</b>
                  <span className="bs-move-s">
                    {hit ? (
                      <span className="dmg">
                        <b>{fc.min === fc.max ? fc.min : `${fc.min}–${fc.max}`}</b> dmg
                      </span>
                    ) : (
                      <span className="dmg">Support</span>
                    )}
                    <span className="cost">
                      <Icon n="bolt" size={12} />
                      {m.cost}
                    </span>
                  </span>
                </span>
                {tag && <span className="bs-move-tag">{tag === 'ko' ? 'KO' : tag === 'up' ? '▲ Super' : '▼ Weak'}</span>}
                <span className="bs-tip" role="tooltip">
                  <b>
                    {m.name}
                    {m.signature && <em>SIGNATURE</em>}
                  </b>
                  <span>{m.text}</span>
                  <span className="bs-tip-k">
                    {hit ? (m.cat === 'phys' ? 'Strike' : 'Spirit') : 'Support'}
                    {hit && fc.hits > 1 ? ` · ${fc.hits} hits` : ''}
                    {hit ? ` · ${m.acc}% to hit` : ''} · {m.cost} energy
                  </span>
                  {hit && fc.mul !== 'even' && (
                    <span className={`bs-tip-m ${tag === 'down' ? 'down' : 'up'}`}>
                      {fc.mul === 'advantage'
                        ? `${AFF_NAME[m.aff as keyof typeof AFF_NAME]} beats ${AFF_NAME[foeSp.aff]}: half as much damage again.`
                        : `${AFF_NAME[foeSp.aff]} resists ${AFF_NAME[m.aff as keyof typeof AFF_NAME]}: a third less damage.`}
                    </span>
                  )}
                  {!use.ok && <span className="bs-tip-m down">{use.why}</span>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="bs-acts">
          <ActBtn
            icon="shield"
            label="Brace"
            sub="+25"
            disabled={busy || st.phase !== 'choose'}
            onClick={() => commit({ t: 'brace' })}
            data-testid="act-brace"
          />
          <ActBtn icon="swap" label="Switch" disabled={busy || !canSwitch} onClick={() => setMenu('switch')} data-testid="act-switch" />
          <ActBtn icon="bag" label="Bag" disabled={busy || !bagItems.length} onClick={() => setMenu('bag')} data-testid="act-bag" />
          {st.rules.wild && canBind && (
            <ActBtn
              tone="gold"
              icon="seal"
              label="Bind"
              sub={`×${seals.reduce((n, [, c]) => n + c, 0)}`}
              disabled={busy || !seals.length || st.rules.storageFull}
              why={st.rules.storageFull ? 'Your team and storage are full.' : !seals.length ? 'No Bind Seals left.' : undefined}
              onClick={() => setMenu('bind')}
              data-testid="act-bind"
            />
          )}
          {st.rules.wild && st.rules.canFlee && (
            <ActBtn
              icon="run"
              label="Flee"
              sub={`${Math.round(fleeChance(st) * 100)}%`}
              disabled={busy}
              onClick={() => commit({ t: 'flee' })}
              data-testid="act-flee"
            />
          )}
        </div>
      </footer>
      {menu === 'switch' && (
        <Modal
          title={st.phase === 'replace' ? 'Choose your next creature' : 'Switch creature'}
          onClose={st.phase === 'replace' ? undefined : () => setMenu(null)}
          actions={st.phase === 'replace' ? undefined : <Btn onClick={() => setMenu(null)}>Cancel</Btn>}
        >
          <ul className="bs-pick">
            {st.sides[0].fighters.map((f, i) => {
              const down = f.fainted || disp.fainted[0][i],
                cur = i === st.sides[0].active && st.phase !== 'replace';
              return (
                <li key={f.uid}>
                  <button
                    type="button"
                    disabled={down || cur}
                    data-pad-default={!down && !cur ? true : undefined}
                    onClick={() => (st.phase === 'replace' ? replace(i) : commit({ t: 'switch', to: i }))}
                    data-testid={`pick-${i}`}
                  >
                    <CreatureImg id={f.species} className="mini" />
                    <span>
                      <b>{f.nick}</b>
                      <small>
                        Lv {f.level} · <AffChip a={SPECIES_BY_ID[f.species].aff} />
                        {options.battleHints && BEATS[SPECIES_BY_ID[f.species].aff] === foeSp.aff && (
                          <em className="bs-mt up">▲ Strong here</em>
                        )}
                        {options.battleHints && BEATS[foeSp.aff] === SPECIES_BY_ID[f.species].aff && (
                          <em className="bs-mt down">▼ Weak here</em>
                        )}
                      </small>
                      <Bar value={disp.hp[0][i] ?? f.hp} max={f.max.hp} kind="hp" />
                    </span>
                    <em>{down ? 'Fainted' : cur ? 'In battle' : `${disp.hp[0][i] ?? f.hp}/${f.max.hp}`}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        </Modal>
      )}
      {menu === 'bag' && (
        <Modal
          title={bagItem ? `Use ${ITEM[bagItem].name} on…` : 'Bag'}
          onClose={() => {
            setMenu(null);
            setBagItem(null);
          }}
          actions={
            <Btn
              onClick={() => {
                if (bagItem) setBagItem(null);
                else setMenu(null);
              }}
            >
              {bagItem ? 'Back' : 'Close'}
            </Btn>
          }
        >
          {!bagItem ? (
            <ul className="bs-pick">
              {bagItems.map(([k, n]) => (
                <li key={k}>
                  <button type="button" onClick={() => setBagItem(k)} data-pad-default={true} data-testid={`bag-${k}`}>
                    <img className="bs-pick-ico" src={bArt(`ui/item_${k}.webp`)} alt="" draggable={false} />
                    <span>
                      <b>{ITEM[k].name}</b>
                      <small>{ITEM[k].text}</small>
                    </span>
                    <em>×{n}</em>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="bs-pick">
              {legal
                .filter(c => c.t === 'item' && c.item === bagItem)
                .map(c => {
                  const i = (c as Extract<Command, { t: 'item' }>).target,
                    f = st.sides[0].fighters[i];
                  return (
                    <li key={i}>
                      <button type="button" onClick={() => commit({ t: 'item', item: bagItem, target: i })} data-testid={`bag-target-${i}`}>
                        <CreatureImg id={f.species} className="mini" />
                        <span>
                          <b>{f.nick}</b>
                          <Bar value={disp.hp[0][i] ?? f.hp} max={f.max.hp} kind="hp" />
                        </span>
                        <em>{f.fainted ? 'Fainted' : `${f.hp}/${f.max.hp}`}</em>
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}
        </Modal>
      )}
      {menu === 'bind' && (
        <Modal
          title="Resonance Binding"
          variant="bind"
          onClose={() => setMenu(null)}
          actions={<Btn onClick={() => setMenu(null)}>Cancel</Btn>}
        >
          <p className="bs-note">The lower its health and the weaker its state, the easier it resonates. Rare creatures resist.</p>
          <ul className="bs-pick">
            {seals
              .flatMap(([k, n]) => (k === 'seal_aff' ? [foeSp.aff] : [undefined]).map(a => ({ k, n, a })))
              .map(({ k, n, a }) => {
                const p = bindChance(foe, st.rules.rarity, k, a);
                return (
                  <li key={`${k}${a ?? ''}`}>
                    <button
                      type="button"
                      onClick={() => commit({ t: 'bind', seal: k, aff: a })}
                      data-pad-default={true}
                      data-testid={`seal-${k}${a ? '-' + a : ''}`}
                    >
                      <img className="bs-pick-ico" src={bArt(`ui/item_${k}.webp`)} alt="" draggable={false} />
                      <span>
                        <b>
                          {ITEM[k].name}
                          {a ? ` · ${AFF_NAME[a]}` : ''}
                        </b>
                        <small>{a ? `Attuned to ${AFF_NAME[a]}: +15%.` : ITEM[k].text}</small>
                      </span>
                      <em className="chance" style={{ ['--p' as string]: Math.round(p * 100) }}>
                        {Math.round(p * 100)}%
                      </em>
                      <em>×{n}</em>
                    </button>
                  </li>
                );
              })}
          </ul>
        </Modal>
      )}
    </main>
  );
}

/** One creature's plate, set beside it: element gem, name, level, health (with what the aimed technique would take), statuses, and for the player energy with the aimed cost. */
function Plate({
  side,
  name,
  level,
  aff,
  hp,
  max,
  sts,
  ward,
  team,
  energy,
  cost = 0,
  hit,
}: {
  side: 0 | 1;
  name: string;
  level: number;
  aff: keyof typeof AFF_COLOR;
  hp: number;
  max: number;
  sts: StatusId[];
  ward: boolean;
  team: { i: number; down: boolean; active: boolean }[];
  energy?: number;
  cost?: number;
  hit?: [number, number];
}) {
  const left = Math.max(0, hp),
    pc = (n: number) => `${(Math.max(0, n) / max) * 100}%`;
  return (
    <div
      className={`bs-plate ${side ? 'foe' : 'me'} ${left > 0 && left <= max * 0.2 ? 'low' : ''}`}
      style={{ ['--aff' as string]: AFF_COLOR[aff] }}
      data-testid={side ? 'foe-plate' : 'me-plate'}
    >
      <span className="bs-plate-gem" title={AFF_NAME[aff]}>
        <AffIcon a={aff} size={24} />
      </span>
      <div className="bs-plate-top">
        <b>{name}</b>
        <span className="lv">Lv {level}</span>
        <span className="hp">
          <Num value={left} />/{max}
        </span>
      </div>
      <Bar value={hp} max={max} kind="hp" label={side ? 'Opponent health' : 'Your health'}>
        {hit && <s className={hit[0] >= left ? 'ko' : ''} style={{ left: pc(left - hit[1]), width: pc(Math.min(left, hit[1])) }} />}
      </Bar>
      {energy !== undefined && (
        <div className="bs-energy">
          <AffIcon a="storm" size={13} title="Energy" />
          <Bar value={energy} max={100} kind="energy" label="Energy">
            {cost > 0 && <s style={{ left: `${energy - cost}%`, width: `${cost}%` }} />}
          </Bar>
          <b>{energy}</b>
        </div>
      )}
      <div className="bs-plate-foot">
        {team.length > 1 && (
          <span className="bs-pips" aria-label={side ? 'Opponent team' : 'Your team'}>
            {team.map(r => (
              <i key={r.i} className={r.down ? 'down' : r.active ? 'on' : ''} />
            ))}
          </span>
        )}
        <span className="bs-sts">
          {sts.map(s => (
            <i key={s} title={`${STATUS_LABEL[s].name}: ${STATUS_LABEL[s].text}`}>
              {STATUS_LABEL[s].glyph} {STATUS_LABEL[s].name}
            </i>
          ))}
          {ward && !sts.includes('ward') && <i title="Ward">🛡 Ward</i>}
        </span>
      </div>
    </div>
  );
}
const dirs = Array.from({ length: 12 }, (_, i) => i);
function FxView({ f }: { f: Fx }) {
  const c = FX_COLOR(f.aff),
    base = { left: f.x, top: f.y, ['--c' as string]: c } as React.CSSProperties;
  if (f.kind === 'fam')
    return <FamFx kind={f.fam!} aff={f.aff} status={f.status} x={f.x} y={f.y} x2={f.x2 ?? f.x} y2={f.y2 ?? f.y} c={c} u={f.u ?? 1} />;
  if (f.kind === 'sig') return <SigFx id={f.move!} x={f.x} y={f.y} x2={f.x2 ?? f.x} y2={f.y2 ?? f.y} c={c} u={f.u ?? 1} />;
  if (f.kind === 'proj')
    return (
      <div
        className={`fx-proj a-${f.aff}`}
        style={{ ...base, ['--dx' as string]: `${(f.x2 ?? f.x) - f.x}px`, ['--dy' as string]: `${(f.y2 ?? f.y) - f.y}px` }}
      >
        <i />
        <b />
      </div>
    );
  if (f.kind === 'slash')
    return (
      <div className={`fx-slash ${f.big ? 'big' : ''}`} style={base}>
        <i />
        <i />
        <i />
      </div>
    );
  if (f.kind === 'impact')
    return (
      <div className={`fx-impact a-${f.aff} ${f.big ? 'big' : ''}`} style={base}>
        <span className="ring" />
        <span className="core" />
        {dirs.map(i => (
          <i key={i} style={{ ['--a' as string]: `${i * 30 + (i % 2) * 11}deg`, ['--r' as string]: `${5 + (i % 3) * 2}em` }} />
        ))}
      </div>
    );
  if (f.kind === 'aura')
    return (
      <div className="fx-aura" style={base}>
        <span />
        <span />
        <span />
        {dirs.slice(0, 8).map(i => (
          <i key={i} style={{ ['--x' as string]: `${(i - 4) * 0.9}em`, ['--d' as string]: `${i * 0.08}s` }} />
        ))}
      </div>
    );
  if (f.kind === 'heal')
    return (
      <div className="fx-heal" style={base}>
        {dirs.slice(0, 10).map(i => (
          <i key={i} style={{ ['--x' as string]: `${(i - 5) * 0.8}em`, ['--d' as string]: `${(i % 5) * 0.1}s` }} />
        ))}
        <span />
      </div>
    );
  if (f.kind === 'sign')
    return (
      <div className={`fx-sign a-${f.aff} ${f.big ? 'big' : ''}`} style={base}>
        {dirs.slice(0, 7).map(i => (
          <i key={i} style={{ ['--i' as string]: i, ['--a' as string]: `${i * 51 - 150}deg`, ['--d' as string]: `${i * 0.045}s` }} />
        ))}
        <span />
      </div>
    );
  if (f.kind === 'bloom') return <div className="fx-bloom" style={base} />;
  if (f.kind === 'gather')
    return (
      <div className={`fx-gather a-${f.aff}`} style={base}>
        {dirs.slice(0, 8).map(i => (
          <i key={i} style={{ ['--a' as string]: `${i * 45}deg`, ['--d' as string]: `${(i % 4) * 0.07}s` }} />
        ))}
      </div>
    );
  if (f.kind === 'throw')
    return (
      <div
        className="fx-throw"
        style={{ ...base, ['--dx' as string]: `${(f.x2 ?? f.x) - f.x}px`, ['--dy' as string]: `${(f.y2 ?? f.y) - f.y}px` }}
      >
        <b>
          <i />
        </b>
      </div>
    );
  if (f.kind === 'bindhold')
    return (
      <div className="fx-bindhold" style={base}>
        <span />
        <span />
        <span />
        {dirs.slice(0, 8).map(i => (
          <i key={i} style={{ ['--a' as string]: `${i * 45}deg` }} />
        ))}
      </div>
    );
  if (f.kind === 'shatter')
    return (
      <div className="fx-shatter" style={base}>
        {dirs.map(i => (
          <i
            key={i}
            style={{
              ['--a' as string]: `${i * 30 + (i % 3) * 9}deg`,
              ['--r' as string]: `${6 + (i % 4) * 1.6}em`,
              ['--s' as string]: `${(i % 5) * 40 - 80}deg`,
            }}
          />
        ))}
      </div>
    );
  return (
    <div className={`fx-seal ${f.ok ? 'ok' : 'no'}`} style={base}>
      <span />
      <span />
      <i />
    </div>
  );
}
