import type { Vec, AbilityEvent } from './abilityEvents';
import { makeRunState, type RunState } from './RunConfig';
import { type UpgradeId, type Mods, baseMods } from '../content/upgrades';
import type { EnemyKind } from '../content/enemies';
import type { ArenaId } from '../content/arenas';
import type { HeroId } from '../content/heroes';
import type { HeroAct } from '../content/heroKits';
import { CLASSIC_PLAN, type RunPlan } from '../b22/plan';
import { type B22State, makeB22 } from '../b22/state';
import type { Party } from './CoopSystem';
import type { LfState } from '../b31/fractures';
import type { OdyState } from '../odyssey/types';
/** 'odyssey' = a Fracture Odyssey non-combat stage (exit prompt, sanctuary, route vote, transfer): the world is frozen exactly like a pause, but the journey state machine is live. */
export type RunPhase = 'running' | 'paused' | 'upgrade' | 'dead' | 'victory' | 'extract' | 'odyssey';
/** A one-shot run milestone message (finale warning); the HUD shows it for a few seconds. */
export interface Announce {
  id: string;
  text: string;
  sub: string;
  at: number;
}
export interface InputState extends Vec {
  dash: boolean;
  q: boolean;
  f: boolean;
  beam?: boolean;
  sphere?: boolean;
  /** B13: E / F held (Silver Rift charge, form selector); aimX/aimY = a unit world direction from the pointer or the right stick, present only while that aim source is active */ beamHeld?: boolean;
  fHeld?: boolean;
  /** Kai signature technique (hold = charge, release = strike), Primal Overdrive press, and a focus-loss abort that cancels a charge instead of releasing it */ sig?: boolean;
  sigHeld?: boolean;
  od?: boolean;
  sigAbort?: boolean;
  /** dash key / button held (Skybreaker flight) */ flyHeld?: boolean /** Ctrl / pad BACK press: toggles flight on / off (one-shot) */;
  flyToggle?: boolean;
  aimX?: number;
  aimY?: number;
  aimSrc?: 'pointer' | 'stick';
  /** world distance from Kai to the pointer (pointer aim only) */ aimDist?: number /** form selector (sim is frozen while it is open): 1-based card index, step -1/+1, confirm, cancel */;
  selPick?: number;
  selMove?: number;
  selConfirm?: boolean;
  selCancel?: boolean;
}
export interface Fighter extends Vec {
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  attackDamage: number;
  attackPeriod: number;
  attackRange: number;
  attackClock: number;
  targets: number;
  pickupRadius: number;
  dashRemaining: number;
  dashCooldown: number;
  /** a dash pressed while a cast is running waits this long (s) for the cast to finish instead of cancelling it */ dashBuf?: number;
  /** Kai: signature technique cooldown (shared by all forms), Primal Overdrive meter 0..100 and seconds left */ sigCd: number;
  odMeter: number;
  odT: number;
  /** Skybreaker flight: elevation 0..1, seconds airborne (0 = grounded), seconds dash has been held, landing cooldown */ air: number;
  flyT: number;
  flyHold: number;
  /** flight toggled on (Ctrl / pad BACK); ends when it is toggled off, runs out, or cannot start */ flyOn: boolean;
  flyCd: number;
  /** dash charges spent (Kai Form II/III and Vex Form II hold extra charges that recharge one by one) */ dashUsed: number;
  dashDx: number;
  dashDy: number;
  invulnerable: number;
  qCooldown: number;
  beamCooldown: number;
  sphereCooldown: number;
  aimX: number;
  aimY: number;
  qDamage: number;
  qRadius: number;
  drive: number;
  form: FormId;
  formCooldown: number;
  dragonCooldown: number;
  cometCooldown: number;
  riftCooldown: number;
  reversalCooldown: number;
  evadeCooldown: number;
  /** glide velocity (Form III) */ vx: number;
  vy: number;
  xp: number;
  nextXp: number;
  level: number;
}
export type EnemyMode = 'move' | 'windup' | 'strike' | 'recover' | 'intro' | 'phase' | 'blink';
/** B22: scratch numbers a new enemy / boss behaviour keeps on the enemy itself (all authoritative, all serialisable). */
export type Ex = Record<string, number>;
/** Boss-only state: the attack currently running, which phase, a step counter inside multi-part attacks, and flags the damage rules read. */
export interface BossAi {
  phase: 1 | 2 | 3;
  pat: number;
  atk: string;
  step: number;
  t: number;
  acc: number;
  exposed: boolean;
  invuln: boolean;
  side: 1 | -1;
  destX: number;
  destY: number;
  gap: number;
  push: number;
}
export interface Enemy extends Vec {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  damage: number;
  touchCooldown: number;
  /** attack state machine: the attack timeline is simulated, the renderer only reads it */
  mode: EnemyMode;
  modeT: number;
  attackCd: number;
  aimX: number;
  aimY: number;
  stagger: number;
  spawnedAt: number;
  ai?: BossAi;
  blockT?: number;
  /** seconds left on a terrain route around a prop, and on a bolt caster's walk to a clear line of fire (ordinary foes; server-side only) */ navT?: number;
  lineT?: number;
  /** B69: a foe held in the air by a Mastery launch (ordinary foes only) and its relaunch immunity tick */ lift?: {
    t0: number;
    x: number;
    y: number;
    land: number;
    air: boolean;
  };
  liftImm?: number;
  /** B22: the plan step this boss belongs to, behaviour scratch, and (multi-part bosses) which boss it is a part of and its role */ stepId?: string;
  ex?: Ex;
  echo?: { at: number; x: number; y: number; ang: number; kind: string }[];
  part?: { of: number; role: string };
}
export interface EnemyShot extends Vec {
  id: number;
  vx: number;
  vy: number;
  ttl: number;
  damage: number;
  radius: number;
  kind?: 'bolt' | 'orb' | 'prism' | 'shard' | 'time' | 'reflect' | 'lance';
  /** already counted as a close call */ grazed?: boolean;
  dodged?: boolean /** B22: local time factor from a Chronophage well (1 = normal); the shot really moves at speed x k */;
  k?: number;
  owner?: number;
}
/** A timed ground area: warns for `delay` seconds, then resolves once against Kai's feet. circle/cone hurt; sigil is a marker only. Centre is a ground point. */
export interface Hazard extends Vec {
  id: number;
  shape: 'circle' | 'cone' | 'sigil' | 'rect' | 'lane';
  r: number;
  w?: number;
  h?: number;
  active?: number;
  activeLeft?: number;
  ang: number;
  arc: number;
  delay: number;
  total: number;
  damage: number;
  owner: number;
  tag: string;
  fired: boolean;
  ttl: number;
  lane?: number;
  /** B22: pull strength (well), pulled distance so far, hp (destructible), a 0..1 phase offset for repeats */ pull?: number;
  pulled?: number;
  echo?: boolean;
  slow?: number;
  dodged?: boolean;
}
export type EnemyEventKind =
  | 'nemesis'
  | 'enemy_telegraph'
  | 'enemy_strike'
  | 'enemy_shot'
  | 'enemy_shot_hit'
  | 'enemy_death'
  | 'enemy_slam'
  | 'enemy_phase'
  | 'enemy_intro'
  | 'enemy_block'
  | 'enemy_hurt'
  | 'hazard_fire'
  | 'hazard_warn'
  | 'boss_defeated';
export interface EnemyEvent extends Vec {
  id: number;
  kind: EnemyEventKind;
  enemy: EnemyKind;
  enemyId: number;
  dirX: number;
  dirY: number;
  tag?: string;
}
/** tier picks the crystal art: 0 shard, 1 gem, 2 large gem (elites), 3 boss core. */
export interface Pickup extends Vec {
  id: number;
  xp: number;
  age: number;
  tier?: 0 | 1 | 2 | 3;
  /** called in by a streak mark: flies to the nearest fighter from any distance */ pull?: boolean;
}
export interface Impact extends Vec {
  id: number;
  kind: 'shot' | 'pulse' | 'hit' | 'hurt' | 'block' | 'revive' | 'xp' | 'dash' | 'form';
  ttl: number;
  life: number;
  targetX?: number;
  targetY?: number;
  /** a melee auto-attack: drives the punch pose but draws no bolt */ skip?: boolean;
  /** B15 presentation semantics: 'hit' = an enemy took damage, 'block' = a shield absorbed it, 'hurt' = Kai lost HP. `boss`/`heavy` pick the weight class; `elite` marks shield-bearers. */ boss?: boolean;
  heavy?: boolean;
  kill?: boolean;
  /** damage dealt by a 'hit' / 'block' (rounded, after reductions) and the enemy it landed on, for the floating numbers and health bars */ dmg?: number;
  eid?: number;
}
export type AbilityKind =
  'signature' | 'beam' | 'sphere' | 'dragon' | 'comet' | 'rift' | 'reversal' | 'scatter' | 'meteor' | 'flare' | 'crucible';
/** an ordered authored stage: 0 is the base, 1..n the hero's transformations (no fixed ceiling; Kai has 3, the other shipped heroes 1-2) */
export type FormId = number;
/** B12 Form II reveal: the sim is frozen while this exists. `from` = the form Kai had when it started. */
export interface Cinema {
  t: number;
  dur: number;
  breakAt: number;
  commitAt: number;
  first: boolean;
  from: FormId /** the form this reveal ends in (2 Cometheart, 3 Stillfire Apex) */;
  to: number;
  broke: boolean;
  committed: boolean;
}
/** Kai is locked into a signature ability. form and aim are snapshotted at the cast so a mid-cast form expiry cannot change damage. */
export type Face = 'south' | 'north' | 'east' | 'west';
export interface Cast {
  id: number;
  kind: AbilityKind;
  face: Face;
  t: number;
  dirX: number;
  dirY: number;
  form: FormId;
  released: boolean;
  pulses: number;
  len: number;
  tx: number;
  ty: number;
  /** Dragonfang: where the lunge started and the enemy ids already bitten */ sx: number;
  sy: number;
  hits: number[];
  /** total seconds of this cast (Cometbreaker's length depends on the Nova echo build) */ dur: number;
  /** B13 Silver Rift: charge seconds, tier 0-2 and the blink taken at release; Instinct Reversal: target ids, hop index, finishing-flash points */ charge?: number;
  tier?: number;
  rt?: number;
  blink?: { x0: number; y0: number; x1: number; y1: number } | null;
  seq?: number[];
  hop?: number;
  fin?: { x: number; y: number }[];
  /** Silver Rift: the post-hit teleport chain; Instinct Reversal: per-target strike ledger and the next beat time */ chain?: RiftChain;
  led?: Record<number, number>;
  nextAt?: number;
  /** Kai kit casts: world point the effect resolves at */ aimDist?: number;
  /** Fracture Lance: the movement aim seen when the cast began, so a changed heading re-aims the held charge */ ax?: number;
  ay?: number;
}
/** Silver Rift chain: 'main' while the first beam fires, then wait -> fire per follow-up teleport until `left` hits zero. */
export interface RiftChain {
  state: 'main' | 'wait' | 'fire' | 'done';
  left: number;
  hit: boolean;
  nextAt: number;
  hop: number;
  dests: { x: number; y: number }[];
  fireAt: number;
  pulses: number;
  tier: number;
  dx: number;
  dy: number;
  len: number;
  ox: number;
  oy: number;
}
export interface SphereShot {
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  form: FormId;
}
/** Afterglow / Twin Bloom: a queued second burst of Nova Bloom. */
export interface SphereEcho {
  id: number;
  x: number;
  y: number;
  radius: number;
  damage: number;
  form: FormId;
  t: number;
}
export interface Blast {
  id: number;
  x: number;
  y: number;
  radius: number;
  form: FormId;
  ttl: number;
  life: number;
}

/** B19: the live state of one Ren / Sora signature move (the sim's equivalent of Kai's Cast). Times are seconds into the move; `data` carries the move's own plan (targets, hops, orb ids) so a later change of the world cannot reroute it. */
export interface HeroCast {
  id: number;
  act: HeroAct;
  t: number;
  dirX: number;
  dirY: number;
  face: Face;
  form: FormId;
  released: boolean;
  dur: number;
  /** moving punch / cast variant this move started in */ moving: boolean;
  beats: number;
  hop: number;
  hopT: number;
  hops: { x: number; y: number; id: number }[];
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  charge: number;
  tier: number;
  len: number;
  pulses: number;
  hits: number[];
}
/** Sora's player projectiles (auto needles and Volley bolts). */
export interface Bolt {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl: number;
  damage: number;
  radius: number;
  kind:
    | 'needle'
    | 'volley'
    | 'blade'
    | 'feather' /** the foe this needle was aimed at: it keeps steering to it while it lives (so a moving target is not missed) */;
  lock?: number;
  pierce: number;
  hits: number[];
  homing: number;
  form: FormId;
}
/** Zero Horizon orb: orbits Sora, then converges on its assigned point and detonates with all the others. */
export interface Orb {
  id: number;
  a: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  fx: number;
  fy: number;
}
/** B27: a committed Sora field (prison, spears, collapse or the Astral Devastation orb). Plain numbers so it survives the snapshot; `d` is the kind's own data. */
export interface SoraField {
  id: number;
  k: 'prison' | 'spears' | 'collapse' | 'astral' | 'pierce' | 'nodes' | 'judg' | 'rebirth';
  x: number;
  y: number;
  t: number;
  dmg: number;
  form: FormId;
  od: number;
  tier: number;
  r: number;
  d: number[];
  hit: number[];
}
/** B28: a committed Vex field (guard echoes, delayed cuts, legion copies, seals, severance lane, domain, fang follow-through, Event Horizon). Same plain-number shape as a SoraField so it survives the snapshot. */
export type VexFieldKind = 'echo' | 'judg' | 'clone' | 'seal' | 'sever' | 'domain' | 'fang' | 'horizon';
export interface VexField extends Omit<SoraField, 'k'> {
  k: VexFieldKind;
}
/** the perfect dodge: its cooldown, the armed counter window, a running count, the foes it staggered, and a counter's second beat (perfectDodge.ts, heroCounters.ts) */
export interface DodgeState {
  cd: number;
  counter: number;
  n: number;
  stun?: { ids: number[]; until: number };
  after?: { at: number; x: number; y: number; dx: number; dy: number };
}
export interface HeroFx {
  tc?: import('./techniques').TechState /** what the Technique cards remember between ticks */;
  pd?: DodgeState /** B65: Astra's live gravity objects (shards, orbit blades, wells); created on first use, dropped by clear */;
  ax?: import('./AstraCombat').AstraFx;
  /** B34: Star Traces on foes (target id, expiry sim time) */ traces?: {
    id: number;
    t: number;
  }[] /** B33: Ash Brands on foes (target id, stacks, expiry sim time) */;
  brands?: { id: number; n: number; t: number }[];
  /** B28: Vex's live fields */ vf?: VexField[] /** B27: Sora's live fields */;
  sf?: SoraField[] /** B26: Overdrive meter hit-rate window (sim time of the window start, gains counted) */;
  odWin?: { t: number; n: number };
  /** B22 Kai kit state (surge buff, scatter shots, clone, pillars, crucible); created on first use */ kk?: import('./KaiKit').KaiKit;
  act: HeroCast | null;
  bolts: Bolt[];
  orbs: Orb[];
  orbT: number;
  orbPhase: 'none' | 'summon' | 'orbit' | 'converge';
  echoOrbs?: Orb[];
  orbForm: FormId;
  orbDamage: number;
  orbRadius: number;
  autoStep: number;
  /** expanding crimson/blue rings the renderer draws and the sim already resolved or will resolve at `at` */ rings: {
    id: number;
    x: number;
    y: number;
    r: number;
    t: number;
    dur: number;
    kind: 'slam' | 'ring' | 'rebound' | 'horizon' | 'rush';
  }[];
  pending: { at: number; x: number; y: number; radius: number; damage: number; push: number; kind: 'ring' | 'rebound' | 'horizon' }[];
  /** lightning arcs / chain links the renderer draws (Sovereign Lance, Ascendant Rush) */ arcs: {
    id: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    t: number;
    dur: number;
  }[];
  /** last automatic strike: direction, step (0..2) and when, so the renderer plays the right punch / cast */ strike: {
    x: number;
    y: number;
    t: number;
    step: number;
    hand?: 'left' | 'right';
  };
  /** the player is giving movement input this tick */ moving: boolean;
  t: number;
}
/** Celestial Familiars: the small beast that fights beside a hero and fuses into them during Overdrive. Plain numbers only (it travels in snapshots). `t` = seconds in `mode`; `k` = 0 first summon / 1 return after Overdrive. */
export type FamMode = 'reform' | 'follow' | 'windup' | 'strike' | 'recover' | 'merge' | 'gone';
export interface FamPend {
  at: number;
  t0: number;
  id: number;
  dmg: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}
export interface Familiar {
  /** B68 Rift Guard: the ward is up until this run time */ bw?: number;
  x: number;
  y: number;
  face: 1 | -1;
  side: 1 | -1;
  lx: number;
  mode: FamMode;
  t: number;
  k: 0 | 1;
  cd: number;
  tid: number;
  tx: number;
  ty: number;
  hop: number;
  hp: number;
  hurt: number;
  act: number;
  assist: number;
  born: number;
  fx: { x: number; y: number; at: number; k: number }[];
  pend: FamPend[];
}
export interface GameState {
  /** Classic Rush rhythm director state (runRhythm.ts): created on first use */ rhythm?: import('./runRhythm').RhythmState;
  /** B69: Mastery Rules state for this fighter (absent in every Standard run) */ mastery?: import('./mastery/state').MasteryState;
  /** B67: the live rival encounter bookkeeping (absent unless a rival was spawned) */ nem?: import('./Nemesis').NemRun;
  /** B55 Fracture Odyssey: the journey (absent in every other mode) */ odyssey?: OdyState;
  /** Celestial Familiars: this fighter's companion (absent until its first summon) */ fam?: Familiar;
  /** B31B: the Living Fractures director and its events; absent unless the run opted in */ lf?: LfState;
  /** B22: owner id of the hazard currently resolving (so a parry knows who struck) */ lastHazardOwner?: number;
  seed: number;
  time: number;
  phase: RunPhase;
  kills: number;
  /** knockouts in quick succession (absent until the first one) */ streak?: import('./Streak').Streak;
  player: Fighter;
  enemies: Enemy[];
  pickups: Pickup[];
  impacts: Impact[];
  mods: Mods;
  echoes: SphereEcho[];
  levelUpAt: number[];
  reviveAt: number;
  lastBossDefeatAt: number;
  announce: Announce | null;
  bossReward: number;
  rewardAt: number;
  rewardPick: boolean;
  victoryAt: number;
  upgradeOffers: UpgradeId[];
  upgradeStacks: Record<string, number>;
  nextId: number /** the run's cast counter (b22.castId), shared by both fighters so cast order is one sequence per run */;
  castSeq: number;
  spawnTimer: number;
  nextFlanker: number;
  /** E held this tick (Silver Rift charge) */ eHeld: boolean;
  sigHeld: boolean;
  flyHeld: boolean;
  cast: Cast | null;
  sphere: SphereShot | null;
  blasts: Blast[];
  abilityEvents: AbilityEvent[];
  enemyShots: EnemyShot[];
  enemyEvents: EnemyEvent[];
  arenaId: ArenaId;
  arenaHazard: { nextAt: number; count: number; quietUntil: number };
  cinema: Cinema | null /** B13: Form III unlocked in the save (a Seraph victory in an EARLIER run) */;
  apexUnlocked: boolean;
  apexUnlockedNow: boolean;
  apexSeen: number;
  /** run time from which Form III may start (QA lowers it) */ apexGate: number /** form selector: `pick` 0 = auto (highest ready), `open` while F is held */;
  selector: { open: boolean; pick: number; held: number; step: number };
  /** Silver Rift aim memory (world unit vector) and when a pointer / stick last drove it */ aim: {
    x: number;
    y: number;
    at: number;
    src: 'none' | 'pointer' | 'stick';
    d?: number;
  };
  cometUnlocked: boolean;
  /** set the tick the unlock happens so the app can persist it once */ cometUnlockedNow: boolean;
  cometSeen: number;
  hazards: Hazard[];
  encounter: {
    spawned: Record<string, boolean>;
    forced: boolean;
    doneAt: Record<string, number>;
    waves?: Record<string, number[]>;
  } /** B22: the run plan, and everything B22 adds to a run (relics, branches, recipes, ultimate, mastery tracking, partner) */;
  plan: RunPlan;
  b22: B22State;
  /** B22.6: the two-fighter party (absent in solo) */ party?: Party;
  bossesDefeated: number;
  /** who took health this run, for the results screen (absent until the first hit) */ toll?: import('./toll').Toll;
  /** the practice room, in its own plan only */ room?: import('./practiceRoom').Room;
  /** what dealt the damage this run, for the results screen (absent until the first hit) */ dealtBy?: import('./dealt').DealtBy;
  lastHit: {
    src: string;
    t: number /** the co-op fighter it landed on */;
    who?: number;
  } | null /** B18 run configuration + per-run meta state */;
  run: RunState;
  /** B19: which runner this is, the state of its signature move, and whether its single transformation is unlocked in the save / was earned this run */ hero: HeroId;
  hx: HeroFx;
  heroFormUnlocked: boolean;
  heroFormUnlockedNow: boolean;
  heroFormSeen: number /** reveal progress of heroes registered after B64, keyed `hero:form` (the four shipped heroes keep their own fields) */;
  formSeen: Record<string, number>;
  /** highest transformation stage this fighter has EARNED in the save (heroes registered after B64; 0 none), and a stage earned during this run that the app persists once */ earnedStage: number;
  earnedNow: number;
  /** B33: Ren's Ashen Eclipse (form 2) unlocked for this fighter, earned this run (saved at the run's end, usable next run), and its own reveal counter */ renF2: boolean;
  renF2Now: boolean;
  renSeen2: number;
  /** B34: Sora's Eventide Seraph */ soraF2: boolean;
  soraF2Now: boolean;
  soraSeen2: number;
  /** B28: per-form reveal seen counts for Vex (Riftbound, Voidheart Exile) so one form's first reveal never suppresses the other's */ vexSeen: [
    number,
    number,
  ];
}
/** XP to clear `level`: a gentle opening (level 2 inside ~25 s) that steepens through the mid game so builds have time to matter. Pacing target: ~L5 at 2 min, ~L10 at 5, ~L16 at 9, ~L22 by 15. */
export function xpThreshold(level: number) {
  return Math.round(4 + level * 3.2 + level * level * 1.05);
}
const makeHeroFx = (): HeroFx => ({
  act: null,
  bolts: [],
  orbs: [],
  orbT: 0,
  orbPhase: 'none',
  orbForm: 0,
  orbDamage: 0,
  orbRadius: 0,
  autoStep: 0,
  rings: [],
  pending: [],
  arcs: [],
  strike: { x: 0, y: 1, t: -9, step: 0 },
  moving: false,
  t: 0,
});
export function makeState(seed: number, arenaId: ArenaId = 'gloam', cometUnlocked = false, apexUnlocked = false): GameState {
  return {
    hero: 'kai',
    hx: makeHeroFx(),
    heroFormUnlocked: false,
    heroFormUnlockedNow: false,
    heroFormSeen: 0,
    formSeen: {},
    earnedStage: 0,
    earnedNow: 0,
    renF2: false,
    renF2Now: false,
    renSeen2: 0,
    soraF2: false,
    soraF2Now: false,
    soraSeen2: 0,
    vexSeen: [0, 0],
    cinema: null,
    apexUnlocked,
    apexUnlockedNow: false,
    apexSeen: 0,
    apexGate: 0,
    selector: { open: false, pick: 0, held: 0, step: 0 },
    aim: { x: 0, y: 1, at: -99, src: 'none' },
    cometUnlocked,
    cometUnlockedNow: false,
    cometSeen: 0,
    seed,
    arenaId,
    arenaHazard: { nextAt: 0, count: 0, quietUntil: 0 },
    time: 0,
    phase: 'running',
    kills: 0,
    enemies: [],
    pickups: [],
    impacts: [],
    mods: baseMods(),
    echoes: [],
    levelUpAt: [],
    reviveAt: -99,
    lastBossDefeatAt: -1,
    announce: null,
    bossReward: 0,
    rewardAt: 0,
    rewardPick: false,
    victoryAt: -1,
    upgradeOffers: [],
    upgradeStacks: {},
    eHeld: false,
    sigHeld: false,
    flyHeld: false,
    nextId: 1,
    castSeq: 0,
    spawnTimer: 0.18,
    nextFlanker: 7,
    cast: null,
    sphere: null,
    blasts: [],
    abilityEvents: [],
    enemyShots: [],
    enemyEvents: [],
    hazards: [],
    encounter: { spawned: {}, forced: false, doneAt: {} },
    plan: CLASSIC_PLAN,
    b22: makeB22(),
    bossesDefeated: 0,
    lastHit: null,
    run: makeRunState(),
    player: {
      x: 1100,
      y: 800,
      radius: 17,
      hp: 100,
      maxHp: 100,
      speed: 250,
      attackDamage: 17,
      attackPeriod: 0.55,
      attackRange: 242,
      attackClock: 0.12,
      targets: 1,
      pickupRadius: 72,
      dashRemaining: 0,
      dashCooldown: 0,
      sigCd: 0,
      odMeter: 0,
      odT: 0,
      air: 0,
      flyT: 0,
      flyHold: 0,
      flyOn: false,
      flyCd: 0,
      dashUsed: 0,
      dashDx: 0,
      dashDy: 0,
      invulnerable: 0,
      qCooldown: 0,
      beamCooldown: 0,
      sphereCooldown: 0,
      aimX: 0,
      aimY: 1,
      qDamage: 34,
      qRadius: 132,
      drive: 0,
      form: 0,
      formCooldown: 0,
      dragonCooldown: 0,
      cometCooldown: 0,
      riftCooldown: 0,
      reversalCooldown: 0,
      evadeCooldown: 0,
      vx: 0,
      vy: 0,
      xp: 0,
      level: 1,
      nextXp: xpThreshold(1),
    },
  };
}
