/** What a Convergence unit and its ability are made of. */
export type Role = 'Vanguard' | 'Duelist' | 'Arcanist' | 'Marksman' | 'Warden' | 'Weaver';
export type Origin = 'Gloam' | 'Ashen' | 'Aetherfall' | 'Paradox';
export type DmgType = 'phys' | 'arcane';
export type Family =
  | 'strike'
  | 'spin'
  | 'dash'
  | 'bolt'
  | 'volley'
  | 'burst'
  | 'shield'
  | 'heal'
  | 'root'
  | 'knock'
  | 'summon'
  | 'energize'
  | 'expose'
  | 'zone'
  | 'brand';
export type Policy = 'nearest' | 'weakest' | 'strongest' | 'farthest';
export interface Status {
  kind: 'root' | 'slow' | 'stun' | 'expose';
  ticks: number;
  pct?: number;
}
export interface AbilityParams {
  /** share of the main damage dealt to foes beside the target (strike, burst) */ splash?: number;
  /** extra damage instances on the same target (strike) */ hits?: number /** share of armor and resistance ignored */;
  pierce?: number;
  /** targets (volley, energize, shield allies) */ n?: number /** cells around the centre (burst, zone, area modes) */;
  radius?: number;
  center?: 'target' | 'self';
  /** shield: self + adjacent, one wounded ally and its neighbours, or every ally in the radius */ mode?:
    | 'self'
    | 'ally'
    | 'area'
    | 'wide'
    | 'lowest'
    | 'weakest'
    | 'strongest';
  status?: Status /** knockback cells */;
  push?: number /** self heal in percent of max HP (spin) */;
  selfHeal?: number /** energy granted (heal, energize) */;
  energy?: number;
  /** summons: definition, lifetime in ticks, simultaneous cap, count per cast */ summon?: string;
  ttl?: number;
  cap?: number;
  count?: number;
  /** zone pulses and the gap between them in ticks */ pulses?: number;
  gap?: number /** share of the shield or heal on the neighbours of the target */;
  side?: number;
  /** knock: drags the farthest foe within this many cells to the caster's side */ pull?: number;
  /** bolt: share of the damage dealt that heals the most wounded ally */ mend?: number;
  /** burst: falls on the farthest foe within this many cells, over everyone in between */ lob?: number;
  /** burst: energy taken from every foe it hits */ drain?: number;
}
export interface Ability {
  id: string;
  name: string;
  family: Family /** percent of attack (damage) or of max HP (heal/shield) */;
  power: number;
  windup: number;
  recover: number;
  p: AbilityParams;
}
export interface UnitDef {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  origin: Origin;
  role: Role;
  hero?: string;
  familiar?: string;
  foe?: string;
  summon?: boolean;
  /** the ability icon under art/convergence/abilities (default: the unit id) */ icon?: string;
  hp: number;
  atk: number;
  type: DmgType;
  armor: number;
  resist: number;
  range: number;
  target: Policy;
  /** ticks (20 per second): attack windup to impact, recovery after, ticks to cross one cell, starting energy */ windup: number;
  recover: number;
  move: number;
  energy: number;
  /** display height in cell widths, feet to crown */ h: number;
  ability: Ability;
  /** young that crawl out where it falls: summons, so they hold the field but never keep a lost team alive */ hatch?: {
    summon: string;
    n: number;
    ttl: number;
  };
  blurb: string;
  counter: string;
}
