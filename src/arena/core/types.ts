/** Fracture Arena rules layer: plain data and constants only. No DOM, Phaser or clocks. Field units are logical (1600 x 900). */
import { idsFor, type ModeCharacterId } from '../../characters/catalog';
import type { SpecialRule } from './special';
export const RULES_VERSION = 6;
export const TICK_RATE = 60,
  DT = 1 / TICK_RATE;
/** Pointer aim encodes the cursor distance in the aim vector length (1 = this many field units or more). */
export const AIM_RANGE = 360;
export const FIELD = { w: 1600, h: 900, goalW: 210, goalD: 90, post: 14, corner: 84 } as const;
export const GOAL_TOP = (FIELD.h - FIELD.goalW) / 2,
  GOAL_BOT = GOAL_TOP + FIELD.goalW;
export const CORE_R = 20,
  PLAYER_R = 28,
  CORE_MAX = 1800,
  PLAYER_MASS = 7;
export type Team = 0 | 1;
/** the sport roster comes from the canonical catalog (characters that declare the athlete role); kits stay in content/kits.ts */
export type HeroId = ModeCharacterId<'arena'>;
export const HERO_IDS: HeroId[] = [...idsFor('arena')];
/** Room seat policy: seat n is first offered the nth roster hero, wrapping over the whole roster (before the closeout this wrapped at a fixed 4, so a fifth seat was offered Kai instead of Astra); a taken hero falls through to the first free one, and players still pick freely. */
export const defaultSeatHero = (slot: number, roster: readonly HeroId[] = HERO_IDS): HeroId => roster[slot % roster.length];
export type Phase = 'countdown' | 'live' | 'goal' | 'replay' | 'ot_countdown' | 'so_intro' | 'so_live' | 'so_result' | 'ended';
export type ModeId = '3v3' | '2v2' | '1v1' | 'practice';
export const MODE_SIZE: Record<ModeId, number> = { '3v3': 3, '2v2': 2, '1v1': 1, practice: 3 };

/** Edge buttons (consumed once per tick) and held buttons. */
export const PRESS = {
  STRIKE: 1,
  STRIKE_UP: 2,
  PASS: 4,
  DASH: 8,
  A: 16,
  B: 32,
  SIG: 64,
  FORM: 128,
  PING: 256,
  SKIP: 512,
  FLICK: 1024,
} as const;
/** HELP is the player's own aim-help setting: it travels with the input so the server and a replayed match judge the same strike. */
export const HELD = { STRIKE: 1, BOOST: 2, HELP: 4, MAGNET: 8 } as const;
/** every bit an input may carry; the wire and the rules share these */
export const HELD_ALL = 15,
  PRESS_ALL = 2047;
/** Presses that wait a moment when they come too early (TUNE.buffer). */
export const BUFFERED = PRESS.STRIKE | PRESS.PASS | PRESS.DASH | PRESS.A | PRESS.B | PRESS.SIG | PRESS.FORM | PRESS.FLICK;
export const STRIKE_KIND = {
  quick: 0,
  charged: 1,
  pass: 2,
  ability: 4,
  dash: 5,
  ram: 6,
  volley: 7,
  flip: 8,
  spike: 9,
  finisher: 10,
} as const;
/** strikes that deserve the full weight of picture and sound */
export const BIG_KINDS: ReadonlySet<number> = new Set([
  STRIKE_KIND.charged,
  STRIKE_KIND.ability,
  STRIKE_KIND.dash,
  STRIKE_KIND.volley,
  STRIKE_KIND.flip,
  STRIKE_KIND.spike,
  STRIKE_KIND.finisher,
]);
export interface Input {
  mx: number;
  my: number;
  ax: number;
  ay: number;
  held: number;
  press: number;
}
export const NO_INPUT: Input = { mx: 0, my: 0, ax: 0, ay: 0, held: 0, press: 0 };

export type Difficulty = 'initiate' | 'adept' | 'ascendant';
export interface SeatCfg {
  team: Team;
  hero: HeroId;
  name: string;
  human: boolean;
  bot?: Difficulty;
  form?: number;
  resonance?: number;
  idle?: boolean;
}
export interface MatchCfg {
  mode: ModeId;
  seats: SeatCfg[];
  seed: number;
  duration: number;
  overtime: number;
  goalLimit: number;
  cup: boolean;
  practice: boolean;
  arena: string;
  /** practice only: kits free to switch, no clock */ noClock?: boolean;
  fixture?: boolean;
  debugForms?: boolean;
  /** offline quick matches only */ rule?: SpecialRule;
}
export interface ZoneS {
  id: number;
  kind: 'slow' | 'anchor' | 'orbit';
  owner: number;
  team: Team;
  x: number;
  y: number;
  r: number;
  t: number;
}
export interface FieldS {
  id: number;
  kind: 'guard' | 'barrier';
  owner: number;
  team: Team;
  x: number;
  y: number;
  nx: number;
  ny: number;
  half: number;
  t: number;
  wind: number;
  used: boolean;
}
export interface FamS {
  id: number;
  kind: 'wyrm' | 'fox' | 'phoenix' | 'serpent';
  owner: number;
  team: Team;
  t: number;
  wind: number;
  dur: number;
  x: number;
  y: number;
  px: number;
  py: number;
  ex: number;
  ey: number;
  cx: number;
  cy: number;
  dx: number;
  dy: number;
  speed: number;
  width: number;
  used: boolean;
  variant: number;
}
export interface PlayerS {
  idx: number;
  team: Team;
  hero: HeroId;
  name: string;
  human: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
  ax: number;
  ay: number;
  energy: number;
  boosting: boolean;
  lowEnergy: boolean;
  regenDelay: number;
  strikeCd: number;
  windT: number;
  windKind: number;
  contactT: number;
  contactHit: boolean;
  charge: number;
  charging: boolean;
  heldT: number;
  strikeArc: number;
  strikePower: number;
  strikeAx: number;
  strikeAy: number;
  dashT: number;
  dashCd: number;
  flickCd: number;
  /** ticks the magnet has been on, the ticks left to meet a shot perfectly, and the wait before the next chance */ magT: number;
  magArm: number;
  magCd: number;
  /** quick feet after a fake shot */ fakeT: number;
  /** the dash began with the core at the feet */ dashCarry: boolean;
  /** the finisher of this awakening: 0 none, 1 ready, 2 the next strike */ fin: number;
  dashDx: number;
  dashDy: number;
  recover: number;
  buf: number;
  bufT: number;
  stagger: number;
  staggerImm: number;
  abT: [number, number];
  abCd: [number, number];
  sigCd: number;
  abilT: number;
  abilKind: string;
  abilDx: number;
  abilDy: number;
  abilHit: boolean;
  abilPow: number;
  abilArc: number;
  abilReach: number;
  feintT: number;
  curveT: number;
  curveX: number;
  curveY: number;
  form: number;
  tier: number;
  formT: number;
  formDur: number;
  resonance: number;
  resBudget: number;
  formReady: number;
  touchCd: number;
  pingCd: number;
  lastPing: number;
  inp: Input;
  zoneSlow: number;
  aiRole: number;
  disconnected: boolean;
  away: number;
  active: boolean;
  stats: PlayerStats;
}
export interface PlayerStats {
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  shotsOn: number;
  passes: number;
  touches: number;
  ownGoals: number;
  boostUsed: number;
  abilities: number;
  forms: number;
  strikes: number;
  charged: number;
}
export const newStats = (): PlayerStats => ({
  goals: 0,
  assists: 0,
  saves: 0,
  shots: 0,
  shotsOn: 0,
  passes: 0,
  touches: 0,
  ownGoals: 0,
  boostUsed: 0,
  abilities: 0,
  forms: 0,
  strikes: 0,
  charged: 0,
});
export interface CoreS {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  curve: number;
  curveX: number;
  curveY: number;
  lastX: number;
  lastY: number;
  /** height above the pitch and its speed */ z: number;
  vz: number;
  /** lifts in a row without a landing */ juggle: number;
  /** rivals this lift has already gone over */ over: number[];
  /** the athlete it stays with, or -1 */ holder: number;
  /** the element it carries, whose it is and for how long */ heat: HeroId | '';
  heatT: number;
  heatP: number;
  phased: number;
  /** who has had their lively bounce off a wall, or -1 */ bank: number;
  /** nobody's core after a clash, and when the last one was */ loose: boolean;
  clashAt: number;
  /** it carries a finisher, and how often that has turned at a wall */ fin: boolean;
  homed: number;
}
export interface Pad {
  id: number;
  x: number;
  y: number;
  big: boolean;
  t: number;
}
export interface Touch {
  p: number;
  team: Team;
  tick: number;
  kind: number;
}
export interface PendingShot {
  team: Team;
  player: number;
  tick: number;
}
export interface SoState {
  round: number;
  att: Team;
  attempts: [number[], number[]];
  t: number;
  scored: boolean;
  sudden: boolean;
  done: boolean;
  winner: Team | -1;
}

export type Ev =
  | { id: number; tick: number; t: 'kickoff' }
  | { id: number; tick: number; t: 'countdown'; n: number }
  | { id: number; tick: number; t: 'touch'; p: number; speed: number }
  | { id: number; tick: number; t: 'strike'; p: number; power: number; charged: boolean; kind: number; speed: number }
  | { id: number; tick: number; t: 'whiff'; p: number }
  | { id: number; tick: number; t: 'shot'; p: number; on: boolean }
  | { id: number; tick: number; t: 'save'; p: number }
  | { id: number; tick: number; t: 'pass'; from: number; to: number }
  | {
      id: number;
      tick: number;
      t: 'goal';
      team: Team;
      scorer: number;
      assist: number;
      own: boolean;
      speed: number;
      time: number;
      ot: boolean;
    }
  | { id: number; tick: number; t: 'ability'; p: number; slot: 0 | 1 | 2; kind: string }
  | { id: number; tick: number; t: 'form'; p: number; form: number; on: boolean }
  | { id: number; tick: number; t: 'pad'; p: number; pad: number }
  | { id: number; tick: number; t: 'wall'; x: number; y: number; speed: number }
  | { id: number; tick: number; t: 'dash'; p: number }
  | { id: number; tick: number; t: 'stagger'; p: number }
  | { id: number; tick: number; t: 'flick'; p: number; n: number }
  | { id: number; tick: number; t: 'over'; p: number; over: number }
  | { id: number; tick: number; t: 'tackle'; p: number; on: number }
  | { id: number; tick: number; t: 'parry'; p: number; on: number; speed: number }
  | { id: number; tick: number; t: 'trap'; p: number }
  | { id: number; tick: number; t: 'fake'; p: number }
  | { id: number; tick: number; t: 'bank'; p: number; x: number; y: number }
  | { id: number; tick: number; t: 'wallpass'; p: number }
  | { id: number; tick: number; t: 'clash'; p: number; on: number; x: number; y: number }
  | { id: number; tick: number; t: 'finarm'; p: number }
  | { id: number; tick: number; t: 'finisher'; p: number }
  | { id: number; tick: number; t: 'ping'; p: number; kind: number }
  | { id: number; tick: number; t: 'phase'; phase: Phase }
  | { id: number; tick: number; t: 'end'; winner: Team | -1; reason: string }
  | { id: number; tick: number; t: 'so'; round: number; team: Team; scored: boolean };
export type EvBody = Ev extends infer E ? (E extends Ev ? Omit<E, 'id' | 'tick'> : never) : never;
