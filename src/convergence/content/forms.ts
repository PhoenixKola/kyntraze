/** B58: the canonical transformations (B66: five heroes, 16 forms with the base forms, 11 transformations) and the five Overdrive fusions. Pure data, no art imports. A hero's Resonance fills from real combat (see battle.ts), and each form
 *  changes its tactical behaviour: ability family, range, cadence and a bounded stat multiplier. Stage 0 is the base unit in units.ts. Multipliers are relative to the rank-scaled base stats and never stack with each other. */
import { characters } from '../../characters/catalog';
import type { Ability, AbilityParams, Family, UnitDef } from './units';
import type { Mods } from './mods';

/** registry-validated id: any registered hero, not a finite union */
export type HeroId = string;
export type FamId = string;
/** canonical companion of each hero (from src/characters) */
export const FAM_OF = Object.fromEntries(characters.forMode('convergence').map(c => [c.id, c.companion.id])) as Record<string, FamId>;
/** Convergence-local adapter: the recruitable unit that stands for each companion (a unit id is not a companion id) */
export const FAM_UNIT: Record<string, string> = {
  dragon: 'wyrmling',
  fox: 'kit',
  phoenix: 'fledgling',
  guardian: 'guardian',
  orvath: 'leviathan',
};
/** the hero units are recruited under their canonical hero id */
export const HERO_OF_UNIT: Record<string, HeroId> = Object.fromEntries(characters.forMode('convergence').map(c => [c.id, c.id]));

export interface FormDef {
  id: string;
  name: string;
  hero: HeroId;
  stage: number;
  /** Resonance (0..100) at which this form is entered */ need: number;
  hpMul: number;
  atkMul: number;
  armor: number;
  resist: number;
  ability: Ability;
  range?: number;
  windup?: number;
  recover?: number;
  move?: number;
  mods?: Partial<Mods>;
  /** the public art folder for this form (east sheet set) */ art: string;
  blurb: string;
  counter: string;
}
export const RES = {
  /** Resonance per basic hit the hero lands */ hit: 4,
  /** per ability that actually resolved */ cast: 12,
  /** per percent of max HP lost to a single hit, capped per hit */ taken: 0.5,
  takenCap: 6,
};
export const BOND = { famHit: 5, famCast: 16, heroHit: 2, heroCast: 5, full: 100 };
/** logical Overdrive length (ticks, 20 per second) and how long a blocked return waits before the familiar stays out for the round */
export const OD_TICKS = 120,
  REFORM_WAIT = 60,
  FORM_TICKS = 14,
  ARRIVE_TICKS = 9;
/** Overdrive only borrows power for six seconds: attack and cadence, nothing else */
export const OD_ATK = 1.15,
  OD_RECOVER = 0.15;

const ab = (id: string, name: string, family: Family, power: number, windup: number, recover: number, p: AbilityParams = {}): Ability => ({
  id,
  name,
  family,
  power,
  windup,
  recover,
  p,
});
const F = (
  hero: HeroId,
  stage: number,
  id: string,
  name: string,
  art: string,
  need: number,
  mul: [number, number],
  ability: Ability,
  blurb: string,
  counter: string,
  extra: Partial<FormDef> = {},
): FormDef => ({ id, name, hero, stage, need, hpMul: mul[0], atkMul: mul[1], armor: 0, resist: 0, ability, art, blurb, counter, ...extra });

/** stage 0 keeps the ability in units.ts; its entry only names the form and its art */
export const HERO_FORMS: Record<string, FormDef[]> = {
  kai: [
    F(
      'kai',
      0,
      'kai_base',
      'Comet Fists',
      'kai',
      0,
      [1, 1],
      ab('rupture', 'Solar Rupture', 'strike', 240, 8, 10, { splash: 0.5 }),
      'Close-range comet strikes.',
      'A shield wall or a stun interrupts his cadence.',
    ),
    F(
      'kai',
      1,
      'kai_flarebound',
      'Flarebound',
      'kai-f1',
      40,
      [1.12, 1.12],
      ab('flare_cleave', 'Flare Cleave', 'strike', 250, 7, 10, { splash: 0.9 }),
      'A directional cleave: the target and nearly as hard on every foe beside it.',
      'Spread the front line; the cleave only reaches cells adjacent to the target.',
      { move: 8 },
    ),
    F(
      'kai',
      2,
      'kai_cometheart',
      'Cometheart',
      'kai-f2',
      70,
      [1.25, 1.28],
      ab('comet_burst', 'Comet Burst', 'burst', 290, 11, 10, { radius: 1, center: 'target', splash: 0.75 }),
      'A committed burst through the cells around his target. The long windup is the price.',
      'Stun or push him during the windup; the burst needs a target in reach.',
      { armor: 6 },
    ),
    F(
      'kai',
      3,
      'kai_stillfire',
      'Stillfire Apex',
      'kai-f3',
      100,
      [1.4, 1.45],
      ab('still_strike', 'Stillfire Strike', 'bolt', 340, 9, 9, { pierce: 0.6 }),
      'Calm and exact: one armour-piercing finishing strike that punishes the wounded.',
      'He hits one foe at a time; a high-HP frontline outlasts the single strike.',
      { armor: 8, resist: 8, mods: { lowPct: 25 } },
    ),
  ],
  ren: [
    F(
      'ren',
      0,
      'ren_base',
      'Feral Pressure',
      'ren',
      0,
      [1, 1],
      ab('cyclone', 'Crimson Cyclone', 'spin', 170, 8, 10, { selfHeal: 8 }),
      'Feral melee pressure.',
      'Needs foes adjacent to cast; spread targets and use ranged damage.',
    ),
    F(
      'ren',
      1,
      'ren_ascendant',
      'Crimson Ascendant',
      'ren-f1',
      45,
      [1.15, 1.12],
      ab('crimson_follow', 'Crimson Follow-up', 'expose', 190, 8, 9, { status: { kind: 'expose', ticks: 100, pct: 25 } }),
      'Marks one foe and leaves it exposed so the whole team follows up.',
      'The mark lasts five seconds on a single target; split damage across the enemy line.',
      { armor: 4 },
    ),
    F(
      'ren',
      2,
      'ren_eclipse',
      'Ashen Eclipse',
      'ren-f2',
      90,
      [1.3, 1.3],
      ab('ash_brand', 'Ash Brand', 'brand', 230, 7, 9, { radius: 1, status: { kind: 'expose', ticks: 36 } }),
      'Feral pursuit: brands a foe, which detonates a moment later for the foe and everything beside it.',
      'Kill or shield the branded unit before the fuse ends; the blast needs it alive.',
      { mods: { speedPct: 15 } },
    ),
  ],
  sora: [
    F(
      'sora',
      0,
      'sora_base',
      'Celestial Fighter',
      'sora',
      0,
      [1, 1],
      ab('beam', 'Azure Beam', 'bolt', 290, 12, 10, { pierce: 0.5 }),
      'A ranged celestial fighter.',
      'The long windup can be broken by a stun, and a dive reaches her quickly.',
    ),
    F(
      'sora',
      1,
      'sora_sovereign',
      'Azure Sovereign',
      'sora-f1',
      45,
      [1.12, 1.15],
      ab('sovereign_lock', 'Sovereign Lock', 'root', 210, 10, 10, { status: { kind: 'slow', ticks: 60, pct: 40 }, splash: 0.6 }),
      'Arcane control: slows the target for three seconds and strikes another beside it.',
      'Slow only affects movement and recovery; a unit already in range barely cares.',
      { range: 4 },
    ),
    F(
      'sora',
      2,
      'sora_seraph',
      'Eventide Seraph',
      'sora-f2',
      90,
      [1.25, 1.3],
      ab('star_trace', 'Star Trace', 'volley', 200, 10, 10, { n: 4 }),
      'A graceful arc of star lines across up to four foes in reach.',
      'Spreads damage; a lone high-armour target shrugs it off. Dive the backline.',
      { range: 5, resist: 10 },
    ),
  ],
  vex: [
    F(
      'vex',
      0,
      'vex_base',
      'Dimensional Counter',
      'vex',
      0,
      [1, 1],
      ab('rift', 'Rift Snare', 'root', 150, 9, 10, { status: { kind: 'stun', ticks: 30, pct: 0 }, splash: 0.6 }),
      'A dimensional counterfighter.',
      'The stun is brief and he has little health; trade a frontliner into him.',
    ),
    F(
      'vex',
      1,
      'vex_riftbound',
      'Riftbound',
      'vex-f1',
      45,
      [1.15, 1.15],
      ab('rift_blink', 'Rift Blink', 'dash', 230, 7, 9, { mode: 'weakest', radius: 4 }),
      'A controlled blink to the weakest foe in reach, striking on arrival.',
      'The blink needs a free cell beside its victim; a packed backline denies it.',
      { range: 1 },
    ),
    F(
      'vex',
      2,
      'vex_exile',
      'Voidheart Exile',
      'vex-f2',
      90,
      [1.28, 1.3],
      ab('void_displace', 'Void Displacement', 'knock', 270, 9, 10, { push: 2 }),
      'Precise void displacement: strikes and throws the target two cells back.',
      'The throw needs open cells behind the target; a walled-in target stays put.',
      { mods: { recoverPct: 10 }, range: 1 },
    ),
  ],
  astra: [
    F(
      'astra',
      0,
      'astra_base',
      'Gravity Sovereign',
      'astra',
      0,
      [1, 1],
      ab('gravity_crush', 'Gravity Crush', 'root', 190, 9, 10, { status: { kind: 'slow', ticks: 40, pct: 35 }, splash: 0.6 }),
      'A controller who bends the line with a slowing crush.',
      'The slow is short and she has little health; dive her backline.',
    ),
    F(
      'astra',
      1,
      'astra_dominion',
      'Astral Dominion',
      'astra-f1',
      45,
      [1.14, 1.14],
      ab('crown_of_blades', 'Crown of Blades', 'spin', 215, 8, 10, { status: { kind: 'slow', ticks: 30, pct: 25 } }),
      'Orbiting blades cut every foe beside her and slow them.',
      'The orbit only reaches adjacent cells; keep your carries at range and let her come to them.',
      { range: 1 },
    ),
    F(
      'astra',
      2,
      'astra_empress',
      'Singularity Empress',
      'astra-f2',
      90,
      [1.26, 1.28],
      ab('singularity_throne', 'Singularity Throne', 'burst', 320, 10, 10, { radius: 2, center: 'target', splash: 0.7 }),
      'A staged compression: a heavy two-cell impact on the target.',
      'The impact is slow to wind up and can be interrupted by a stun; spread so one throne cannot hit three.',
      { mods: { recoverPct: 8 } },
    ),
  ],
};
export const FORM_COUNT: Record<string, number> = { kai: 4, ren: 3, sora: 3, vex: 3, astra: 3 };
export const TOTAL_FORMS = 16,
  TRANSFORMATIONS = 11;

/** each Overdrive swaps the signature for six seconds while the matched familiar rides inside the hero */
export interface OverdriveDef {
  hero: HeroId;
  fam: FamId;
  name: string;
  ability: Ability;
  blurb: string;
}
export const OVERDRIVE: Record<string, OverdriveDef> = {
  kai: {
    hero: 'kai',
    fam: 'dragon',
    name: 'Dragon Descent',
    ability: ab('dragon_descent', 'Dragon Descent', 'burst', 330, 9, 8, { radius: 2, center: 'target', splash: 0.7 }),
    blurb: 'The Solar Wyrmling rides inside Kai: his signature becomes a two-cell dragonfire burst.',
  },
  ren: {
    hero: 'ren',
    fam: 'fox',
    name: 'Nine-Tail Whirl',
    ability: ab('nine_tail_whirl', 'Nine-Tail Whirl', 'spin', 230, 8, 8, { selfHeal: 6, status: { kind: 'expose', ticks: 60, pct: 20 } }),
    blurb: 'The Ember Kit wraps Ren in nine tails: a whirl that exposes everything beside him.',
  },
  sora: {
    hero: 'sora',
    fam: 'phoenix',
    name: 'Dawn Star Rain',
    ability: ab('dawn_star_rain', 'Dawn Star Rain', 'volley', 190, 9, 8, { n: 5 }),
    blurb: 'The Dawn Fledgling lifts Sora: five star lines across the foes in reach.',
  },
  astra: {
    hero: 'astra',
    fam: 'orvath',
    name: 'Infinite Horizon',
    ability: ab('infinite_horizon', 'Infinite Horizon', 'expose', 90, 9, 8, {
      center: 'self',
      radius: 2,
      status: { kind: 'expose', ticks: 80, pct: 30 },
    }),
    blurb: 'Orvath coils around Astra: every foe within two cells is compressed and exposed.',
  },
  vex: {
    hero: 'vex',
    fam: 'guardian',
    name: 'Abyssal Bind',
    ability: ab('abyssal_bind', 'Abyssal Bind', 'root', 200, 9, 8, {
      center: 'self',
      radius: 2,
      status: { kind: 'root', ticks: 30, pct: 0 },
    }),
    blurb: 'The Abyssal Warden stands behind Vex: foes within two cells are bound for a moment.',
  },
};

/** every ability a unit can cast, by id: base kits, form signatures and Overdrive signatures */
export const FORM_ABILITY: Record<string, Ability> = Object.fromEntries(
  [
    ...Object.values(HERO_FORMS)
      .flat()
      .map(f => f.ability),
    ...Object.values(OVERDRIVE).map(o => o.ability),
  ].map(a => [a.id, a]),
);
export const formOf = (hero: HeroId, stage: number): FormDef => HERO_FORMS[hero][Math.max(0, Math.min(FORM_COUNT[hero] - 1, stage))];
/** the unit definition a hero fights with in a given form */
export function formUnit(base: UnitDef, f: FormDef): UnitDef {
  return {
    ...base,
    ability: f.stage === 0 ? base.ability : f.ability,
    range: f.range ?? base.range,
    windup: f.windup ?? base.windup,
    recover: f.recover ?? base.recover,
    move: f.move ?? base.move,
    armor: base.armor + f.armor,
    resist: base.resist + f.resist,
  };
}
export function odUnit(fu: UnitDef, hero: HeroId): UnitDef {
  return { ...fu, ability: OVERDRIVE[hero].ability };
}
