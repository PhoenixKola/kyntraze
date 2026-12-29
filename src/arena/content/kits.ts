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
  /** the one special shot of each awakening */ finisher: string;
  finisherText: string;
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
    finisher: 'Solar Breaker',
    finisherText: 'Knocks over every rival in its path.',
    forms: [
      { id: 'base', name: 'Base', art: 'kai', threshold: 0, mods: BASE_MODS, blurb: 'Balanced striker.' },
      {
        id: 'flarebound',
        name: 'Flarebound',
        art: 'kai-f1',
        threshold: 30,
        mods: M(1.1, 1.18, 1.5, 0.6, 8, 12),
        blurb: 'The core burns: your shots roll on longer, and a hard one knocks over whoever stands in its way.',
      },
      {
        id: 'cometheart',
        name: 'Cometheart',
        art: 'kai-f2',
        threshold: 60,
        mods: M(1.13, 1.22, 1.65, 0.55, 10, 12),
        blurb: 'Comet speed: burning shots, and abilities are back in a flash.',
      },
      {
        id: 'stillfire-apex',
        name: 'Stillfire Apex',
        art: 'kai-f3',
        threshold: 90,
        mods: M(1.15, 1.28, 1.8, 0.5, 12, 12),
        blurb: 'Stillfire: the hardest shots of all, and the Wyrmling flies a longer, harder Relay.',
      },
    ],
    abilities: [
      {
        id: 'solar_drive',
        name: 'Solar Drive',
        slot: 0,
        cd: 5,
        cost: 15,
        icon: 'burst',
        blurb: 'Burst at the core and hit it hard. The shot burns and knocks a rival down.',
        tags: ['burst', 'strike'],
      },
      {
        id: 'comet_feint',
        name: 'Comet Feint',
        slot: 1,
        cd: 6.5,
        cost: 20,
        icon: 'feint',
        blurb: 'Sidestep with the core, stagger whoever is close, then an aimed strike.',
        tags: ['feint', 'strike'],
      },
      {
        id: 'dragon_relay',
        name: 'Dragon Relay',
        slot: 2,
        cd: 17,
        cost: 35,
        icon: 'wyrm',
        blurb: 'The Solar Wyrmling rushes along a line and sends the core on in flames.',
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
    finisher: 'Nine-Tail Hunt',
    finisherText: 'Turns at a wall and hunts the open corner of the goal.',
    forms: [
      { id: 'base', name: 'Base', art: 'ren', threshold: 0, mods: BASE_MODS, blurb: 'Fast, aggressive interceptor.' },
      {
        id: 'crimson-ascendant',
        name: 'Crimson Ascendant',
        art: 'ren-f1',
        threshold: 40,
        mods: M(1.11, 1.17, 1.5, 0.6, 8, 12),
        blurb: 'The core smoulders: rivals near it slow down, and it leaps off the walls at full speed.',
      },
      {
        id: 'eclipse-fang',
        name: 'Ashen Eclipse',
        art: 'ren-f2',
        threshold: 80,
        mods: M(1.14, 1.24, 1.75, 0.5, 11, 12),
        blurb: 'Eclipse: smouldering shots and a twin-tailed Ember Kit Redirect.',
      },
    ],
    abilities: [
      {
        id: 'ember_pounce',
        name: 'Ember Pounce',
        slot: 0,
        cd: 5,
        cost: 15,
        icon: 'pounce',
        blurb: 'A lunge that strikes the core and floors a rival it hits.',
        tags: ['lunge', 'strike'],
      },
      {
        id: 'fox_trail',
        name: 'Fox Trail',
        slot: 1,
        cd: 8,
        cost: 20,
        icon: 'trail',
        blurb: 'Lay a wide trail of embers: rivals crawl through it, your team runs faster on it.',
        tags: ['zone', 'slow'],
      },
      {
        id: 'nine_tail',
        name: 'Nine-Tail Redirect',
        slot: 2,
        cd: 16,
        cost: 35,
        icon: 'fox',
        blurb: 'The Ember Kit darts through an arc and sends the core on, smouldering.',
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
    finisher: 'Comet Curve',
    finisherText: 'Bends hard towards the open corner.',
    forms: [
      { id: 'base', name: 'Base', art: 'sora', threshold: 0, mods: BASE_MODS, blurb: 'Precise playmaker.' },
      {
        id: 'azure-sovereign',
        name: 'Azure Sovereign',
        art: 'sora-f1',
        threshold: 40,
        mods: M(1.11, 1.17, 1.5, 0.6, 8, 12),
        blurb: 'The core is guided: your shots turn to the open corner, your passes to a teammate.',
      },
      {
        id: 'eventide-seraph',
        name: 'Eventide Seraph',
        art: 'sora-f2',
        threshold: 80,
        mods: M(1.14, 1.24, 1.75, 0.5, 11, 12),
        blurb: 'Seraph: guided shots, a wider Phoenix lane and a stronger boost pulse.',
      },
    ],
    abilities: [
      {
        id: 'celestial_arc',
        name: 'Celestial Arc',
        slot: 0,
        cd: 4.5,
        cost: 10,
        icon: 'arc',
        blurb: 'Lift the core over everyone in a curve that comes down where you aim.',
        tags: ['pass', 'curve'],
      },
      {
        id: 'sky_guard',
        name: 'Sky Guard',
        slot: 1,
        cd: 8,
        cost: 20,
        icon: 'guard',
        blurb: 'A wide shield of light that turns shots away.',
        tags: ['field', 'save'],
      },
      {
        id: 'phoenix_lift',
        name: 'Phoenix Lift',
        slot: 2,
        cd: 16,
        cost: 35,
        icon: 'phoenix',
        blurb: 'The Dawn Fledgling sweeps a lane, sends the core on and refills your team.',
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
    finisher: 'Void Skip',
    finisherText: 'Vanishes and comes back further on, past anyone in the way.',
    forms: [
      { id: 'base', name: 'Base', art: 'vex', threshold: 0, mods: BASE_MODS, blurb: 'Patient counter-player.' },
      {
        id: 'riftbound',
        name: 'Riftbound',
        art: 'vex-f1',
        threshold: 40,
        mods: M(1.11, 1.17, 1.5, 0.6, 8, 12),
        blurb: 'The core slips through the first rival in its way.',
      },
      {
        id: 'voidheart-exile',
        name: 'Voidheart Exile',
        art: 'vex-f2',
        threshold: 80,
        mods: M(1.14, 1.24, 1.75, 0.5, 11, 12),
        blurb: 'Voidheart: shots that slip past a rival and a broader Guardian Reversal.',
      },
    ],
    abilities: [
      {
        id: 'rift_step',
        name: 'Rift Step',
        slot: 0,
        cd: 5.5,
        cost: 15,
        icon: 'rift',
        blurb: 'Blink along your aim. A core at your feet comes with you.',
        tags: ['teleport'],
      },
      {
        id: 'void_anchor',
        name: 'Void Anchor',
        slot: 1,
        cd: 8,
        cost: 20,
        icon: 'anchor',
        blurb: 'A wide well that holds the core and slows rivals.',
        tags: ['zone', 'redirect'],
      },
      {
        id: 'guardian_reversal',
        name: 'Guardian Reversal',
        slot: 2,
        cd: 18,
        cost: 35,
        icon: 'guardian',
        blurb: 'The Abyssal Warden raises a barrier that throws back the core and rivals.',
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
    finisher: 'Event Horizon',
    finisherText: 'Drags every rival near its path along with it.',
    forms: [
      { id: 'base', name: 'Gravity Sovereign', art: 'astra', threshold: 0, mods: BASE_MODS, blurb: 'Patient, precise controller.' },
      {
        id: 'astral-dominion',
        name: 'Astral Dominion',
        art: 'astra-f1',
        threshold: 40,
        mods: M(1.11, 1.17, 1.5, 0.6, 8, 12),
        blurb: 'The core weighs on rivals: whoever comes near it slows down.',
      },
      {
        id: 'singularity-empress',
        name: 'Singularity Empress',
        art: 'astra-f2',
        threshold: 80,
        mods: M(1.14, 1.24, 1.75, 0.5, 11, 12),
        blurb: 'Empress: a heavier pull, a longer, wider Leviathan Relay and a broader field.',
      },
    ],
    abilities: [
      {
        id: 'gravity_drive',
        name: 'Gravity Drive',
        slot: 0,
        cd: 5,
        cost: 15,
        icon: 'burst',
        blurb: 'Burst at the core and strike it with a bend toward your side input.',
        tags: ['burst', 'curve'],
      },
      {
        id: 'orbital_field',
        name: 'Orbital Field',
        slot: 1,
        cd: 8,
        cost: 20,
        icon: 'orbit',
        blurb: 'A wide field that curls the core around its centre and slows rivals.',
        tags: ['zone', 'curve'],
      },
      {
        id: 'leviathan_relay',
        name: 'Leviathan Relay',
        slot: 2,
        cd: 16,
        cost: 35,
        icon: 'serpent',
        blurb: 'Orvath follows a curve and sends the core on, heavy with gravity.',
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
/** the awakening that comes next; the highest one can be earned again and again */
export const nextForm = (hero: string, tier: number) => Math.min(tier + 1, HEROES[hero].forms.length - 1);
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
  controlReach: 40,
  controlSpeed: 540,
  controlGrip: 0.2,
  controlBoost: 0.17,
  controlDash: 0.5,
  controlPull: 14,
  controlTurn: 0.8,
  /** lifting the core */ flickReach: 40,
  flickPace: 330,
  flickExtra: 60,
  flickLift: 540,
  flickHigh: 64,
  flickCd: 0.25,
  gravity: 1500,
  bounceMin: 200,
  bounceE: 0.42,
  bodyHeight: 42,
  heightLoss: 0.55,
  volleyHeight: 16,
  volley: 1.25,
  bend: 1500,
  tacklePower: 430,
  tackleStagger: 0.2,
  /** the skill moves */ magnetR: 250,
  magnetPull: 2900,
  magnetDrag: 0.97,
  magnetSlow: 0.62,
  magnetDrain: 9,
  parryWindow: 0.2,
  parryCd: 1.1,
  parryGain: 1.25,
  blockSpeed: 420,
  resParry: 8,
  fakeDur: 0.4,
  fakeSpeed: 1.3,
  bankGain: 1.12,
  bankWindow: 1.4,
  resWallPass: 5,
  flipLift: 430,
  flipPower: 1040,
  spike: 1.5,
  clashTicks: 3,
  clashGap: 8,
  clashLift: 760,
  clashPush: 300,
  finPower: 1560,
  finT: 2.4,
  finBlink: 300,
  finPull: 150,
  /** awakening */ burstR: 260,
  burstPush: 620,
  burstStagger: 0.42,
  heatT: 2.5,
  fireSpeed: 900,
  /** what is left of the pace after the fire has knocked a rival over: the core drops in front of them */ fireLoss: -0.15,
  guideTurn: 0.07,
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
  resOver: 7,
  resCap: 2.0,
  resAgain: 30,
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
  solar_drive: { dur: 0.26, speed: 980, power: 1040, arc: 0.34, reach: 30, shove: 520, heat: 1 },
  comet_feint: { carry: 60, step: 230, stepDur: 0.16, delay: 0.24, power: 940, arc: 0.4, reach: 34, heat: 1.2, r: 110, stagger: 0.18 },
  dragon_relay: { len: 460, wind: 0.28, dur: 0.4, speed: 1300, width: 56, lenV: 580, speedV: 1450 },
  ember_pounce: { dur: 0.22, speed: 940, power: 920, arc: 0.78, reach: 34, stagger: 0.22, heat: 1.6 },
  fox_trail: { dist: 130, r: 125, t: 4, slow: 0.45, haste: 1.18 },
  nine_tail: { len: 500, bend: 150, dur: 0.46, speed: 1150, width: 56, wind: 0.16 },
  celestial_arc: { reach: 90, power: 1200, curve: 620, curveT: 0.9, lift: 620, heat: 1.4 },
  sky_guard: { dist: 100, half: 105, t: 1.8, e: 0.95, slow: 0.9 },
  phoenix_lift: { len: 520, half: 52, halfV: 70, dur: 0.5, speed: 1450, pulse: 40, pulseV: 60, radius: 420, wind: 0.16 },
  rift_step: { dist: 290, minDist: 40, recover: 0.04, heat: 1.2 },
  void_anchor: { dist: 160, r: 115, t: 3, pull: 1300, drag: 0.94, slow: 0.55 },
  gravity_drive: { dur: 0.24, speed: 900, power: 1180, arc: 0.45, reach: 32, bend: 420, bendT: 0.55, heat: 1.6 },
  orbital_field: { dist: 150, r: 125, t: 3.4, maxTurn: 0.06, slow: 0.62 },
  leviathan_relay: { len: 500, bend: 140, dur: 0.5, speed: 1350, width: 58, wind: 0.2, lenV: 580, speedV: 1500, widthV: 70 },
  guardian_reversal: { dist: 120, half: 130, halfV: 165, t: 1.5, wind: 0.18, push: 560, stagger: 0.42, pushR: 170, pushRV: 220 },
} as const;
