/** The state of one Convergence match as plain data. */
import type { BattleResult, BattleSpec } from './battle/shared';

export type Seat = number;
export interface Piece {
  uid: number;
  def: string;
  rank: 1 | 2 | 3 /** relic instance ids */;
  gear: number[];
}
export type RewardOption = { kind: 'aether'; n: number } | { kind: 'relic'; relic: string };
export type Pending = { kind: 'reward'; neutral: string; options: RewardOption[] } | { kind: 'doctrine'; options: string[]; round: number };
export interface SeatState {
  id: Seat;
  human: boolean;
  integrity: number;
  aether: number;
  level: number;
  xp: number;
  pieces: Record<number, Piece>;
  board: Record<number, number>;
  bench: (number | null)[];
  shop: (string | null)[];
  locked: boolean;
  wins: number;
  losses: number;
  streak: { kind: 'win' | 'loss' | null; n: number };
  shopSeq: number;
  inventory: number[];
  doctrines: string[];
  pending: Pending[];
  eliminated: boolean;
  freeUsed: boolean;
  out: number;
}
export interface PairOutcome {
  a: Seat;
  b: Seat | null;
  echo: boolean;
  winner: Seat | null;
  reason: BattleResult['reason'];
  hash: number;
  ticks: number;
  survivors: [number, number];
  damage: [number, number];
  neutral: string | null;
}
export interface RoundResult {
  round: number;
  kind: 'neutral' | 'pvp';
  foe: Seat | null;
  neutral: string | null;
  echo: boolean;
  winner: Seat | null;
  reason: BattleResult['reason'];
  hash: number;
  damage: number[];
  income: number[];
  survivors: [number, number];
  ticks: number;
  pairs: PairOutcome[];
}
export interface Match {
  v: 2;
  rules: string;
  seed: number;
  round: number;
  /** the short tournament, see pace.ts */ short?: true;
  /** which encounters the Rift host has taken, see pace.ts */ rift?: number;
  roundCap: number;
  phase: 'prep' | 'combat' | 'over';
  seats: SeatState[];
  pool: Record<string, number>;
  nextUid: number;
  relics: Record<number, string>;
  nextRelic: number;
  last: RoundResult | null;
  history: RoundResult[];
  outcome: PairOutcome[] | null;
  winner: Seat | null;
  placements: Seat[];
  botSeq: number;
  eliminations: number;
  /** the exact specs and seed of every fight of the round being resolved, so any pairing can be replayed to the same hash */ fights: FightLog[];
  /** online only: a server-side secret that seeds the fights, so the fight seeds sent to clients reveal nothing about the shop stream */ fightKey?: number;
}
export interface FightLog {
  a: Seat;
  b: Seat | null;
  neutral: string | null;
  specs: BattleSpec[];
  seed: number;
}
export type Loc = { bench: number } | { cell: number };
export type Done = { ok: true } | { ok: false; reason: string };
