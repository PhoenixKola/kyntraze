/** Units, events and timings every part of the auto-battle uses. */
import type { Rng } from '../rng';
import type { Mods } from '../../content/mods';
import type { UnitDef, Status } from '../../content/units';

export const CAP_TICKS = 600;
export const RULES_VERSION = 'cv-0.4';
export interface BattleSpec {
  uid: number;
  def: string;
  rank: 1 | 2 | 3;
  side: 0 | 1;
  cell: number;
  mods?: Partial<Mods>;
}
export type EvKind =
  | 'spawn'
  | 'move'
  | 'attack'
  | 'hit'
  | 'miss'
  | 'cast'
  | 'heal'
  | 'shield'
  | 'stun'
  | 'interrupt'
  | 'death'
  | 'end'
  | 'dash'
  | 'knock'
  | 'status'
  | 'zone'
  | 'summon'
  | 'expire'
  | 'energy'
  | 'form'
  | 'charge'
  | 'merge'
  | 'reform';
export interface BEvent {
  seq: number;
  tick: number;
  kind: EvKind;
  actor: number;
  target: number;
  from: number;
  to: number;
  cell: number;
  amount: number;
  absorbed: number;
  hp: number;
  energy: number;
  ability: string;
  dur: number;
}
/** fixtures only: real matches use the defaults. `form0` starts a hero in a later form, `res0` and `bond0` start its Resonance and Bond, `forms: false` turns the whole system off */
export interface BattleOpts {
  forms?: boolean;
  form0?: Record<number, number>;
  res0?: Record<number, number>;
  bond0?: Record<number, number>;
}
export interface Tally {
  dealt: number;
  taken: number;
  healed: number;
  kills: number;
  casts: number;
}
export interface BattleResult {
  winner: 0 | 1 | null;
  reason: 'wipe' | 'cap' | 'draw';
  ticks: number;
  survivors: number[];
  events: BEvent[];
  hash: number;
  tally: Record<number, Tally>;
  hpLeft: [number, number];
  hpStart: [number, number];
  stalls: number;
}
export interface U {
  idx: number;
  uid: number;
  d: UnitDef;
  rank: 1 | 2 | 3;
  side: 0 | 1;
  cell: number;
  dest: number;
  max: number;
  hp: number;
  atk: number;
  armor: number;
  resist: number;
  m: Mods;
  shield: number;
  shieldT: number;
  energy: number;
  alive: boolean;
  phase: 'idle' | 'move' | 'windup' | 'cast' | 'recover' | 'transform';
  t: number;
  tgt: number;
  castTgt: number;
  ps: number;
  stun: number;
  immStun: number;
  root: number;
  immRoot: number;
  slow: number;
  slowPct: number;
  expose: number;
  exposePct: number;
  mark: [number, number];
  real: boolean;
  owner: number;
  ttl: number;
  /** a young one that outlives the unit it came from */ orphan: boolean;
  lastUsed: boolean;
  /** B58 forms: base unit, current form def, hero id, stage, Resonance, hp/atk before the form multiplier, mods before the form, partner index, Bond (hero side), merged flag, Overdrive end tick, reform request tick, brand fuse */
  base: UnitDef;
  fdef: UnitDef;
  hero: string | null;
  form: number;
  res: number;
  hp0: number;
  atk0: number;
  m0: Mods;
  pair: number;
  bond: number;
  merged: boolean;
  fused: boolean;
  od: number;
  pend: number;
  dirty: boolean;
  brandT: number;
  brandSrc: number;
  brandRaw: number;
}
export interface Zone {
  owner: number;
  side: 0 | 1;
  cell: number;
  radius: number;
  left: number;
  next: number;
  gap: number;
  raw: number;
  status?: Status;
  type: UnitDef['type'];
  ability: string;
}
/** from SURGE_FROM every blow hits harder (+SURGE_PER_100 per 100 ticks) so stalemates between tanks and healers always resolve */
export const SURGE_FROM = 300;
export const SURGE_PER_100 = 0.7;
export const BRAND_TICKS = 30;
export const STUN_IMM = 20;
export const SHIELD_LIFE = 160;
export const MARK_TICKS = 120;
export const MARK_CAP = 2;
export const BLOCK_WAIT = 4;
export const SUMMON_UID = 100000;
export const minTicks = (x: number) => Math.max(2, Math.round(x));
/** the one mutable state of a running battle */
export interface Battlefield {
  /** heroes may change form and fuse */
  forms: boolean;
  rng: Rng;
  events: BEvent[];
  tally: Record<number, Tally>;
  lastHit: Map<number, number>;
  zones: Zone[];
  /** times a unit found no way forward */
  stalls: number;
  summonSeq: number;
  units: U[];
  /** unit index per cell, -1 when free */
  occ: Int16Array;
  markPct: [number, number];
  tick: number;
}
