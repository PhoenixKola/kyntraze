/** Fracture Beasts shared types. Pure data shapes: no Phaser, no DOM, no clocks. */
export type Affinity = 'flame' | 'tide' | 'verdant' | 'stone' | 'storm' | 'umbral';
export type MoveAffinity = Affinity | 'neutral';
export type Role = 'assault' | 'bulwark' | 'support' | 'control' | 'swift';
export type StatKey = 'hp' | 'pow' | 'grd' | 'spi' | 'spd';
export type Stats = Record<StatKey, number>;
export type ZoneId = 'haven' | 'canopy' | 'ashen' | 'basin' | 'spire' | 'quarry' | 'rift' | 'heart';
export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'legend';
export type StatusId = 'scorch' | 'snare' | 'daze' | 'ward' | 'exposed' | 'mend' | 'silence';
export type Talent = 'fracture' | 'mistguide' | 'trailsight' | 'wade' | 'glide' | 'lumen';
export type SpeciesId = string;
export type MoveId = string;

export type Effect =
  | { k: 'inflict'; status: StatusId; chance: number; dur: number; to: 'foe' | 'self' }
  | { k: 'heal'; pct: number }
  | { k: 'cleanse' }
  | { k: 'guard'; pct: number }
  | { k: 'energy'; amount: number; to: 'foe' | 'self' }
  | { k: 'drain'; pct: number }
  | { k: 'recoil'; pct: number }
  | { k: 'ward'; pct: number; dur: number }
  | { k: 'pursuit' }
  | { k: 'finisher'; below: number };
export interface MoveDef {
  id: MoveId;
  name: string;
  aff: MoveAffinity;
  cat: 'phys' | 'spirit' | 'status';
  power: number;
  acc: number;
  cost: number;
  prio: number;
  hits?: number;
  /** two-turn move: the first turn charges (and may guard), the second strikes */
  charge?: boolean /** damage lands at the end of the turn after this many turns */;
  delay?: number;
  /** strikes both foes, each for less */ spread?: boolean;
  /** a boss attack that gathers for a turn */ great?: boolean;
  /** only a fully evolved family or an echo learns this */ signature?: boolean;
  effects: Effect[];
  text: string;
}
export interface SpeciesDef {
  id: SpeciesId;
  name: string;
  family: string;
  stage: 1 | 2 | 3;
  aff: Affinity;
  role: Role;
  rarity: Rarity;
  base: Stats;
  to?: SpeciesId;
  from?: SpeciesId;
  evo?: { level: number; bond?: number; zone?: ZoneId };
  learn: { level: number; move: MoveId }[];
  signature?: MoveId;
  talent?: Talent;
  habitat: ZoneId[];
  temperament: string;
  blurb: string;
  hint: string /** frame art id under art/beasts */;
  art: string;
  scale: number;
}
export interface Creature {
  uid: string;
  species: SpeciesId;
  nick: string;
  level: number;
  xp: number;
  bond: number;
  hp: number;
  moves: MoveId[];
  known: MoveId[];
  fav: boolean;
  lock: boolean;
  caught: ZoneId | 'gift' | 'starter' | 'trial';
  evoReady: boolean;
  deferred: boolean;
  /** met in its rare colour; kept through every evolution */ rare?: true;
  /** nature it was born with; without one it follows from the creature itself */ trait?: string;
  /** the charm it holds */ charm?: string;
}
export const AFFINITIES: Affinity[] = ['flame', 'verdant', 'stone', 'storm', 'tide', 'umbral'];
export const ZONES: ZoneId[] = ['haven', 'canopy', 'ashen', 'basin', 'spire', 'quarry', 'rift', 'heart'];
