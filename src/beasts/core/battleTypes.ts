/** Shapes of a battle. Plain data only, so a state can be stored, sent and replayed. */
import type { Affinity, MoveId, Rarity, SpeciesId, Stats, StatusId } from './types';

export type SideId = 0 | 1;
export type Slot = 0 | 1;
export type Mul = 'advantage' | 'resisted' | 'even';
export interface Fighter {
  uid: string;
  species: SpeciesId;
  nick: string;
  level: number;
  max: Stats;
  hp: number;
  energy: number;
  moves: MoveId[];
  st: Partial<Record<StatusId, number>>;
  wardAmt: number;
  wardDur: number;
  guard: number;
  dazeImm: number;
  charging: MoveId | null;
  /** the foe slot a charged technique was aimed at */ aim?: Slot;
  fainted: boolean;
  /** stance left before it breaks */ poise: number;
  poiseMax: number;
  /** turns it stays broken, the current one included */ broken: number;
  /** loses its next action */ stunned?: true;
  /** what its species, trait, charm, bond and boss rules add */ perks: string[];
  /** turns spent on the field since it came in */ since: number;
  /** came in this turn */ arrived?: true;
  /** has stood on the field in this battle */ fought?: true;
  /** a counter-switch: the next strike is stronger */ ready?: true;
  /** steps in front of its partner this turn */ cover?: true;
  /** struck this turn by this element of the other side, waiting for a partner's */ mark?: { aff: Affinity | 'neutral'; by: number };
  /** a second blow from the partner already landed this turn */ joined?: true;
  /** used its once-per-battle rescue perk */ rallied?: true;
  /** a boss that changed its element */ aff?: Affinity;
  boss?: { id: string; phase: number; acts: number };
  /** drawn in its rare colour */ rare?: true;
  /** a deep bond: outlasts one felling blow per battle (2 while that blow is still landing) */ loyal?: 1 | 2;
}
export interface Delayed {
  by: number;
  at: Slot;
  move: MoveId;
  turns: number;
  atk: number;
  same: boolean;
}
export interface Side {
  name: string;
  fighters: Fighter[];
  /** which fighter stands in each place; a place keeps its fallen fighter until someone takes over */ active: number[];
  items: Record<string, number>;
  itemsUsed: number;
  kind: 'player' | 'wild' | 'trainer' | 'duel';
  skill: number;
  fleeTries: number;
  delayed: Delayed[];
  switched: boolean;
  /** shared resonance, 0 to 100 */ res: number;
}
export type SideSetup = Pick<Side, 'name' | 'fighters' | 'items' | 'kind' | 'skill'>;
export type Timing = 'on' | 'auto' | 'off';
export interface Rules {
  wild: boolean;
  canBind: boolean;
  canFlee: boolean;
  itemLimit: number;
  alwaysFlee: boolean;
  rarity: Rarity;
  storageFull: boolean;
  maxTurns: number;
  /** creatures that may stand on a side at once */ size: 1 | 2;
  /** wild: who came from behind and begins with the advantage */ jump?: SideId;
  /** on: side 0 presses at the moment of impact; auto: every press counts as good; off: there are none */ timing: Timing;
}
export type Command =
  | { t: 'move'; slot: number; at?: Slot; ally?: true }
  | { t: 'brace' }
  | { t: 'cover' }
  | { t: 'joint'; at?: Slot }
  | { t: 'assist' }
  | { t: 'wait' }
  | { t: 'switch'; to: number }
  | { t: 'item'; item: string; target: number }
  | { t: 'bind'; seal: string; aff?: string; at?: Slot }
  | { t: 'flee' };
/** one command for each place on a side; a single command stands for the first place */
export type Orders = Command | Command[];
export interface Result {
  winner: SideId | 'draw';
  reason: 'defeat' | 'bound' | 'fled' | 'timeout' | 'forfeit';
  captured?: boolean;
  /** which wild creature was bound */ idx?: number;
}
export interface BattleState {
  v: 2;
  turn: number;
  rng: number;
  evSeq: number;
  sides: [Side, Side];
  phase: 'choose' | 'replace' | 'over';
  /** places waiting for a reserve */ need: [number[], number[]];
  result: Result | null;
  rules: Rules;
}
/** strike: 0 late, 1 good, 2 perfect. guard: 0 missed, 1 block, 2 perfect block, 3 dodge */
export type Grade = 0 | 1 | 2 | 3;
export type GuardRule = 'any' | 'block' | 'dodge';
interface At {
  side: SideId;
  /** index of the fighter on its side */ i: number;
}
export type EvBody =
  | { k: 'turn'; n: number }
  | ({ k: 'use'; move: MoveId; free: boolean; to: number[]; toSide: SideId } & At)
  | ({ k: 'charge'; move: MoveId } & At)
  | ({ k: 'miss'; move: MoveId; at: number } & At)
  | ({ k: 'beat'; n: number; kind: 'strike' | 'guard'; rule: GuardRule; move: MoveId } & At)
  | ({ k: 'timed'; kind: 'strike' | 'guard'; grade: Grade } & At)
  | ({
      k: 'hit';
      amount: number;
      absorbed: number;
      hp: number;
      max: number;
      mul: Mul;
      crit: boolean;
      n: number;
      of: number;
      move: MoveId;
      by: number;
    } & At)
  | ({ k: 'status'; status: StatusId; on: boolean } & At)
  | ({ k: 'heal'; amount: number; hp: number; by?: number } & At)
  | ({ k: 'ward'; amount: number } & At)
  | ({ k: 'guard'; pct: number } & At)
  | ({ k: 'energy'; delta: number; energy: number } & At)
  | { k: 'switch'; side: SideId; slot: number; from: number; to: number }
  | { k: 'send'; side: SideId; slot: number; idx: number }
  | ({ k: 'faint' } & At)
  | { k: 'item'; side: SideId; item: string; target: number }
  | { k: 'bind'; side: SideId; ok: boolean; p: number; seal: string; at: number }
  | { k: 'flee'; ok: boolean; p: number }
  | ({ k: 'brace' } & At)
  | ({ k: 'hold' } & At)
  | ({ k: 'delay'; move: MoveId } & At)
  | ({ k: 'tick'; status: StatusId; amount: number; hp: number } & At)
  | ({ k: 'daze' } & At)
  | ({ k: 'immune'; status: StatusId } & At)
  | ({ k: 'recoil'; amount: number; hp: number } & At)
  | ({ k: 'silenced'; move: MoveId } & At)
  | ({ k: 'cover' } & At)
  | ({ k: 'shield'; for: number } & At)
  | ({ k: 'counter' } & At)
  | ({ k: 'poise'; poise: number; max: number } & At)
  | ({ k: 'break'; lost: boolean } & At)
  | ({ k: 'mended'; poise: number; max: number } & At)
  | ({ k: 'stunned' } & At)
  | ({ k: 'combo'; combo: string } & At)
  | { k: 'joint'; side: SideId; i: number; with: number | null; combo: string; to: number[] }
  | { k: 'res'; side: SideId; value: number }
  | ({ k: 'perk'; perk: string } & At)
  | ({ k: 'phase'; phase: number } & At)
  | ({ k: 'shift'; aff: Affinity } & At)
  | { k: 'end'; winner: SideId | 'draw'; reason: Result['reason'] };
export type Ev = EvBody & { id: number };
