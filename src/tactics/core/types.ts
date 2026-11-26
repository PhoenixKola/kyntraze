/** Fracture Tactics core types. Pure data: nothing here knows about Phaser, the DOM, clocks or the real-time Rush simulation. */
export type Side = 'hero' | 'enemy';
export type Element = 'physical' | 'solar' | 'void';
/** single / all / adjacent are relative to the opposing side; ally / self are the actor's own side. */
export type TargetMode = 'self' | 'ally' | 'single' | 'all' | 'adjacent';
export type AbilityKind = 'attack' | 'technique' | 'signature' | 'guard' | 'charge' | 'transform' | 'revert' | 'enemy';
export type ReactionKind = 'dodge' | 'parry';
export type Grade = 'perfect' | 'good' | 'miss';
export type TimingGrade = 'perfect' | 'ok';
export interface Stats { atk: number; pow: number; def: number; spd: number; crit: number }

/** One strike of an action. `on: 'adjacent'` hits only the neighbours of the primary target (adjacent mode); everything else hits each affected target. */
export interface HitDef { coef: number; on?: 'primary' | 'adjacent' }
export interface StatusApply { id: string; to: 'primary' | 'all' | 'self'; turns?: number }
export interface AbilityDef {
  id: string; name: string; kind: AbilityKind; owner: string;
  stat: 'atk' | 'pow'; element: Element; cost: number; /** time units: nextAct += 1000 * delay / SPD */ delay: number; /** own future decisions it stays unavailable after a cast */ cooldown: number;
  target: TargetMode; hits: HitDef[]; breakPower: number; status?: StatusApply[];
  gain: { energy?: number; drive?: number }; text: string; icon: string; tags: string[];
  /** enemy attacks that may be answered: which defensive inputs count, and whether the cue is shown */
  reaction?: ReactionKind[]; /** enemy only: phases (0-based) the move may be chosen in; default all */ phases?: number[]; /** enemy only: weight and target rule */ weight?: number; pick?: 'random' | 'lowestHp' | 'focus';
  /** presentation key (choreography), never read by rules */ fx: string;
}
export interface StatusDef { id: string; name: string; kind: 'buff' | 'debuff' | 'dot'; maxStacks: number; turns: number; spdMul?: number; dmgMul?: number; basicMul?: number; dot?: { coef: number; stat: 'atk' | 'pow' }; text: string; icon: string }
export interface FormDef { id: number; name: string; abilities: string[]; dmg: number; spd: number; drain: number; maxActs: number; entry: number }
export interface HeroDef { id: string; name: string; title: string; stats: Stats; maxHp: number; formEntry: number; forms: FormDef[]; /** ability ids of the base kit, in command order: attack, q, e, r */ abilities: string[]; art: string }
export interface PhaseDef { at: number; id: string; text: string; spdMul?: number; resetBreak?: boolean }
export interface EnemyDef { id: string; name: string; role: string; stats: Stats; maxHp: number; breakMax: number; weak: Element[]; resist: Element[]; abilities: string[]; boss: boolean; phases?: PhaseDef[]; art: string; /** Rush identity this adapts, for provenance */ source: string }
export interface EncounterDef { id: string; name: string; text: string; heroes: string[]; enemies: string[]; boss: boolean; arena: string; trainingDrive?: number }

export interface StatusInst { id: string; source: string; turns: number; stacks: number; /** the action that applied it: its owner's end-of-turn does not count that same turn */ appliedAt: number; power: number }
export interface Intent { ability: string; targets: string[] }
export interface BreakState { max: number; cur: number; exposed: boolean; exposeTurns: number; resist: number }
export interface Actor {
  id: string; side: Side; slot: number; defId: string; name: string;
  maxHp: number; hp: number; stats: Stats; energy: number; drive: number; od: number; shield: number;
  nextAct: number; ko: boolean; statuses: StatusInst[]; cooldowns: Record<string, number>;
  form: number; formLeft: number; guard: boolean; intent: Intent | null; brk: BreakState | null; phase: number; stagger: boolean; focus: string | null;
}
export interface Pending { actor: string; ability: string; targets: string[]; crit: boolean; actionId: number; kinds: ReactionKind[] }
export type Outcome = 'won' | 'lost' | null;
export interface BattleState {
  v: 1; encounter: string; seed: number; rng: number; tick: number; actors: Actor[];
  phase: 'command' | 'reaction' | 'won' | 'lost'; active: string | null; actionSeq: number; pending: Pending | null;
  evSeq: number; events: BattleEvent[]; outcome: Outcome; stats: { turns: number; damageDealt: number; damageTaken: number; perfects: number; /** hero turns started (the Round counter) */ rounds?: number };
  training: boolean;
}
type Base = { seq: number; tick: number };
export type BattleEvent = Base & (
  | { t: 'battle_start'; encounter: string }
  | { t: 'turn_start'; actor: string }
  | { t: 'intent'; actor: string; ability: string; targets: string[]; retarget?: boolean }
  | { t: 'action'; actor: string; ability: string; targets: string[]; kind: AbilityKind; timing?: TimingGrade; actionId: number }
  | { t: 'reaction_prompt'; actor: string; ability: string; targets: string[]; kinds: ReactionKind[] }
  | { t: 'reaction'; kind: ReactionKind | 'standard' | 'none'; grade: Grade | 'standard' | 'none'; mul: number; targets: string[] }
  | { t: 'hit'; source: string; target: string; dmg: number; hp: number; maxHp: number; crit: boolean; weak: number; idx: number; of: number; guard: boolean; exposed: boolean; killed: boolean; counter?: boolean; dot?: boolean; reaction?: string }
  | { t: 'dodged'; source: string; target: string; idx: number }
  | { t: 'resource'; actor: string; energy: number; drive: number; od: number }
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
  | { t: 'end'; outcome: 'won' | 'lost' }
);
/** Distributes over the union so `Omit` keeps every variant's own fields. */
type DistOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
export type EventBody = DistOmit<BattleEvent, 'seq' | 'tick'>;
export type Command = { ability: string; target?: string; timing?: TimingGrade };
export type ReactionInput = { kind: ReactionKind | 'standard' | 'none'; grade: Grade | 'standard' | 'none' };
