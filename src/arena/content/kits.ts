/** Hero identities, 13 sport kits (9 transformations) and the ability parameter tables. Every number the sim uses lives here. */
import { HERO_IDS, type HeroId } from '../core/types';

export interface FormMods {
  speed: number;
  strike: number;
  cdRate: number;
  boostDrain: number;
  reach: number;
  dur: number;
}
export interface FormDef {
  id: string;
  name: string;
  art: string;
  threshold: number;
  mods: FormMods;
  blurb: string;
}
export interface AbilityDef {
  id: string;
  name: string;
  slot: 0 | 1 | 2;
  cd: number;
  cost: number;
  blurb: string;
  icon: string;
  tags: string[] /** the icon file under art/arena/icons (default: the shipped kit order, or the neutral base icon of its slot) */;
  art?: string;
}
export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  role: string;
  accent: string;
  style: string;
  familiar: string;
  familiarKind: 'wyrm' | 'fox' | 'phoenix' | 'guardian' | 'serpent';
  stats: { power: number; speed: number; control: number; defense: number };
  blurb: string;
  forms: FormDef[];
  abilities: [AbilityDef, AbilityDef, AbilityDef];
}
const M = (speed: number, strike: number, cdRate: number, boostDrain: number, reach: number, dur: number): FormMods => ({
  speed,
  strike,
  cdRate,
  boostDrain,
  reach,
  dur,
});
const BASE_MODS = M(1, 1, 1, 1, 0, 0);

export const HEROES: Record<string, HeroDef> = {
  kai: {
    id: 'kai',
    name: 'KAI',
    title: 'Kinetic Vanguard',
    role: 'Striker',
    accent: '#eeb56c',
    style: 'Power play: heavy shots, short bursts, big finishes.',
    familiar: 'Solar Wyrmling',
    familiarKind: 'wyrm',
    stats: { power: 5, speed: 3, control: 3, defense: 2 },
    blurb: 'Kai turns momentum into goals. His abilities launch him at the core and the Solar Wyrmling rockets it onward.',
    forms: [
      { id: 'base', name: 'Base', art: 'kai', threshold: 0, mods: BASE_MODS, blurb: 'Balanced striker.' },
      {
        id: 'flarebound',
        name: 'Flarebound',
        art: 'kai-f1',
        threshold: 30,
        mods: M(1.05, 1.06, 1.08, 0.94, 4, 10),
        blurb: 'Flare heat: faster and a touch stronger.',
      },
      {
        id: 'cometheart',
        name: 'Cometheart',
        art: 'kai-f2',
        threshold: 60,
        mods: M(1.06, 1.08, 1.1, 0.92, 6, 10),
        blurb: 'Comet speed: abilities recharge faster.',
      },
      {
        id: 'stillfire-apex',
        name: 'Stillfire Apex',
        art: 'kai-f3',
        threshold: 90,
        mods: M(1.07, 1.1, 1.12, 0.9, 8, 9),
        blurb: 'Stillfire: the Wyrmling flies a longer, harder Relay.',
      },
    ],
    abilities: [
      {
        id: 'solar_drive',
        name: 'Solar Drive',
        slot: 0,
        cd: 7,
        cost: 15,
        icon: 'burst',
        blurb: 'A short forward burst that strikes the core if it is in reach.',
        tags: ['burst', 'strike'],
      },
      {
        id: 'comet_feint',
        name: 'Comet Feint',
        slot: 1,
        cd: 10,
        cost: 20,
        icon: 'feint',
        blurb: 'Sidestep with the core, then an aimed strike.',
        tags: ['feint', 'strike'],
      },
      {
        id: 'dragon_relay',
        name: 'Dragon Relay',
        slot: 2,
        cd: 26,
        cost: 35,
        icon: 'wyrm',
        blurb: 'The Solar Wyrmling rushes along a previewed line and redirects the core once.',
        tags: ['familiar', 'redirect'],
      },
    ],
  },
  ren: {
    id: 'ren',
    name: 'REN',
    title: 'Crimson Fighter',
    role: 'Interceptor',
    accent: '#ff4a3d',
    style: 'Pressure: lunges, slows and steals the lane.',
    familiar: 'Ember Kit',
    familiarKind: 'fox',
    stats: { power: 4, speed: 4, control: 3, defense: 3 },
    blurb: 'Ren closes space and wins the contested core. Fox Trail slows rivals; the Ember Kit darts a redirect.',
    forms: [
      { id: 'base', name: 'Base', art: 'ren', threshold: 0, mods: BASE_MODS, blurb: 'Fast, aggressive interceptor.' },
      {
        id: 'crimson-ascendant',
        name: 'Crimson Ascendant',
        art: 'ren-f1',
        threshold: 40,
        mods: M(1.06, 1.07, 1.1, 0.92, 5, 10),
        blurb: 'Crimson heat: quicker lunge cycles.',
      },
      {
        id: 'eclipse-fang',
        name: 'Ashen Eclipse',
        art: 'ren-f2',
        threshold: 80,
        mods: M(1.07, 1.09, 1.12, 0.9, 7, 9),
        blurb: 'Eclipse: a twin-tailed Ember Kit Redirect.',
      },
    ],
    abilities: [
      {
        id: 'ember_pounce',
        name: 'Ember Pounce',
        slot: 0,
        cd: 7.5,
        cost: 15,
        icon: 'pounce',
        blurb: 'A narrow diagonal lunge. Staggers a rival it hits.',
        tags: ['lunge', 'strike'],
      },
      {
        id: 'fox_trail',
        name: 'Fox Trail',
        slot: 1,
        cd: 11,
        cost: 20,
        icon: 'trail',
        blurb: 'Lay a short ember zone that slows rivals who cross it.',
        tags: ['zone', 'slow'],
      },
      {
        id: 'nine_tail',
        name: 'Nine-Tail Redirect',
        slot: 2,
        cd: 24,
        cost: 35,
        icon: 'fox',
        blurb: 'The Ember Kit darts through a readable arc and redirects the core once.',
        tags: ['familiar', 'redirect'],
      },
    ],
  },
  sora: {
    id: 'sora',
    name: 'SORA',
    title: 'Azure Fighter',
    role: 'Playmaker',
    accent: '#59b8ff',
    style: 'Support: curved passes, deflections, team boost.',
    familiar: 'Dawn Fledgling',
    familiarKind: 'phoenix',
    stats: { power: 3, speed: 3, control: 5, defense: 3 },
    blurb: 'Sora sets up teammates. Celestial Arc bends a pass; Phoenix Lift sweeps a lane and refills team boost.',
    forms: [
      { id: 'base', name: 'Base', art: 'sora', threshold: 0, mods: BASE_MODS, blurb: 'Precise playmaker.' },
      {
        id: 'azure-sovereign',
        name: 'Azure Sovereign',
        art: 'sora-f1',
        threshold: 40,
        mods: M(1.05, 1.06, 1.1, 0.92, 6, 10),
        blurb: 'Sovereign poise: wider reach, faster recharge.',
      },
      {
        id: 'eventide-seraph',
        name: 'Eventide Seraph',
        art: 'sora-f2',
        threshold: 80,
        mods: M(1.06, 1.08, 1.12, 0.9, 8, 9),
        blurb: 'Seraph: a wider Phoenix lane and a stronger boost pulse.',
      },
    ],
    abilities: [
      {
        id: 'celestial_arc',
        name: 'Celestial Arc',
        slot: 0,
        cd: 7,
        cost: 15,
        icon: 'arc',
        blurb: 'A curved pass within reach. The core bends toward your side input.',
        tags: ['pass', 'curve'],
      },
      {
        id: 'sky_guard',
        name: 'Sky Guard',
        slot: 1,
        cd: 11,
        cost: 20,
        icon: 'guard',
        blurb: 'A narrow deflection field. It saves a shot but cannot seal the goal.',
        tags: ['field', 'save'],
      },
      {
        id: 'phoenix_lift',
        name: 'Phoenix Lift',
        slot: 2,
        cd: 25,
        cost: 35,
        icon: 'phoenix',
        blurb: 'The Dawn Fledgling sweeps a lane, deflects the core once and pulses team boost.',
        tags: ['familiar', 'support'],
      },
    ],
  },
  vex: {
    id: 'vex',
    name: 'VEX',
    title: 'Fallen Vanguard',
    role: 'Defender',
    accent: '#a070ff',
    style: 'Counter: rifts, anchors and timed reversals.',
    familiar: 'Abyssal Warden',
    familiarKind: 'guardian',
    stats: { power: 3, speed: 3, control: 4, defense: 5 },
    blurb: 'Vex controls space. Rift Step repositions, Void Anchor bends the core, and the Warden reverses a shot.',
    forms: [
      { id: 'base', name: 'Base', art: 'vex', threshold: 0, mods: BASE_MODS, blurb: 'Patient counter-player.' },
      {
        id: 'riftbound',
        name: 'Riftbound',
        art: 'vex-f1',
        threshold: 40,
        mods: M(1.05, 1.06, 1.1, 0.93, 5, 10),
        blurb: 'Rift sight: quicker cooldowns.',
      },
      {
        id: 'voidheart-exile',
        name: 'Voidheart Exile',
        art: 'vex-f2',
        threshold: 80,
        mods: M(1.06, 1.08, 1.12, 0.9, 7, 9),
        blurb: 'Voidheart: a broader Guardian Reversal.',
      },
    ],
    abilities: [
      {
        id: 'rift_step',
        name: 'Rift Step',
        slot: 0,
        cd: 8,
        cost: 15,
        icon: 'rift',
        blurb: 'Blink a short way along your aim, only into open space.',
        tags: ['teleport'],
      },
      {
        id: 'void_anchor',
        name: 'Void Anchor',
        slot: 1,
        cd: 12,
        cost: 20,
        icon: 'anchor',
        blurb: 'A small zone that slows the core and pulls it toward its centre.',
        tags: ['zone', 'redirect'],
      },
      {
        id: 'guardian_reversal',
        name: 'Guardian Reversal',
        slot: 2,
        cd: 28,
        cost: 35,
        icon: 'guardian',
        blurb: 'The Abyssal Warden raises a timed barrier that reverses the core once.',
        tags: ['familiar', 'barrier'],
      },
    ],
  },
  astra: {
    id: 'astra',
    name: 'ASTRA',
    title: 'Gravity Sovereign',
    role: 'Playmaker',
    accent: '#e0b24a',
    style: 'Control: bent trajectories, orbit fields and a curved relay.',
    familiar: 'Orvath',
    familiarKind: 'serpent',
    stats: { power: 3, speed: 3, control: 5, defense: 3 },
    blurb:
      'Astra shapes the play. Gravity Drive redirects the core with a controlled bend, Orbital Field curls it around a point, and Orvath carries a previewed relay.',
    forms: [
      { id: 'base', name: 'Gravity Sovereign', art: 'astra', threshold: 0, mods: BASE_MODS, blurb: 'Patient, precise controller.' },
      {
        id: 'astral-dominion',
        name: 'Astral Dominion',
        art: 'astra-f1',
        threshold: 40,
        mods: M(1.05, 1.06, 1.1, 0.93, 5, 10),
        blurb: 'Dominion poise: tighter field timing, quicker cooldowns.',
      },
      {
        id: 'singularity-empress',
        name: 'Singularity Empress',
        art: 'astra-f2',
        threshold: 80,
        mods: M(1.06, 1.08, 1.12, 0.9, 7, 9),
        blurb: 'Empress: a longer, wider Leviathan Relay and a broader field.',
      },
    ],
    abilities: [
      {
        id: 'gravity_drive',
        name: 'Gravity Drive',
        slot: 0,
        cd: 7.5,
        cost: 15,
        icon: 'burst',
        blurb: 'A short burst along your aim. If the core is in reach it is struck and bent a little toward your side input.',
        tags: ['burst', 'curve'],
      },
      {
        id: 'orbital_field',
        name: 'Orbital Field',
        slot: 1,
        cd: 11,
        cost: 20,
        icon: 'orbit',
        blurb: 'A small field that curls the core around its centre. Rivals who cross it are only slightly slowed.',
        tags: ['zone', 'curve'],
      },
      {
        id: 'leviathan_relay',
        name: 'Leviathan Relay',
        slot: 2,
        cd: 25,
        cost: 35,
        icon: 'serpent',
        blurb: 'Orvath follows a previewed curve and redirects the core once.',
        tags: ['familiar', 'redirect'],
      },
    ],
  },
};
export const KIT_COUNT = Object.values(HEROES).reduce((n, h) => n + h.forms.length, 0);
/** Register the sports kit of a hero authored after B64: it must be an Arena athlete in the active registry, carry one FormDef per registry form in order (ascending thresholds), and three ability slots. The ability ids must be built in or registered with `registerArenaAbility` (checked when the kit is used by the sim, with a clear error). */
export function registerArenaHero(
  def: HeroDef,
  reg: { get(id: string): { modes: Partial<Record<string, unknown>>; forms: readonly unknown[] } | undefined },
) {
  const c = reg.get(def.id);
  if (!c?.modes.arena) throw new Error(`Arena: "${def.id}" is not an Arena athlete in the active registry`);
  if (Object.hasOwn(HEROES, def.id)) throw new Error(`Arena kit for "${def.id}" is already registered`);
  if (def.forms.length !== c.forms.length)
    throw new Error(`Arena kit "${def.id}": ${def.forms.length} forms but the character has ${c.forms.length}`);
  def.forms.forEach((f, i) => {
    if (i > 0 && !(f.threshold > def.forms[i - 1].threshold)) throw new Error(`Arena kit "${def.id}": form thresholds must ascend`);
  });
  if (def.abilities.length !== 3 || def.abilities.some((a, i) => a.slot !== i))
    throw new Error(`Arena kit "${def.id}": exactly three abilities in slots 0, 1 and 2`);
  HEROES[def.id] = def;
  (HERO_IDS as string[]).push(def.id);
}
export const formMods = (h: string, form: number): FormMods =>
  HEROES[h].forms[Math.max(0, Math.min(HEROES[h].forms.length - 1, form))].mods;

/** Tuning (units per second unless stated). */
export const TUNE = {
  baseSpeed: 380,
  boostSpeed: 550,
  accel: 2600,
  decel: 3400,
  boostAccel: 3400,
  chargeSlow: 0.55,
  chargeSlowHelp: 0.85,
  energyMax: 100,
  drain: 30,
  regen: 16,
  regenDelay: 1.0,
  dashCost: 25,
  dashSpeed: 760,
  dashDur: 0.14,
  dashCd: 1.1,
  dashRecover: 0.18,
  buffer: 0.15,
  strikeCd: 0.35,
  windTicks: 5,
  contactTicks: 10,
  /** with aim help a swing waits this long for the core to come into reach */ armTicks: 26,
  reach: 46,
  arcCos: 0.42,
  quickPower: 640,
  chargeMin: 0.18,
  chargeMax: 0.7,
  chargePower: 1350,
  dashPower: 940,
  dashLate: 0.08,
  dashArc: 0.2,
  carry: 0.3,
  passPower: 600,
  passArrive: 300,
  passFast: 1080,
  passCone: 0.74,
  passMin: 90,
  passMax: 950,
  helpCos: 0.985,
  helpReach: 8,
  lungeReach: 78,
  lungeSpeed: 720,
  /** a boosting or dashing body knocks a loose core on: least closing speed, share of the runner's speed, least pace */ ramSpeed: 210,
  ramCarry: 1.35,
  ramPower: 760,
  controlReach: 28,
  controlSpeed: 470,
  controlGrip: 0.16,
  controlBoost: 0.06,
  coreFriction: 1.35,
  wallE: 0.78,
  wallTan: 0.985,
  playerE: 0.16,
  coreMass: 1,
  subSteps: 4,
  padSmall: 20,
  padBig: 60,
  padSmallR: 26,
  padBigR: 38,
  padSmallCd: 4,
  padBigCd: 9,
  resTouch: 3,
  resPass: 8,
  resSave: 10,
  resShot: 5,
  resAssist: 8,
  resGoal: 10,
  resPassive: 0.6,
  resNear: 1.2,
  resTouchCd: 0.8,
  resSelfGap: 1.2,
  resCap: 2.0,
  staggerMax: 0.45,
  staggerImm: 1.2,
  countdown: 3,
  goalFreeze: 1.8,
  replay: 3.4,
  assistWindow: 5,
  deflect: 2.5,
  passWindow: 3,
  pingCd: 2,
} as const;

/** Per-ability numbers. */
export const AB = {
  solar_drive: { dur: 0.24, speed: 820, power: 900, arc: 0.34, reach: 24, shove: 180 },
  comet_feint: { carry: 50, step: 210, stepDur: 0.16, delay: 0.3, power: 820, arc: 0.4, reach: 30 },
  dragon_relay: { len: 360, wind: 0.35, dur: 0.4, speed: 900, width: 46, lenV: 480, speedV: 1000 },
  ember_pounce: { dur: 0.2, speed: 760, power: 800, arc: 0.78, reach: 30, stagger: 0.16 },
  fox_trail: { dist: 130, r: 88, t: 2.6, slow: 0.62 },
  nine_tail: { len: 420, bend: 140, dur: 0.5, speed: 900, width: 44, wind: 0.2 },
  celestial_arc: { reach: 80, power: 720, curve: 520, curveT: 0.9 },
  sky_guard: { dist: 100, half: 75, t: 1.1, e: 0.85, slow: 0.8 },
  phoenix_lift: { len: 420, half: 40, halfV: 55, dur: 0.55, speed: 820, pulse: 25, pulseV: 40, radius: 320, wind: 0.2 },
  rift_step: { dist: 230, minDist: 40, recover: 0.1 },
  void_anchor: { dist: 160, r: 70, t: 2.2, pull: 900, drag: 0.96, slow: 0.7 },
  gravity_drive: { dur: 0.22, speed: 640, power: 680, arc: 0.45, reach: 26, bend: 300, bendT: 0.5 },
  orbital_field: { dist: 150, r: 84, t: 2.4, maxTurn: 0.045, slow: 0.9 },
  leviathan_relay: { len: 400, bend: 120, dur: 0.55, speed: 880, width: 46, wind: 0.25, lenV: 470, speedV: 960, widthV: 56 },
  guardian_reversal: { dist: 120, half: 100, halfV: 130, t: 0.9, wind: 0.25, push: 320, stagger: 0.3, pushR: 130, pushRV: 170 },
} as const;
