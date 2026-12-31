/** Building the fighters of a battle and reading their numbers. */
import type {
  BattleState,
  Actor,
  HeroDef,
  FormDef,
  EventBody,
  BattleEvent,
  StatusDef,
  StatusInst,
  Stats,
  Scale,
  FieldId,
  EncounterSize,
} from './types';
import { HEROES, STATUSES, OVERDRIVE, ENEMIES, ENCOUNTERS } from '../content/index';
import { nextRng } from '../../core/random';
import { RULES } from './rules';

export const CAP_EVENTS = 900;
export const actorOf = (s: BattleState, id: string): Actor => {
  const a = s.actors.find(x => x.id === id);
  if (!a) throw new Error(`unknown actor ${id}`);
  return a;
};
export const heroDef = (a: Actor): HeroDef => HEROES[a.defId];
export const formDef = (a: Actor): FormDef | null => (a.side === 'hero' ? (heroDef(a).forms[a.form] ?? null) : null);
export const alive = (s: BattleState, side: 'hero' | 'enemy') =>
  s.actors.filter(a => a.side === side && !a.ko).sort((x, y) => x.slot - y.slot);
export const opposing = (s: BattleState, a: Actor) => alive(s, a.side === 'hero' ? 'enemy' : 'hero');
export function emit(s: BattleState, body: EventBody) {
  s.events.push({ seq: s.evSeq++, tick: s.tick, ...body } as BattleEvent);
  if (s.events.length > CAP_EVENTS) s.events.splice(0, s.events.length - CAP_EVENTS);
}
export function rand(s: BattleState): number {
  const [v, n] = nextRng(s.rng);
  s.rng = n;
  return v;
}
export const statusMul = (a: Actor, key: 'spdMul' | 'dmgMul' | 'basicMul' | 'takenMul' | 'techTaken'): number =>
  a.statuses.reduce((m, st) => m * (STATUSES[st.id][key] ?? 1), 1);
export const statusWith = <K extends keyof StatusDef>(a: Actor, key: K): StatusInst | undefined =>
  a.statuses.find(st => STATUSES[st.id][key] !== undefined);
export const effSpd = (a: Actor): number => Math.max(1, a.stats.spd * (formDef(a)?.spd ?? 1) * statusMul(a, 'spdMul'));
export const overdriveOf = (a: Actor) => (a.side === 'hero' && a.odLeft > 0 ? (OVERDRIVE[a.defId]?.[a.form] ?? null) : null);
export const critChance = (a: Actor): number => Math.min(1, a.stats.crit + (formDef(a)?.crit ?? 0) + (overdriveOf(a)?.crit ?? 0));
export const delayTo = (a: Actor, delay: number): number => Math.max(1, Math.ceil((RULES.tickBase * delay) / effSpd(a)));
export const clampRes = (v: number, max: number) => Math.max(0, Math.min(max, v));
export const statOf = (a: Actor, k: 'atk' | 'pow') => (k === 'atk' ? a.stats.atk : a.stats.pow);
export const marked = (a: Actor) => a.statuses.some(st => STATUSES[st.id].kind === 'mark');
export const stacksOf = (a: Actor, id: string) => a.statuses.find(x => x.id === id)?.stacks ?? 0;
/** A hero as progression brings them into battle. Absent: the level 1 practice reference with every form and art open. */
export interface HeroSetup {
  level: number;
  maxHp: number;
  hp: number;
  stats: Stats;
  forms: number[];
  perks: string[];
  arts: boolean;
}
export interface BattleOptions {
  training?: boolean /** 1 to 3 distinct hero ids; the formation order follows their rank */;
  party?: string[];
  heroes?: Record<string, HeroSetup>;
  scale?: Scale;
  supplies?: Record<string, number>;
  /** a condition of the ground; an encounter may bring its own */ field?: FieldId;
}
/** Distinct known heroes, at most three, ordered front to back. */
export function normalizeParty(party?: string[]): string[] {
  const ids = [...new Set(party ?? [])].filter(id => typeof id === 'string' && Object.hasOwn(HEROES, id)).slice(0, 3); // own keys only: '__proto__' / 'constructor' are not heroes
  return (ids.length ? ids : ['kai']).sort((x, y) => HEROES[x].rank - HEROES[y].rank);
}
/** A foe with its encounter scaling; `n` labels duplicates A, B, C. */
export function mkFoe(actors: Actor[], id: string, size: EncounterSize, n: number, k: Scale): Actor {
  const d = ENEMIES[id],
    slot = actors.filter(a => a.side === 'enemy').length;
  const stats: Stats = {
    ...d.stats,
    atk: Math.round(d.stats.atk * size.atk * k.atk),
    pow: Math.round(d.stats.pow * size.atk * k.atk),
    def: Math.round(d.stats.def * k.def),
    spd: Math.round(d.stats.spd * size.spd * k.spd),
  };
  return mkActor(
    `e${slot}`,
    'enemy',
    slot,
    id,
    n ? `${d.name} ${String.fromCharCode(64 + n)}` : d.name,
    Math.round(d.maxHp * size.hp * k.hp),
    stats,
    d.breakMax ? Math.round(d.breakMax * (1 + (size.hp - 1) * 0.5)) : null,
    0,
  );
}
export const sizeOf = (s: BattleState): EncounterSize =>
  ENCOUNTERS[s.encounter].sizes[Math.max(0, s.actors.filter(a => a.side === 'hero').length - 1)];
export function mkActor(
  id: string,
  side: 'hero' | 'enemy',
  slot: number,
  defId: string,
  name: string,
  maxHp: number,
  stats: Stats,
  breakMax: number | null,
  drive: number,
): Actor {
  const a: Actor = {
    id,
    side,
    slot,
    defId,
    name,
    maxHp,
    hp: maxHp,
    stats: { ...stats },
    energy: side === 'hero' ? RULES.startEnergy : 0,
    drive,
    od: 0,
    shield: 0,
    nextAct: 0,
    ko: false,
    statuses: [],
    cooldowns: {},
    form: 0,
    formLeft: 0,
    guard: false,
    intent: null,
    brk: breakMax ? { max: breakMax, cur: breakMax, exposed: false, exposeTurns: 0, resist: 0 } : null,
    phase: 0,
    stagger: false,
    focus: null,
    odLeft: 0,
    famCd: 0,
    level: 1,
    forms: [0],
    perks: [],
    ult: 0,
    arts: false,
    partOf: null,
    summoned: false,
    queued: null,
    spent: [],
    acted: 0,
  };
  a.nextAct = Math.ceil(RULES.tickBase / effSpd(a));
  return a;
}
