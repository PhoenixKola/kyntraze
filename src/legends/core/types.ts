/** Fracture Legends rules v8: every shape the pure core works on. No DOM, no Phaser, no clocks. */
export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export const RULES = {
  version: 8,
  call: 8,
  /** most and fewest cards in a deck */ deck: 40,
  deckMin: 30,
  copies: 3,
  familiars: 2,
  /** from this round on each side draws a second card */ late: 6,
  hand: 4,
  handMax: 8,
  core: 25,
  slots: 5,
  energyMax: 10,
  reserveMax: 3,
  rounds: 30,
  surge: 10,
  stack: 6,
  triggers: 64,
  fusion: 2,
  /** an Overdrive ends with this many rounds after the one it began in */ overdrive: 3,
} as const;

import { idsFor, type ModeCharacterId } from '../../characters/catalog';
export type HeroId = ModeCharacterId<'legends'>;
/** champions that take part in Legends, in release order (each also needs authored cards in content/champions.ts) */
export const LEGENDS_HEROES: HeroId[] = [...idsFor('legends')];
export type Allegiance = HeroId | 'neutral';
/** `form` and `overdrive` are linked states of a champion; they are never deck cards. */
export type Kind = 'champion' | 'unit' | 'familiar' | 'technique' | 'relic' | 'fracture' | 'form' | 'overdrive';
export type Keyword = 'barrier' | 'ward' | 'breach';
/** Hero-owned counters. A mark is only ever put on a unit by the opposing side. */
export type Mark = 'brand' | 'trace' | 'oath' | 'weight';
export const MARK_CAP: Record<Mark, number> = { brand: 3, trace: 3, oath: 2, weight: 3 };
export type Timing = 'deliberate' | 'reactive';
export type Duration = 'round' | 'permanent';

/** One choice a card asks for. A card's specs are filled in order: each takes one target, the last may take up to `max`. */
export interface TargetSpec {
  side: 'ally' | 'enemy' | 'any' | 'enemy-technique';
  label: string;
  max?: number /** only units attacking or blocking right now */;
  combatant?: boolean /** only damaged or marked-with-brand units */;
  weakened?: boolean /** only units carrying this mark */;
  marked?: Mark;
  maxHealth?: number /** never the unit that is asking */;
  other?: boolean;
}
export type Who =
  'target' | 'targets' | 'second' | 'self' | 'allies' | 'enemies' | 'units' | 'struck' | 'champion' | 'weakest' | 'strongest';
export type Effect =
  | {
      op: 'damage';
      who: Who;
      amount: number | 'power' /** Core damage if this effect defeats the unit */;
      finish?: number /** extra damage to a unit carrying a mark */;
      plus?: { mark: Mark; amount: number };
    }
  | { op: 'core'; amount: number }
  | { op: 'heal'; who: Who; amount: number }
  | { op: 'buff'; who: Who; atk?: number; hp?: number; until: Duration }
  | { op: 'keyword'; who: Who; keyword: Keyword; until: Duration }
  | { op: 'mark'; who: Who; mark: Mark; n: number }
  /** removes every stack and deals damage for each one */
  | { op: 'consume'; who: Who; mark: Mark; per: number }
  /** prevents the next points of damage, until the round ends */
  | { op: 'guard'; who: Who; amount: number }
  | { op: 'exhaust'; who: Who }
  | { op: 'defeat'; who: Who }
  | { op: 'return'; who: Who }
  | { op: 'draw'; amount: number }
  | { op: 'reserve'; amount: number }
  | { op: 'counter' }
  /** new units from outside the deck, into the free slots from left to right */
  | { op: 'spawn'; card: string; n: number }
  | { op: 'mimic' };
export type When =
  | 'summon'
  | 'attack'
  | 'strike'
  | 'strikeCore'
  | 'defeated'
  | 'technique'
  | 'resolved'
  | 'enemyDefeated'
  | 'fuse'
  | 'roundStart'
  | 'roundEnd';
/** `resolved`: damagedEnemy, hitEnemy, reactive, both. `enemyDefeated`: branded. */
export type Condition = 'damagedEnemy' | 'hitEnemy' | 'reactive' | 'both' | 'branded';
export interface Trigger {
  when: When;
  effects: Effect[];
  target?: TargetSpec;
  perRound?: number /** only your nth Technique of the round */;
  nth?: number;
  cond?: Condition;
}
export interface Aura {
  scope: 'allies' | 'others';
  atk?: number;
  hp?: number;
  attacking?: boolean;
}
/** The typed owner events a champion's stage counts. */
export type GoalOn =
  | 'impact'
  | 'strikeDamage'
  | 'offensive'
  | 'offensiveDamage'
  | 'combat'
  | 'signature'
  | 'harvest'
  | 'affect'
  | 'distinct'
  | 'allyAimed'
  | 'foeAimed'
  | 'prevent'
  | 'reaction'
  | 'weather';
export interface Goal {
  on: GoalOn;
  need: number;
  label: string;
}

export interface CardDef {
  id: string;
  name: string;
  allegiance: Allegiance;
  kind: Kind;
  cost: number;
  text: string;
  rarity: 'common' | 'rare' | 'epic' | 'champion';
  atk?: number;
  hp?: number;
  keywords?: Keyword[];
  timing?: Timing;
  targets?: TargetSpec[];
  effects?: Effect[];
  triggers?: Trigger[];
  aura?: Aura;
  /** your first Technique each round costs this much less */ discount?: number;
  /** relics: stats given to the wearer */ grant?: { atk?: number; hp?: number };
  /** champions, forms, Overdrive states and familiars */ hero?: HeroId;
  stage?: number;
  /** what this stage must do before the next awakening */ goals?: Goal[];
  /** keywords the state always has and never loses */ innate?: Keyword[];
  /** extra effects while your champion of this allegiance has reached the stage; with `with`, a pair effect needing that champion too */ boost?: {
    at: number;
    with?: HeroId;
    text: string;
    effects: Effect[];
  };
  signature?: boolean;
  /** made by other cards only: never in a deck, a hand or a discard pile */ token?: boolean;
  /** a champion call: once spent, this champion card goes back into the deck */ recall?: string;
  /** an adventure upgrade variant: the standard card it was made from (never deckable in a standard duel) */ base?: string;
  /** the hologram that rises from a unit card */ actor?:
    | { kind: 'hero'; hero: HeroId }
    | {
        kind: 'foe';
        art: string;
        ranged?: boolean;
        big?: boolean /** a unit authored after B64 ships its own render under public/art/legends/foe */;
        own?: boolean;
      }
    | { kind: 'familiar'; art: 'dragon' | 'fox' | 'phoenix' | 'guardian' | 'orvath'; ranged?: boolean };
}

export interface CardInst {
  iid: number;
  card: string;
}
export interface Unit {
  iid: number;
  card: string;
  owner: Side;
  slot: number;
  damage: number;
  atk: number;
  hp: number;
  roundAtk: number;
  roundHp: number;
  keywords: Partial<Record<Keyword, Duration>>;
  exhausted: boolean;
  relic: CardInst | null;
  marks: Partial<Record<Mark, number>>;
  guard: number;
  /** champions: awakened stage (0 is base), fused state and progress in the current stage (unique event keys per goal) */ form: number;
  overdrive: boolean;
  progress: Partial<Record<GoalOn, string[]>>;
  /** champions that have damaged this unit since they entered their current stage */ hurtBy: number[];
  /** per-round trigger uses */ uses: Record<string, number>;
}
export interface Lane {
  attacker: number;
  blocker: number | null;
  blocked: boolean;
}
export interface Attack {
  side: Side;
  lanes: Lane[];
}
export interface StackItem {
  id: number;
  side: Side;
  inst: CardInst;
  targets: string[];
}
export interface Outcome {
  winner: Side | null;
  reason: 'core' | 'deckout' | 'concede' | 'rounds';
}
export type Phase = 'mulligan' | 'main' | 'block' | 'window' | 'over';
/** A familiar inside its champion: off the board, its slot held until the Overdrive ends. */
export interface Fused {
  champion: number;
  beast: Unit;
  slot: number;
  until: number;
}

/** What both a full state and a player's view share: everything legality needs. */
export interface BoardPlayer {
  core: number;
  energy: number;
  maxEnergy: number;
  reserve: number;
  units: (Unit | null)[];
  field: CardInst | null;
  hand: CardInst[];
  discard: CardInst[];
  techUsed: boolean;
  techCount: number;
  aimed: { ally: boolean; foe: boolean };
  mulliganed: boolean;
  fused: Fused | null;
  /** champions that have fused this match */
  fusedOnce: string[];
  /** the highest form each champion card has awakened into this duel: it comes back in that form */
  reached: Record<string, number>;
  /** the unlock-all showcase duel: awakening conditions are waived */
  showcase: boolean;
}
export interface Board {
  round: number;
  phase: Phase;
  priority: Side;
  token: Side;
  tokenUsed: boolean;
  stack: StackItem[];
  attack: Attack | null;
  players: [BoardPlayer, BoardPlayer];
  outcome: Outcome | null;
  revision: number;
}

/** B50 adventure rule extension (version PVE_RULES). Only an adventure encounter carries one; side 1 is always the encounter's side. Everything here is public and deterministic. */
export const PVE_RULES = { version: 1, passiveTriggers: 4, passiveEffects: 3, phases: 2 } as const;
export interface PveUnit {
  card: string;
  slot: number /** arrives already wounded (only at the start of an encounter) */;
  damage?: number;
}
export interface PvePhase {
  /** the phase begins at the start of the next settle after this side's Core is at or below this */ at: number;
  name: string;
  text: string;
  passive: string /** Core restored (never above the starting Core) */;
  restore?: number;
  units?: PveUnit[];
  effects?: Effect[];
  energy?: number;
}
export interface PveArrive {
  round: number;
  unit: PveUnit;
}
export interface PveSetup {
  version: 1;
  boss: string;
  name: string;
  /** starting Core of [you, encounter] */ core: [number, number] /** energy banked for you at the start (a run relic) */;
  reserve?: number /** extra energy for the encounter each round (to the energy cap) */;
  energy?: number;
  /** the encounter’s signature unit enters at the start of this round with its Summon (a scripted reveal) */ arrive?: PveArrive /** a passive: a card whose roundStart/roundEnd triggers run for side 1; never in a hand, deck or discard */;
  passive?: string;
  start?: PveUnit[];
  phases?: PvePhase[];
  /** adventure decks may differ in size and copies (the run layer validates them) */ free: true;
}
export interface PveState {
  version: 1;
  boss: string;
  name: string;
  phase: number;
  passive: string | null;
  start: number;
  phases: PvePhase[];
  energy: number;
  arrive: (PveArrive & { done: boolean }) | null;
}
export interface Player extends BoardPlayer {
  deck: CardInst[] /** hidden choice waiting for the other side */;
  pick: number[] | null;
  deckedOut: boolean;
}
export interface State extends Board {
  rules: number;
  content: string;
  seed: number;
  rng: number;
  players: [Player, Player];
  first: Side;
  initiator: Side;
  mainPasses: number;
  windowPasses: number;
  nextId: number;
  seq: number;
  pve?: PveState;
}
export interface ViewPlayer extends BoardPlayer {
  handCount: number;
  deckCount: number;
  /** your own side only: the cards still in your deck, sorted by id so that their order stays unknown */ deckLeft?: string[];
}
export interface View extends Board {
  pve?: SnapPve;
  you: Side;
  players: [ViewPlayer, ViewPlayer];
}

export type Action =
  | { type: 'mulligan'; side: Side; cards: number[] }
  | { type: 'play'; side: Side; card: number; slot?: number; targets?: string[] }
  | { type: 'awaken'; side: Side; unit: number }
  | { type: 'fuse'; side: Side; unit: number; beast: number }
  | { type: 'attack'; side: Side; attackers: number[] }
  | { type: 'block'; side: Side; blocks: [attacker: number, blocker: number][] }
  | { type: 'pass'; side: Side }
  | { type: 'concede'; side: Side };

/** The public board as it stood when an event happened: safe for either player. `def` is the card whose stats and art the unit shows now. */
export interface SnapUnit extends Unit {
  def: string;
  attack: number;
  health: number;
  maxHealth: number;
}
export interface SnapPve {
  boss: string;
  name: string;
  phase: number;
  phases: number;
  passive: string | null;
  nextAt: number | null;
}
export interface Snap {
  pve?: SnapPve;
  round: number;
  phase: Phase;
  priority: Side;
  token: Side;
  tokenUsed: boolean;
  stack: StackItem[];
  attack: Attack | null;
  players: {
    core: number;
    energy: number;
    maxEnergy: number;
    reserve: number;
    handCount: number;
    deckCount: number;
    field: CardInst | null;
    units: (SnapUnit | null)[];
    fused: { slot: number; card: string; champion: number; until: number } | null;
    fusedOnce: string[];
  }[];
}
export interface Clash {
  attacker: number;
  blocker: number | null;
  toBlocker: number;
  toAttacker: number;
  toCore: number;
}
export type EventBody =
  | { type: 'start'; first: Side }
  | { type: 'mulligan'; side: Side; count: number }
  | { type: 'round'; round: number; token: Side }
  | { type: 'draw'; side: Side; inst?: CardInst }
  | { type: 'burn'; side: Side; inst?: CardInst }
  | { type: 'deckout'; side: Side }
  | { type: 'play'; side: Side; inst: CardInst; targets: string[] }
  | { type: 'summon'; side: Side; unit: number; slot: number; card: string }
  | { type: 'equip'; side: Side; unit: number; card: string }
  | { type: 'field'; side: Side; card: string }
  | { type: 'cast'; side: Side; item: number; card: string; targets: string[] }
  | { type: 'resolve'; side: Side; item: number; card: string; targets: string[]; boosted: boolean }
  | { type: 'countered'; side: Side; item: number; card: string }
  | { type: 'fizzle'; side: Side; item: number; card: string; reason: 'targets' | 'ward' }
  | { type: 'awaken'; side: Side; unit: number; card: string; from: string }
  | { type: 'fuse'; side: Side; unit: number; card: string; beast: number; beastCard: string; slot: number }
  | { type: 'revert'; side: Side; unit: number; card: string; from: string }
  | { type: 'reform'; side: Side; unit: number; card: string; slot: number; champion: number }
  | { type: 'fusionLost'; side: Side; card: string; slot: number }
  | { type: 'progress'; side: Side; unit: number; goal: GoalOn; count: number; need: number }
  | { type: 'attack'; side: Side; attackers: number[] }
  | { type: 'block'; side: Side; blocks: [number, number][] }
  | { type: 'clash'; side: Side; lanes: Clash[] }
  | { type: 'damage'; unit: number; amount: number; combat: boolean }
  | { type: 'core'; side: Side; amount: number; combat: boolean }
  | { type: 'barrier'; unit: number; combat: boolean }
  | { type: 'prevent'; unit: number; amount: number; combat: boolean }
  | { type: 'heal'; unit: number; amount: number }
  | { type: 'buff'; unit: number; atk: number; hp: number }
  | { type: 'keyword'; unit: number; keyword: Keyword }
  /** the other side tried to exhaust a champion in its highest form */
  | { type: 'steady'; unit: number }
  | { type: 'mark'; unit: number; mark: Mark; n: number }
  | { type: 'consume'; unit: number; mark: Mark; n: number }
  | { type: 'guard'; unit: number; amount: number }
  | { type: 'exhaust'; unit: number }
  | { type: 'trigger'; unit: number | null; side: Side; card: string }
  | { type: 'death'; unit: number; side: Side; card: string }
  | { type: 'return'; unit: number; side: Side; card: string }
  | { type: 'recall'; side: Side; card: string }
  | { type: 'reserve'; side: Side; amount: number }
  | { type: 'pass'; side: Side }
  | { type: 'bank'; side: Side; amount: number }
  | { type: 'arrive'; unit: number; card: string; name: string }
  | { type: 'phase'; phase: number; name: string; text: string; passive: string }
  | { type: 'outcome'; outcome: Outcome };
export type GameEvent = EventBody & { seq: number; rev: number; snap: Snap };
