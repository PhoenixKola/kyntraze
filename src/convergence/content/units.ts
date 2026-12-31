/** The 40 draftable units (six of them the Rift host, riftUnits.ts): five signature heroes (base form), five celestial familiars and 30
 * inhabitants, constructs and corrupted creatures of the four realms. Pure data, no art imports. Stats are rank 1; ranks multiply HP/attack by RANK_STAT
 * and ability power by RANK_ABILITY. Every ability is a typed family plus parameters: the battle core runs the family once, the tooltip text is derived
 * from the same numbers. */
import { riftUnits } from './riftUnits';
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
export const RANK_STAT = [1, 1, 1.65, 2.5] as const;
export const RANK_ABILITY = [1, 1, 1.45, 2] as const;
export const ROLES: readonly Role[] = ['Vanguard', 'Duelist', 'Arcanist', 'Marksman', 'Warden', 'Weaver'];
export const ORIGINS: readonly Origin[] = ['Gloam', 'Ashen', 'Aetherfall', 'Paradox'];

export type Base = Omit<UnitDef, 'ability' | 'blurb' | 'counter' | 'target' | 'h'> & Partial<Pick<UnitDef, 'target' | 'h'>>;
const ab = (id: string, name: string, family: Family, power: number, windup: number, recover: number, p: AbilityParams = {}): Ability => ({
  id,
  name,
  family,
  power,
  windup,
  recover,
  p,
});
const U = (b: Base, ability: Ability, blurb: string, counter: string): UnitDef => ({
  target: 'nearest',
  h: 1.05,
  ...b,
  ability,
  blurb,
  counter,
});

export const UNITS: UnitDef[] = [
  /* ------------------------------------------------------------------ tier 1 */
  U(
    {
      id: 'aegis',
      name: 'Aegis Warden',
      tier: 1,
      origin: 'Aetherfall',
      role: 'Warden',
      foe: 'aegis',
      hp: 640,
      atk: 40,
      type: 'phys',
      armor: 45,
      resist: 30,
      range: 1,
      windup: 8,
      recover: 16,
      move: 11,
      energy: 40,
      h: 1.12,
    },
    ab('bulwark', 'Bulwark Rite', 'shield', 19, 8, 8, { mode: 'self', side: 0.6 }),
    'A brass-bound sentinel that holds the line.',
    'Low damage; it only shields what stands beside it. Burst the backline instead.',
  ),
  U(
    {
      id: 'lancer',
      name: 'Sky Lancer',
      tier: 1,
      origin: 'Aetherfall',
      role: 'Marksman',
      foe: 'sky_lancer',
      hp: 380,
      atk: 54,
      type: 'phys',
      armor: 20,
      resist: 15,
      range: 4,
      windup: 7,
      recover: 13,
      move: 10,
      energy: 20,
    },
    ab('volley', 'Triple Volley', 'volley', 115, 8, 8, { n: 3 }),
    'Rides the wind and picks foes off from the back.',
    'Fragile. A dive reaches it quickly, and a frontline absorbs the first volley.',
  ),
  U(
    {
      id: 'cantor',
      name: 'Choir Cantor',
      tier: 1,
      origin: 'Aetherfall',
      role: 'Weaver',
      foe: 'cantor',
      hp: 400,
      atk: 28,
      type: 'arcane',
      armor: 15,
      resist: 30,
      range: 3,
      windup: 8,
      recover: 14,
      move: 11,
      energy: 30,
    },
    ab('chorus', 'Mending Chorus', 'heal', 36, 9, 8, { mode: 'lowest', energy: 25 }),
    'Sings the wounded back to their feet.',
    'Heals one ally at a time; focus the target it heals or kill the Cantor.',
  ),
  U(
    {
      id: 'bruiser',
      name: 'Breaker Sentinel',
      tier: 1,
      origin: 'Ashen',
      role: 'Vanguard',
      foe: 'bruiser',
      hp: 700,
      atk: 44,
      type: 'phys',
      armor: 40,
      resist: 20,
      range: 1,
      windup: 10,
      recover: 18,
      move: 13,
      energy: 30,
      h: 1.2,
    },
    ab('shatter', 'Shatter Charge', 'knock', 150, 9, 10, { push: 1 }),
    'A slow armoured wall that throws foes back a step.',
    'Slow to arrive and its knockback needs open space behind the target.',
  ),
  U(
    {
      id: 'pursuer',
      name: 'Shardwalker',
      tier: 1,
      origin: 'Ashen',
      role: 'Duelist',
      foe: 'pursuer',
      hp: 500,
      atk: 50,
      type: 'phys',
      armor: 25,
      resist: 15,
      range: 1,
      windup: 7,
      recover: 14,
      move: 10,
      energy: 25,
    },
    ab('rend', 'Rending Claws', 'expose', 140, 8, 9, { status: { kind: 'expose', ticks: 80, pct: 25 } }),
    'A hunched patrol that tears armour open for the team.',
    'Its exposure ends after four seconds; spread damage so it never stacks on one foe.',
  ),
  U(
    {
      id: 'channeler',
      name: 'Shard Channeler',
      tier: 1,
      origin: 'Ashen',
      role: 'Arcanist',
      foe: 'channeler',
      hp: 370,
      atk: 40,
      type: 'arcane',
      armor: 10,
      resist: 30,
      range: 3,
      windup: 8,
      recover: 14,
      move: 11,
      energy: 25,
    },
    ab('cinder', 'Cinder Field', 'zone', 70, 9, 9, { radius: 1, pulses: 3, gap: 10 }),
    'Hovers behind the line and sets the ground burning.',
    'The field is a fixed patch; units that step out of it take nothing more.',
  ),
  U(
    {
      id: 'flanker',
      name: 'Rift Stalker',
      tier: 1,
      origin: 'Gloam',
      role: 'Duelist',
      foe: 'flanker',
      hp: 470,
      atk: 52,
      type: 'phys',
      armor: 20,
      resist: 15,
      range: 1,
      windup: 6,
      recover: 12,
      move: 8,
      energy: 25,
      target: 'farthest',
    },
    ab('rift_lunge', 'Rift Lunge', 'dash', 185, 7, 9, { mode: 'weakest', radius: 6 }),
    'A fast raider that ignores the front and goes for the weakest foe.',
    'It needs a free cell beside its victim; a packed backline denies the lunge.',
  ),
  U(
    {
      id: 'choir_line',
      name: 'Lineweaver',
      tier: 1,
      origin: 'Gloam',
      role: 'Marksman',
      foe: 'choir_line',
      hp: 360,
      atk: 46,
      type: 'arcane',
      armor: 15,
      resist: 25,
      range: 4,
      windup: 8,
      recover: 14,
      move: 10,
      energy: 25,
      h: 1.1,
    },
    ab('chill_note', 'Chill Note', 'root', 120, 8, 9, { status: { kind: 'slow', ticks: 60, pct: 35 } }),
    'Sings a thin note that drags one foe to half speed.',
    'Slows movement and recovery for three seconds only; ranged units barely care.',
  ),
  /* ------------------------------------------------------------------ tier 2 */
  U(
    {
      id: 'scribe',
      name: 'Halo Scribe',
      tier: 2,
      origin: 'Aetherfall',
      role: 'Arcanist',
      foe: 'halo_scribe',
      hp: 360,
      atk: 42,
      type: 'arcane',
      armor: 15,
      resist: 25,
      range: 3,
      windup: 8,
      recover: 14,
      move: 10,
      energy: 20,
    },
    ab('nova', 'Halo Nova', 'burst', 190, 10, 8, { radius: 1, center: 'target', splash: 0.6 }),
    'Writes a halo of light that scorches whole clusters.',
    'Punishes clumps; stagger the formation so one burst hits fewer units.',
  ),
  U(
    {
      id: 'sigil',
      name: 'Halo Sigil',
      tier: 2,
      origin: 'Aetherfall',
      role: 'Weaver',
      foe: 'halo_sigil',
      hp: 490,
      atk: 34,
      type: 'arcane',
      armor: 15,
      resist: 35,
      range: 3,
      windup: 8,
      recover: 14,
      move: 10,
      energy: 40,
      h: 0.95,
    },
    ab('attune', 'Attunement', 'energize', 0, 8, 8, { n: 3, radius: 3, energy: 45 }),
    'A living seal that hurries its neighbours toward their casts.',
    'No damage of its own; the team it feeds is the threat. Kill it first.',
  ),
  U(
    {
      id: 'choir_cone',
      name: 'Conekeeper',
      tier: 2,
      origin: 'Gloam',
      role: 'Marksman',
      foe: 'choir_cone',
      hp: 400,
      atk: 48,
      type: 'phys',
      armor: 20,
      resist: 20,
      range: 3,
      windup: 8,
      recover: 14,
      move: 10,
      energy: 30,
    },
    ab('resonant_push', 'Resonant Push', 'knock', 130, 8, 9, { push: 1 }),
    'Its sound shoves a foe back a step before it can strike.',
    'Pushing needs open space behind the target, and the shoved unit simply walks back.',
  ),
  U(
    {
      id: 'choir_ring',
      name: 'Ringkeeper',
      tier: 2,
      origin: 'Gloam',
      role: 'Weaver',
      foe: 'choir_ring',
      hp: 460,
      atk: 30,
      type: 'arcane',
      armor: 25,
      resist: 35,
      range: 3,
      windup: 9,
      recover: 14,
      move: 10,
      energy: 35,
    },
    ab('ring_ward', 'Ring Ward', 'shield', 30, 9, 8, { mode: 'ally', side: 0.5 }),
    'Raises a ring of ward around its most wounded friend.',
    "The ward expires after eight seconds and is capped at half of a unit's HP.",
  ),
  U(
    {
      id: 'rift_mimic',
      name: 'Rift Mimic',
      tier: 2,
      origin: 'Paradox',
      role: 'Duelist',
      foe: 'rift_mimic',
      hp: 520,
      atk: 55,
      type: 'phys',
      armor: 30,
      resist: 20,
      range: 1,
      windup: 6,
      recover: 13,
      move: 9,
      energy: 25,
    },
    ab('echo_slash', 'Echoing Slash', 'strike', 110, 7, 9, { hits: 2, splash: 0 }),
    'Strikes once, then again as the echo catches up.',
    'Both hits land on one target; shields and armour blunt each hit separately.',
  ),
  U(
    {
      id: 'phase_harrier',
      name: 'Phase Harrier',
      tier: 2,
      origin: 'Paradox',
      role: 'Marksman',
      foe: 'phase_harrier',
      hp: 410,
      atk: 52,
      type: 'arcane',
      armor: 15,
      resist: 25,
      range: 4,
      windup: 7,
      recover: 13,
      move: 9,
      energy: 25,
      h: 0.95,
    },
    ab('phase_snare', 'Phase Snare', 'root', 110, 8, 9, { status: { kind: 'root', ticks: 40, pct: 0 } }),
    'Pins a foe in place for two seconds with a phased bolt.',
    'A rooted unit can still fight what is in range; keep your carry out of its reach.',
  ),
  /* ------------------------------------------------------------------ tier 3 */
  U(
    {
      id: 'citadel_bulwark',
      name: 'Citadel Bulwark',
      tier: 3,
      origin: 'Aetherfall',
      role: 'Vanguard',
      foe: 'citadel_bulwark',
      hp: 880,
      atk: 48,
      type: 'phys',
      armor: 55,
      resist: 35,
      range: 1,
      windup: 9,
      recover: 18,
      move: 12,
      energy: 35,
      h: 1.2,
    },
    ab('anchor_slam', 'Anchoring Slam', 'root', 130, 9, 10, { status: { kind: 'root', ticks: 30, pct: 0 } }),
    'A walking bastion that nails its target to the floor.',
    'Very slow to threaten anything; ranged damage walks around it.',
  ),
  U(
    {
      id: 'singularity_husk',
      name: 'Singularity Husk',
      tier: 3,
      origin: 'Gloam',
      role: 'Warden',
      foe: 'singularity_husk',
      hp: 800,
      atk: 42,
      type: 'arcane',
      armor: 40,
      resist: 45,
      range: 1,
      windup: 9,
      recover: 16,
      move: 12,
      energy: 35,
      h: 1.1,
    },
    ab('gravity_well', 'Gravity Well', 'zone', 45, 9, 9, {
      radius: 1,
      center: 'self',
      pulses: 4,
      gap: 10,
      status: { kind: 'slow', ticks: 24, pct: 40 },
    }),
    'A collapsed core whose pull drags every foe near it to a crawl.',
    'The well sits on the Husk; fight it from range and its slow never lands.',
  ),
  U(
    {
      id: 'sov_anchor',
      name: 'Sovereign Anchor',
      tier: 3,
      origin: 'Paradox',
      role: 'Warden',
      foe: 'sov_anchor',
      hp: 760,
      atk: 40,
      type: 'phys',
      armor: 45,
      resist: 40,
      range: 1,
      windup: 9,
      recover: 16,
      move: 12,
      energy: 35,
    },
    ab('anchor_hold', 'Anchor Hold', 'root', 60, 9, 10, { radius: 1, center: 'self', status: { kind: 'root', ticks: 30, pct: 0 } }),
    'Drops a chain that holds every foe beside it for a moment.',
    'It holds only the units already adjacent; ranged foes are untouched.',
  ),
  U(
    {
      id: 'sov_arm',
      name: 'Sovereign Arm',
      tier: 3,
      origin: 'Ashen',
      role: 'Duelist',
      foe: 'sov_arm',
      hp: 600,
      atk: 64,
      type: 'phys',
      armor: 30,
      resist: 25,
      range: 1,
      windup: 7,
      recover: 14,
      move: 9,
      energy: 30,
      h: 1.1,
    },
    ab('great_cleave', 'Great Cleave', 'strike', 200, 8, 10, { splash: 0.8 }),
    'A severed reach that cleaves the target and almost as hard beside it.',
    'Spread out the front; the cleave only hits what is adjacent to the target.',
  ),
  /* ------------------------------------------------------------------ tier 4 */
  U(
    {
      id: 'mirror_tyrant',
      name: 'Mirror Tyrant',
      tier: 4,
      origin: 'Paradox',
      role: 'Vanguard',
      foe: 'mirror_tyrant',
      hp: 1050,
      atk: 60,
      type: 'phys',
      armor: 50,
      resist: 45,
      range: 1,
      windup: 8,
      recover: 16,
      move: 11,
      energy: 30,
      h: 1.35,
    },
    ab('shatterglass', 'Shatterglass Sweep', 'spin', 150, 8, 10, { status: { kind: 'expose', ticks: 60, pct: 20 } }),
    'Sweeps every adjacent foe and leaves their guard cracked.',
    'Needs foes adjacent; kite it with ranged units and it spins at nothing.',
  ),
  U(
    {
      id: 'sov_head',
      name: 'Sovereign Head',
      tier: 4,
      origin: 'Paradox',
      role: 'Arcanist',
      foe: 'sov_head',
      hp: 640,
      atk: 66,
      type: 'arcane',
      armor: 20,
      resist: 45,
      range: 3,
      windup: 9,
      recover: 15,
      move: 10,
      energy: 30,
    },
    ab('thought_shards', 'Thought Shards', 'summon', 0, 9, 9, { summon: 'shard', ttl: 160, cap: 2, count: 1 }),
    'Throws off a sliver of itself that fights for a short while.',
    'Its shards are fragile and expire after eight seconds; they never count as survivors.',
  ),
  /* ------------------------------------------------------------------ tier 5 */
  U(
    {
      id: 'castellan',
      name: 'Castellan',
      tier: 5,
      origin: 'Ashen',
      role: 'Vanguard',
      foe: 'castellan',
      hp: 1130,
      atk: 62,
      type: 'phys',
      armor: 58,
      resist: 42,
      range: 1,
      windup: 10,
      recover: 18,
      move: 14,
      energy: 30,
      h: 1.6,
    },
    ab('siege_quake', 'Siege Quake', 'burst', 210, 10, 10, {
      radius: 2,
      center: 'self',
      splash: 1,
      status: { kind: 'slow', ticks: 40, pct: 30 },
    }),
    'A walking keep whose stomp shakes everything within two cells.',
    'Painfully slow; fight it at range and its quake reaches nothing.',
  ),
  U(
    {
      id: 'oathkeeper',
      name: 'Oathkeeper',
      tier: 5,
      origin: 'Ashen',
      role: 'Warden',
      foe: 'oathkeeper',
      hp: 960,
      atk: 50,
      type: 'phys',
      armor: 46,
      resist: 46,
      range: 1,
      windup: 9,
      recover: 16,
      move: 12,
      energy: 35,
      h: 1.5,
    },
    ab('oath_ward', 'Oath Ward', 'shield', 16, 9, 9, { mode: 'area', radius: 3, side: 1 }),
    'Binds the whole line to a shared ward.',
    'The ward is spread thin and expires; burst through it before it lands.',
  ),
  U(
    {
      id: 'regent',
      name: 'Regent',
      tier: 5,
      origin: 'Gloam',
      role: 'Weaver',
      foe: 'regent',
      hp: 1060,
      atk: 62,
      type: 'arcane',
      armor: 40,
      resist: 55,
      range: 3,
      windup: 10,
      recover: 16,
      move: 11,
      energy: 35,
      h: 1.5,
    },
    ab('court_phantoms', 'Court Phantoms', 'summon', 0, 10, 10, { summon: 'phantom', ttl: 180, cap: 3, count: 2 }),
    'Calls two phantoms of its court to stand in the way.',
    'Phantoms are weak, vanish after nine seconds and never decide the round.',
  ),
  U(
    {
      id: 'chronophage',
      name: 'Chronophage',
      tier: 5,
      origin: 'Paradox',
      role: 'Weaver',
      foe: 'chronophage',
      hp: 1000,
      atk: 56,
      type: 'arcane',
      armor: 35,
      resist: 55,
      range: 2,
      windup: 10,
      recover: 16,
      move: 12,
      energy: 40,
      h: 1.5,
    },
    ab('borrowed_time', 'Borrowed Time', 'energize', 0, 10, 10, { n: 8, radius: 4, energy: 45 }),
    'Devours a moment and hands it to every ally nearby.',
    'It does nothing alone; an uneven team gains little from the surge.',
  ),
  /* ------------------------------------------------------------------ heroes and familiars */
  U(
    {
      id: 'kai',
      name: 'Kai',
      tier: 2,
      origin: 'Ashen',
      role: 'Duelist',
      hero: 'kai',
      hp: 560,
      atk: 62,
      type: 'phys',
      armor: 30,
      resist: 20,
      range: 1,
      windup: 6,
      recover: 14,
      move: 9,
      energy: 30,
      h: 1.06,
    },
    ab('rupture', 'Solar Rupture', 'strike', 240, 8, 10, { splash: 0.5 }),
    'The Fracture Walker. Fast, direct, hits hard.',
    'Brawls at the front; a shield wall or a stun interrupts his cadence.',
  ),
  U(
    {
      id: 'ren',
      name: 'Ren',
      tier: 3,
      origin: 'Gloam',
      role: 'Vanguard',
      hero: 'ren',
      hp: 720,
      atk: 56,
      type: 'phys',
      armor: 40,
      resist: 25,
      range: 1,
      windup: 6,
      recover: 16,
      move: 10,
      energy: 30,
      h: 1.1,
    },
    ab('cyclone', 'Crimson Cyclone', 'spin', 170, 8, 10, { selfHeal: 8 }),
    'Burns brighter the closer the fight.',
    'Needs foes adjacent to cast; spread targets and use ranged damage.',
  ),
  U(
    {
      id: 'sora',
      name: 'Sora',
      tier: 3,
      origin: 'Aetherfall',
      role: 'Marksman',
      hero: 'sora',
      hp: 430,
      atk: 58,
      type: 'arcane',
      armor: 20,
      resist: 30,
      range: 4,
      windup: 8,
      recover: 14,
      move: 10,
      energy: 25,
      h: 1.06,
    },
    ab('beam', 'Azure Beam', 'bolt', 265, 12, 10, { pierce: 0.5 }),
    'Calm, precise, and far from the front.',
    'The long windup can be broken by a stun, and a dive reaches her quickly.',
  ),
  U(
    {
      id: 'vex',
      name: 'Vex',
      tier: 4,
      origin: 'Paradox',
      role: 'Arcanist',
      hero: 'vex',
      hp: 570,
      atk: 64,
      type: 'arcane',
      armor: 25,
      resist: 30,
      range: 2,
      windup: 7,
      recover: 13,
      move: 9,
      energy: 35,
      h: 1.06,
    },
    ab('rift', 'Rift Snare', 'root', 150, 9, 10, { status: { kind: 'stun', ticks: 30, pct: 0 }, splash: 0.6 }),
    'Two blades, one rift, no wasted motion.',
    'The stun is brief and he has little health; trade a frontliner into him.',
  ),
  U(
    {
      id: 'kit',
      name: 'Ember Kit',
      tier: 2,
      origin: 'Paradox',
      role: 'Duelist',
      familiar: 'fox',
      foe: 'fam-fox',
      hp: 480,
      atk: 56,
      type: 'phys',
      armor: 25,
      resist: 25,
      range: 1,
      windup: 6,
      recover: 12,
      move: 8,
      energy: 25,
      h: 0.95,
    },
    ab('ember_pounce', 'Ember Pounce', 'dash', 180, 7, 9, { mode: 'strongest', radius: 5 }),
    'A fox of cinders that pounces on whoever hits hardest.',
    'Needs a free cell beside the target; a tight cluster blocks the pounce.',
  ),
  U(
    {
      id: 'fledgling',
      name: 'Dawn Fledgling',
      tier: 3,
      origin: 'Ashen',
      role: 'Weaver',
      familiar: 'phoenix',
      foe: 'fam-phoenix',
      hp: 520,
      atk: 38,
      type: 'arcane',
      armor: 20,
      resist: 40,
      range: 3,
      windup: 8,
      recover: 14,
      move: 9,
      energy: 30,
      h: 1.1,
    },
    ab('dawn_mend', 'Dawn Mend', 'heal', 18, 9, 9, { mode: 'area', radius: 2 }),
    'A fledgling phoenix whose light mends everyone close by.',
    'Heals only allies within two cells of it; a scattered team gets little.',
  ),
  U(
    {
      id: 'wyrmling',
      name: 'Solar Wyrmling',
      tier: 4,
      origin: 'Aetherfall',
      role: 'Arcanist',
      familiar: 'dragon',
      foe: 'fam-dragon',
      hp: 620,
      atk: 58,
      type: 'arcane',
      armor: 25,
      resist: 40,
      range: 3,
      windup: 10,
      recover: 14,
      move: 10,
      energy: 30,
      h: 1.15,
    },
    ab('solar_breath', 'Solar Breath', 'burst', 200, 12, 10, { radius: 2, center: 'target', splash: 0.7 }),
    'A young dragon whose breath sprawls over two cells.',
    'The long windup is its weakness: a stun or a dive stops the breath.',
  ),
  U(
    {
      id: 'guardian',
      name: 'Abyssal Warden',
      tier: 4,
      origin: 'Gloam',
      role: 'Warden',
      familiar: 'guardian',
      foe: 'fam-guardian',
      hp: 980,
      atk: 50,
      type: 'phys',
      armor: 50,
      resist: 45,
      range: 1,
      windup: 9,
      recover: 16,
      move: 11,
      energy: 35,
      h: 1.2,
    },
    ab('abyssal_gaze', 'Abyssal Gaze', 'expose', 60, 9, 10, { radius: 2, center: 'self', status: { kind: 'expose', ticks: 100, pct: 25 } }),
    'A bound guardian whose gaze strips the guard of every foe near it.',
    'Only foes within two cells are exposed; keep carries back.',
  ),
  // B66: Astra, Gravity Sovereign, and Orvath, the Celestial Leviathan: a backline controller and a separately recruitable front-line coil
  U(
    {
      id: 'astra',
      name: 'Astra',
      tier: 4,
      origin: 'Aetherfall',
      role: 'Arcanist',
      hero: 'astra',
      hp: 560,
      atk: 54,
      type: 'arcane',
      armor: 25,
      resist: 35,
      range: 3,
      windup: 9,
      recover: 14,
      move: 10,
      energy: 30,
      h: 1.08,
    },
    ab('gravity_crush', 'Gravity Crush', 'root', 190, 9, 10, { status: { kind: 'slow', ticks: 40, pct: 35 }, splash: 0.6 }),
    'A gravity sovereign who bends the line: her crush slows the target and what stands beside it.',
    'The slow is short and she has little health; dive her backline or stun the windup.',
  ),
  U(
    {
      id: 'leviathan',
      name: 'Orvath',
      tier: 3,
      origin: 'Aetherfall',
      role: 'Warden',
      familiar: 'orvath',
      foe: 'fam-orvath',
      hp: 780,
      atk: 40,
      type: 'phys',
      armor: 40,
      resist: 40,
      range: 1,
      windup: 9,
      recover: 16,
      move: 11,
      energy: 30,
      h: 1.15,
    },
    ab('leviathan_coil', 'Leviathan Coil', 'root', 130, 9, 12, { status: { kind: 'root', ticks: 24, pct: 0 }, splash: 0.4 }),
    'A celestial serpent that coils the nearest foe in place and guards the line it holds.',
    'The root is brief and only one foe is held; spread your carries and burst it down.',
  ),
];
UNITS.push(...riftUnits(U, ab));
export const UNIT = Object.fromEntries(UNITS.map(u => [u.id, u])) as Record<string, UnitDef>;
export const TIER_COUNT = [0, 24, 20, 16, 12, 9] as const;

/** conjured fighters: never recruitable, never counted as survivors or toward traits */
export interface SummonDef extends UnitDef {
  hpPct: number;
  atkPct: number;
}
const S = (
  id: string,
  name: string,
  art: string,
  hpPct: number,
  atkPct: number,
  range: number,
  windup: number,
  recover: number,
  move: number,
  type: DmgType,
): SummonDef => ({
  id,
  name,
  tier: 1,
  origin: 'Paradox',
  role: 'Duelist',
  foe: art,
  summon: true,
  hp: 0,
  atk: 0,
  type,
  armor: 10,
  resist: 10,
  range,
  target: 'nearest',
  windup,
  recover,
  move,
  energy: 0,
  h: 0.8,
  hpPct,
  atkPct,
  ability: ab(`${id}_none`, name, 'strike', 0, 1, 1),
  blurb: 'A conjured fighter that fades when its time runs out.',
  counter: 'Fragile and short-lived.',
});
export const SUMMONS: Record<string, SummonDef> = {
  shard: S('shard', 'Thought Shard', 'halo_sigil', 45, 55, 2, 8, 14, 10, 'arcane'),
  shardling: S('shardling', 'Shardling', 'shardling', 30, 60, 1, 6, 12, 7, 'arcane'),
  phantom: S('phantom', 'Court Phantom', 'choir_line', 35, 45, 1, 8, 14, 10, 'phys'),
};
export const defOf = (id: string): UnitDef => UNIT[id] ?? SUMMONS[id];
