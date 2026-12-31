/** Fracture Tactics core types. Pure data: nothing here knows about Phaser, the DOM, clocks or the real-time Rush simulation. */
export type Side = 'hero' | 'enemy';
export type Element = 'physical' | 'solar' | 'astral' | 'void';
/** single / all / adjacent / chain are relative to the opposing side; ally / self are the actor's own side. chain: one hit at a time, round-robin from the chosen target. */
/** fallen: a knocked-out ally (revival) */
export type TargetMode = 'self' | 'ally' | 'single' | 'all' | 'adjacent' | 'chain' | 'fallen';
export type AbilityKind =
  'attack' | 'technique' | 'signature' | 'guard' | 'charge' | 'transform' | 'revert' | 'overdrive' | 'ultimate' | 'link' | 'item' | 'enemy';
export type ReactionKind = 'dodge' | 'parry';
export type Grade = 'perfect' | 'good' | 'miss';
export type TimingGrade = 'perfect' | 'ok';
export interface Stats {
  atk: number;
  pow: number;
  def: number;
  spd: number;
  crit: number;
}

/** One strike of an action. `on: 'adjacent'` hits only the neighbours of the primary target (adjacent mode); everything else hits each affected target. */
export interface HitDef {
  coef: number;
  on?: 'primary' | 'adjacent' /** link techniques: the hero whose strength this strike uses, with its own stat and element */;
  by?: string;
  stat?: 'atk' | 'pow';
  element?: Element;
}
export interface StatusApply {
  id: string;
  to: 'primary' | 'all' | 'self';
  stacks?: number;
}
/** After its own hits, an ability may spend a target's marks: one extra hit of `coef` per stack (only from `at` stacks up), with a share splashed to the neighbours. Consuming never re-marks. */
export interface Consume {
  id: string;
  coef: number;
  at?: number;
  splash?: number;
}
export interface AbilityDef {
  id: string;
  name: string;
  kind: AbilityKind;
  owner: string;
  stat: 'atk' | 'pow';
  element: Element;
  cost: number /** time units: nextAct += 1000 * delay / SPD */;
  delay: number /** own future decisions it stays unavailable after a cast */;
  cooldown: number;
  target: TargetMode;
  hits: HitDef[];
  breakPower: number;
  status?: StatusApply[];
  gain: { energy?: number; drive?: number };
  text: string;
  icon: string;
  tags: string[];
  consume?: Consume;
  /** damage multiplier against foes that currently aim at the user, or that carry a mark */
  bonus?: { when: 'aimedAtMe' | 'marked'; mul: number };
  /** ordinary foes left at or below this HP fraction by the hits are finished */
  execute?: number;
  /** multiplier against bosses */
  bossMul?: number;
  /** chain mode: the most hits one target may take from this action */
  cap?: number;
  /** items and some ultimates: shares of max HP healed or restored on revival, Energy returned; `party` heals every standing hero of the user's side */
  restore?: { hp?: number; energy?: number; revive?: number; party?: number };
  /** item only: the supply it spends */ supply?: string;
  /** link only: the heroes who must all stand ready, and how far each partner's next turn is pushed */ heroes?: string[];
  partnerDelay?: number;
  /** enemy only: aimed at its own side (buffs, mending) */ friendly?: boolean;
  /** enemy only: locks in the named ability as its next turn (a wind-up the player can answer or break) */ queues?: string;
  /** enemy only: calls reinforcements, never above `max` alive at once */ summon?: { enemy: string; count: number; max: number };
  /** statuses the user sheds when it uses this */ drops?: string[];
  /** enemy only: Energy torn from every hero it hits */ drain?: number;
  /** enemy only: fraction of max HP restored to each friendly target */ mend?: number;
  /** enemy only: strikes with a copy of the last hero technique (its total coefficient times this, capped) */ mimic?: number;
  /** enemy only: usable once per battle phase */ once?: boolean;
  /** enemy attacks that may be answered: which defensive inputs count, and whether the cue is shown */
  reaction?: ReactionKind[] /** enemy only: phases (0-based) the move may be chosen in; default all */;
  phases?: number[] /** enemy only: weight and target rule */;
  weight?: number;
  pick?: 'random' | 'lowestHp' | 'focus';
}
export interface StatusDef {
  id: string;
  name: string;
  kind: 'buff' | 'debuff' | 'dot' | 'mark';
  maxStacks: number /** the owner's own turns */;
  turns: number;
  text: string;
  icon: string;
  spdMul?: number;
  dmgMul?: number;
  basicMul?: number;
  takenMul?: number;
  /** damage taken from anything but basic attacks */ techTaken?: number;
  /** share of max HP healed at the end of each of the owner's own turns */ regen?: number;
  dot?: { coef: number; stat: 'atk' | 'pow' };
  /** one delayed blow, at the start of the owner's next turn or when the status runs out at the end of its turn. `feed`: that share of damage taken meanwhile is added to it. */
  delayed?: {
    coef: number;
    stat: 'atk' | 'pow';
    at: 'start' | 'end';
    element: Element;
    splash?: number;
    breakPower?: number;
    feed?: number;
  };
  /** the next hostile action against the owner misses it entirely */
  evade?: boolean;
  /** the owner answers the next hostile action against it with a counter (stronger on a perfect parry) */
  stance?: { coef: number; hits: number; breakPower: number };
  /** extra strikes after each of the owner's own damaging actions */
  echo?: { coef: number; hits: number };
  /** strikes every foe at the end of each of the owner's own turns */
  pulse?: { coef: number; stat: 'atk' | 'pow'; element: Element };
  /** foes are this much more likely to aim at the owner */
  draw?: number;
  /** ends at once if the actor who granted it is broken or defeated (the player's way to dispel it) */ bound?: boolean;
  /** shed when the owner is broken */ fragile?: boolean;
  /** share of technique and signature damage thrown back at the attacker (basic attacks pass through) */ reflect?: number;
  /** the owner answers the next hero action that hurts it with one blow of this coefficient */ riposte?: number;
}
export type PassiveId = 'fury' | 'evasion' | 'riposte' | 'hunter';
export interface FormDef {
  id: number;
  name: string;
  tier: 0 | 1 | 2 | 3;
  abilities: string[];
  dmg: number;
  spd: number;
  drain: number;
  maxActs: number;
  entry: number;
  /** damage taken multiplier */ taken?: number /** added crit chance */;
  crit?: number;
  breakMul?: number;
  energyMul?: number;
  passive?: PassiveId;
  /** one line each: what this form is better at and what it costs */ edge: string;
  limit: string /** how progression will grant it (not enforced in practice) */;
  unlock: string;
}
export interface HeroDef {
  id: string;
  name: string;
  title: string;
  role: string /** formation: 0 front, 1 middle, 2 back */;
  rank: 0 | 1 | 2;
  stats: Stats;
  maxHp: number;
  forms: FormDef[];
}
export interface PhaseDef {
  /** HP fraction that starts this phase (ignored when `partsDown`) */ at: number;
  id: string;
  text: string;
  spdMul?: number;
  resetBreak?: boolean;
  /** starts when every part is destroyed instead */ partsDown?: boolean;
  /** new parts that rise with the phase */ parts?: PartSpec[];
  /** the core's shield from this phase on */ shielded?: number;
}
export interface PartSpec {
  enemy: string;
  count: number;
}
export interface EnemyDef {
  id: string;
  name: string;
  role: string;
  stats: Stats;
  maxHp: number;
  breakMax: number;
  weak: Element[];
  resist: Element[];
  abilities: string[];
  boss: boolean;
  phases?: PhaseDef[];
  art: string /** Rush identity this adapts, for provenance */;
  source: string;
  /** a piece of another foe: it can only join as a part */ part?: boolean;
  /** damage taken multiplier while not exposed (crystal armour) */ armor?: number;
  /** separately targetable pieces that fight beside the core */ parts?: PartSpec[];
  /** the core takes this share of damage while any part lives (0 = nothing gets through) */ shielded?: number;
  /** what crawls out of it when it falls; these must be beaten too */ hatch?: { enemy: string; count: number };
  /** moves it opens with, in order, before choosing freely */ opening?: string[];
}
/** Composition for one party size, with multipliers on the foes' HP, attack stats and speed. */
export interface EncounterSize {
  enemies: string[];
  hp: number;
  atk: number;
  spd: number;
}
export type ArenaKey = 'gloam' | 'ashen' | 'aetherfall' | 'paradox';
export type FieldId = 'burning' | 'resonant' | 'hardened' | 'eclipse' | 'duel';
export type EncounterTier = 'normal' | 'elite' | 'mixed' | 'boss';
export interface EncounterDef {
  id: string;
  name: string;
  text: string;
  sizes: [EncounterSize, EncounterSize, EncounterSize];
  boss: boolean;
  /** a condition of the ground that touches both sides */ field?: FieldId;
  arena: ArenaKey;
  tier: EncounterTier;
}

export interface StatusInst {
  id: string;
  source: string;
  turns: number;
  stacks: number /** the action that applied it: its owner's end-of-turn does not count that same turn */;
  appliedAt: number /** the source's stat when applied (delayed and damaging statuses) */;
  power: number /** damage banked into a delayed blow */;
  stored: number;
}
export interface Intent {
  ability: string;
  targets: string[];
}
export interface BreakState {
  max: number;
  cur: number;
  exposed: boolean;
  exposeTurns: number;
  resist: number;
}
export interface Actor {
  id: string;
  side: Side;
  slot: number;
  defId: string;
  name: string;
  maxHp: number;
  hp: number;
  stats: Stats;
  energy: number;
  drive: number;
  od: number;
  shield: number;
  nextAct: number;
  ko: boolean;
  statuses: StatusInst[];
  cooldowns: Record<string, number>;
  form: number;
  formLeft: number;
  guard: boolean;
  intent: Intent | null;
  brk: BreakState | null;
  phase: number;
  stagger: boolean;
  focus: string | null;
  /** hero: Overdrive actions left (0 = not merged) and the familiar's own cooldown */ odLeft: number;
  famCd: number;
  /** hero: level, the forms this battle allows (base always), equipment perks, Ultimate gauge and whether the Ultimate is learned */
  level: number;
  forms: number[];
  perks: string[];
  ult: number;
  arts: boolean;
  /** foe: the core this is a part of, a reinforcement (not required for victory), its locked follow-up, moves already spent this phase, opening moves used */
  partOf: string | null;
  summoned: boolean;
  /** a reinforcement the battle cannot end without */ hatched?: boolean;
  /** counters of learned talents: blows in a row, once-per-battle moments already spent */ mem?: Record<string, number>;
  queued: string | null;
  spent: string[];
  acted: number;
}
export interface Pending {
  actor: string;
  ability: string;
  targets: string[];
  crit: boolean;
  actionId: number;
  kinds: ReactionKind[];
}
export type Outcome = 'won' | 'lost' | null;
export interface BattleState {
  v: 4;
  encounter: string;
  seed: number;
  rng: number;
  tick: number;
  actors: Actor[];
  phase: 'command' | 'reaction' | 'won' | 'lost';
  active: string | null;
  actionSeq: number;
  pending: Pending | null;
  evSeq: number;
  events: BattleEvent[];
  outcome: Outcome;
  stats: {
    turns: number;
    damageDealt: number;
    damageTaken: number;
    perfects: number /** hero turns started (the Round counter) */;
    rounds: number;
  };
  training: boolean /** shared Link gauge, and the last hero whose strike counted toward it */;
  link: number;
  lastStriker: string | null;
  /** supplies carried into this battle, spent as they are used */ items: Record<string, number>;
  /** contract scaling applied on top of the encounter's own multipliers */ scale: Scale;
  /** the condition of the ground, if this battle has one */ field?: FieldId;
  /** total coefficient and element of the last hero attack, for mimics */ echo: { coef: number; element: Element } | null;
}
export interface Scale {
  hp: number;
  atk: number;
  def: number;
  spd: number;
}
type Base = { seq: number; tick: number };
/** Extra strikes that follow an action or a status: they are shown after the action's own hits. */
export type HitExtra = {
  counter?: boolean;
  dot?: boolean;
  consume?: string;
  det?: string;
  echo?: boolean;
  pulse?: boolean;
  execute?: boolean /** a familiar's assist */;
  assist?: boolean /** thrown back by a mirror */;
  reflected?: boolean /** refused by a boss shield */;
  immune?: boolean;
  /** a talent kept this hero standing at 1 HP */ held?: boolean;
};
export type BattleEvent = Base &
  (
    | { t: 'battle_start'; encounter: string }
    | { t: 'turn_start'; actor: string }
    | { t: 'intent'; actor: string; ability: string; targets: string[]; retarget?: boolean }
    | { t: 'action'; actor: string; ability: string; targets: string[]; kind: AbilityKind; timing?: TimingGrade; actionId: number }
    | { t: 'reaction_prompt'; actor: string; ability: string; targets: string[]; kinds: ReactionKind[] }
    | { t: 'reaction'; kind: ReactionKind | 'standard' | 'none'; grade: Grade | 'standard' | 'none'; mul: number; targets: string[] }
    | ({
        t: 'hit';
        source: string;
        target: string;
        dmg: number;
        hp: number;
        maxHp: number;
        crit: boolean;
        weak: number;
        idx: number;
        of: number;
        guard: boolean;
        exposed: boolean;
        killed: boolean;
        reaction?: string;
      } & HitExtra)
    | { t: 'dodged'; source: string; target: string; idx: number; evade?: boolean }
    | { t: 'resource'; actor: string; energy: number; drive: number; od: number; ult: number }
    | { t: 'link'; value: number }
    | { t: 'revive'; actor: string; hp: number }
    | { t: 'partner'; actor: string; with: string }
    | { t: 'supply'; id: string; left: number }
    | { t: 'guard'; actor: string; on: boolean }
    | { t: 'status'; actor: string; id: string; op: 'apply' | 'expire' | 'tick'; stacks: number; turns: number }
    | { t: 'break_dmg'; actor: string; amount: number; cur: number; max: number; weak: boolean }
    | { t: 'break'; actor: string }
    | { t: 'expose_end'; actor: string }
    | { t: 'stagger'; actor: string }
    | { t: 'form'; actor: string; op: 'enter' | 'exit'; form: number; reason: 'manual' | 'drain' | 'limit' | 'ko' }
    | { t: 'phase'; actor: string; phase: number; id: string; text: string }
    | { t: 'cooldown'; actor: string; ability: string; n: number }
    | { t: 'ko'; actor: string }
    | { t: 'spawn'; actor: string; by: string; defId: string }
    | { t: 'overdrive'; actor: string; on: boolean; form: number; reason?: 'spent' | 'form' | 'ko' }
    | { t: 'mend'; actor: string; amount: number; hp: number }
    | { t: 'shield'; actor: string; on: boolean }
    | { t: 'end'; outcome: 'won' | 'lost' }
  );
/** Distributes over the union so `Omit` keeps every variant's own fields. */
type DistOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
export type EventBody = DistOmit<BattleEvent, 'seq' | 'tick'>;
export type Command = { ability: string; target?: string; timing?: TimingGrade /** transform only: which form */; form?: number };
export type ReactionInput = { kind: ReactionKind | 'standard' | 'none'; grade: Grade | 'standard' | 'none' };
