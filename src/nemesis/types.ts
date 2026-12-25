/** B67 Fracture Nemesis: the pure vocabulary of a rival encounter. Rivals are ENEMY identities (never HeroId, never in a hero picker). Everything here is plain data; the planner, the state machine and the sim adapter read it. Times are seconds, distances pixels, angles radians. */
export type RivalId = 'vaelor' | 'ilyra' | 'draeven';
export const RIVAL_IDS: readonly RivalId[] = ['vaelor', 'ilyra', 'draeven'];
export type Tier = 'standard' | 'veteran';
export const TIERS: readonly Tier[] = ['standard', 'veteran'];
/** 0 = base body, 1 = the normal transformation (Form I), 2 = the epic transformation (Form II) */
export type Stage = 0 | 1 | 2;
/** what a move is FOR: the planner treats each role differently (defence is capped, an assist needs its companion, an ultimate and a fusion have their own triggers) */
export type Role = 'basic' | 'offense' | 'defense' | 'assist' | 'ultimate' | 'fusion';
/** the player habits a rival can learn from resolved events, and a move's counter-tag */
export type Habit = 'linear' | 'ranged' | 'dash' | 'melee' | 'cast';
export const HABITS: readonly Habit[] = ['linear', 'ranged', 'dash', 'melee', 'cast'];

/** one telegraphed ground threat, placed relative to the rival's origin and its locked aim `a` at the moment its beat fires. It always warns for `delay` seconds before it can hurt (no instant large-area hit). */
export type Spawn =
  | {
      k: 'lane';
      len: number;
      w: number;
      off?: number;
      from?: 'self' | 'target' | 'dest' | 'far';
      active?: number;
      dm?: number;
      tag?: string;
    }
  | { k: 'cone'; r: number; arc: number; off?: number; dm?: number; tag?: string }
  | {
      k: 'circle';
      r: number;
      at: 'self' | 'target' | 'ahead' | 'dest' | 'lead' | 'side';
      d?: number;
      off?: number;
      dm?: number;
      tag?: string /** bounded pull strength (px/s); the sim caps total displacement so an escape always exists */;
      pull?: number;
    }
  | {
      k: 'shots';
      n: number;
      spread: number;
      speed: number;
      radius: number;
      ttl: number;
      off?: number;
      gap?: number;
      dm?: number;
      tag?: string;
    }
  | { k: 'ring'; n: number; speed: number; radius: number; ttl: number; gaps: number; dm?: number; off?: number; tag?: string };
/** `at` = seconds after the move starts when the warning appears; the threat resolves at `at + delay` */
export interface Beat {
  at: number;
  delay: number;
  spawns: Spawn[];
}
/** the rival itself travels (a dash, a step or a blink) between `at` and `at + dur`, along the aim locked when the move began, never through a wall */
export interface Root {
  kind: 'dash' | 'step' | 'blink' | 'back';
  at: number;
  dur: number;
  dist: number /** angle from the locked aim (a blink may land beside or behind the target) */;
  off?: number;
}
/** a braced or shielded stance: damage taken inside it is scaled by `keep`; a hit of the right kind may release a counter beat */
export interface Stance {
  at: number;
  dur: number;
  keep: number;
  vs: 'melee' | 'proj' | 'any';
  counter?: Beat;
  once?: boolean /** half-angle (rad) of the guarded front; a hit from outside it (a flank) is not reduced */;
  arc?: number;
}
export interface MoveCore {
  /** valid distance band for the planner (px, rival to target) */ range: readonly [number, number];
  /** seconds from the start to the first danger resolving, to the last, and the recovery that follows */ windup: number;
  active: number;
  recover: number;
  cd: number /** base damage of one hit (before arena / co-op scaling) */;
  dmg: number /** hard cap on hits a single fighter can take from one cast */;
  cap: number;
  beats: readonly Beat[];
  root?: Root;
  stance?: Stance;
  /** the rival is open (extra damage, posture break) for this long once recovery starts */ open?: number;
  /** player habits this move answers (the planner may favour it after seeing them) */ counters?: readonly Habit[];
  /** a clash zone: a committed player ultimate that intersects it inside the window resolves ONE clash */ clash?: {
    len: number;
    w: number;
    from: number;
    to: number;
  };
  /** a short subtitle spoken once when the move is chosen (never per hit) */ cue?: string;
}
export interface MoveDef {
  id: string;
  role: Role;
  name: string;
  /** shown in the codex */ tip: string;
  core: MoveCore;
  /** per-stage overrides: meaningful timing, range or geometry changes, not only damage */ f1?: Partial<MoveCore>;
  f2?: Partial<MoveCore>;
  /** stages the move may be used in */ from: Stage;
  /** companion-owned assist: the declared assist is cancelled by enough damage inside its window */ interrupt?: number;
}

export interface Lines {
  first: string;
  rematch: string;
  transform: string;
  epic: string;
  fusion: string;
  defeat: string;
  win: string;
}
export interface Palette {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
}
export interface Companion {
  id: string;
  name: string;
  fusion: string /** assist cadence cap (seconds between declared assists) */;
  cadence: number;
}
export interface AiTuning {
  /** preferred spacing band the rival tries to hold (px) */ band: readonly [number, number];
  /** the response weight each habit adds to the moves that counter it (0..1, capped by ADAPT_CAP) */ habitGain: number;
  /** base weight of every non-special move (missing = 1) */ weight: Readonly<Record<string, number>>;
  speed: number /** extra roam speed multiplier per stage */;
  stageSpeed: readonly [number, number, number];
}
export interface RivalDef {
  id: RivalId;
  name: string;
  title: string;
  epithet: string;
  blurb: string;
  lore: string;
  fantasy: string;
  radius: number;
  scale: number;
  hp: number;
  arenaHome: readonly string[];
  palette: Palette;
  crest: string;
  forms: readonly [string, string, string];
  companion: Companion;
  lines: Lines;
  /** HP fractions at which Form I and Form II begin */ phaseAt: readonly [number, number];
  ai: AiTuning;
  moves: readonly MoveDef[];
  /** the earned fusion: how many committed attacks in Form II before it starts, its length, the opening that follows */ fusion: {
    build: number;
    dur: number;
    open: number;
    moves: readonly string[];
  };
  /** codex tip text per phase */ phaseTips: readonly [string, string, string];
}

/** shared encounter rules (documented to the player on the selection card) */
export const RULES = {
  decisionHz: 6,
  window: 9,
  windowMax: 48,
  adaptCap: 0.8,
  adaptDecay: 0.92,
  /** at most one defensive response inside this many seconds */ defenseGap: 4.5,
  /** how long a chosen target is kept before a fairer one may be taken */ targetLock: 2.2,
  /** damage taken during a phase reveal is carried, never healed; the reveal itself is this long at most */ revealMax: 1.8,
  protectedT: 1.2,
  /** at most this many hostile hazards a single rival owns at once */ ownedCap: 20,
  /** assist cadence floor and the share of max HP that cancels a declared assist */ assistCancel: 0.025,
  /** the clash: how long both sources lock visuals, the recovery that follows, the cooldown before another */ clashT: 0.9,
  clashRecover: 0.8,
} as const;
export const TIER_RULES: Record<
  Tier,
  { delay: number; misjudge: number; recover: number; variety: number; basicBeats: number; label: string; blurb: string }
> = {
  standard: {
    delay: 0.6,
    misjudge: 0.2,
    recover: 1,
    variety: 0.55,
    basicBeats: 0,
    label: 'Standard',
    blurb: 'Reads your habits slowly, hesitates between moves and often repeats itself.',
  },
  veteran: {
    delay: 0.34,
    misjudge: 0.08,
    recover: 0.88,
    variety: 0.85,
    basicBeats: 1,
    label: 'Veteran',
    blurb: 'Decides faster, varies its pressure and tacks an extra cut onto its basic chain. Same health, same damage, same cues.',
  },
};
export const DECISION_DT = 1 / RULES.decisionHz;

/** resolve a move's effective core for a stage: Form I then Form II overrides lay over the base */
export function coreFor(m: MoveDef, stage: Stage): MoveCore {
  return stage >= 2 && m.f2 ? { ...m.core, ...m.f1, ...m.f2 } : stage >= 1 && m.f1 ? { ...m.core, ...m.f1 } : m.core;
}
