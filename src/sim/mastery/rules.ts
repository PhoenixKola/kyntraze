/** B69 Fracture Mastery: the optional advanced-combat ruleset. Every number lives here; the sim hooks and the UI read it, nothing is hard-coded elsewhere. Windows are whole ticks (60 Hz) so a decision never depends on frame rate. */
import type { Slot } from '../../b22/branches';

const TICK_HZ = 60;
export const tickOf = (t: number) => Math.round(t * TICK_HZ);

export const MR = {
  /** perfect evade: a hostile attack refused by a dash that began at most this many ticks ago (150 ms); one per instance, then an internal cooldown */
  evadeWin: 9,
  evadeCd: 72,
  evadeIdSpan: 120,
  evadeIds: 16,
  /** a riposte opening (after a perfect evade, a Vex parry or a Kai link) lasts this long and is consumed by the next confirmed hit of a cast started afterwards */
  riposteTicks: 72,
  momentumTicks: 60,
  ripBonus: 0.15,
  parryBonus: 0.25,
  bonusCap: 0.3,
  /** chains: up to three distinct moves that each really hit, inside a window; the finisher hit is a modest sidegrade, then a lock so a reward never qualifies recursively */
  chainWin: 132,
  chainMax: 3,
  finisherBonus: 0.15,
  chainLock: 60,
  clusterRange: 260,
  repeatGap: 30,
  /** launch: ordinary enemies only; vertical presentation + a short hold, one landing impact, then relaunch immunity */
  liftTicks: 36,
  liftHeight: 46,
  liftImm: 180,
  launchCastCap: 4,
  landMul: 1.4,
  airBonus: 0.1,
  /** early recovery link: the last stretch of a RELEASED cast, only after it really hit; an ability press is also buffered this long */
  linkBuffer: 0.2,
  /** a cast whose own payload lands after the cast (a detonating sphere, a field, a seal, orbit blades, a gravity well) owns untagged hits until it ends plus this many ticks */
  ownTicks: 150,
  /** the HUD cue stays this long */ cueTicks: 54,
  evCap: 24,
} as const;

/** The authored link table: which acts may end early, from which slot, and how long the final recovery stretch is (seconds). Values come from measured
 * cast timelines (B69 M02): the window always starts after the act's last owned hit, so a link never drops a committed hit it would otherwise deal in
 * that stretch. `rel` acts must also have released. Anything absent keeps its original, committed behaviour: V signatures, ultimates, Vex's guards,
 * Kai's Rift / Reversal / Cometbreaker, Sora's hold-release Lance, projectile volleys whose last hit timing depends on range, and moves whose damage
 * only lands after the cast (no hit to confirm). */
/** Casts whose damage resolves after the act ends (measured in B69 M02): their later, untagged hits are credited to the casting slot for Mastery only. Auto strikes, companions and effects are excluded at the source. */
export const DEFERRED: ReadonlySet<string> = new Set([
  'sphere',
  'crucible',
  'zero_horizon',
  'azure_prison',
  'heavens_spear',
  'azure_collapse',
  'constellation_pierce',
  'seraphs_descent',
  'eventide_judgment',
  'oathbreaker_seal',
  'oath_ruin',
  'phantom_legion',
  'dim_severance',
  'domain_exile',
  'astra:orbit',
  'astra:horizon',
  'astra:crush',
]);
/** Casts that never strike themselves (Kai's Surge Step, Vex's guards, Vex's Phantom Legion, whose clones are companions): used within reach of a living foe they count as one chain step. They never confirm a link and never carry the finisher. `hero:form:slot` */
export const STANCES: ReadonlySet<string> = new Set(['kai:0:q', 'vex:0:q', 'vex:1:q', 'vex:2:q']);
export interface LinkRow {
  slot: Slot;
  recover: number;
  rel?: true;
}
export const LINKABLE: Record<string, LinkRow> = {
  beam: { slot: 'e', recover: 0.22, rel: true },
  flare: { slot: 'e', recover: 0.22, rel: true },
  dragon: { slot: 'e', recover: 0.22, rel: true },
  meteor: { slot: 'q', recover: 0.2, rel: true },
  crimson_break: { slot: 'q', recover: 0.2 },
  meteor_rush: { slot: 'e', recover: 0.16 },
  bloodstar: { slot: 'r', recover: 0.22, rel: true },
  infernal_cyclone: { slot: 'q', recover: 0.18, rel: true },
  scarlet_rampage: { slot: 'e', recover: 0.2 },
  crimson_catastrophe: { slot: 'r', recover: 0.22, rel: true },
  eclipse_maul: { slot: 'q', recover: 0.2 },
  ninefold_rupture: { slot: 'e', recover: 0.22 },
  ashen_cataclysm: { slot: 'r', recover: 0.22, rel: true },
  azure_collapse: { slot: 'r', recover: 0.14 },
  rift_reversal: { slot: 'e', recover: 0.22 },
  rift_execution: { slot: 'e', recover: 0.18 },
  'astra:crush': { slot: 'q', recover: 0.16 },
};
export type RipKind = 'momentum' | 'retaliation' | 'precision' | 'reversal' | 'gravity';
export interface Combo {
  id: string;
  name: string;
  steps: string[];
  cond: string;
  payoff: string;
}
export interface MasteryProfile {
  hero: string;
  title: string;
  mechanic: string;
  blurb: string;
  /** the opening this hero's perfect evade creates, and its bonus */ rip: RipKind;
  ripBonus: number;
  /** slots whose confirmed hits may launch an ordinary foe */ launch: Slot[];
  combos: Combo[];
  finisher: string;
}
const GENERIC: MasteryProfile = {
  hero: '*',
  title: 'Mastery',
  mechanic: 'Timing and positioning',
  blurb: 'The shared mastery rules apply.',
  rip: 'momentum',
  ripBonus: MR.ripBonus,
  launch: [],
  combos: [],
  finisher: 'Chain finisher',
};
export const MASTERY_PROFILES: Record<string, MasteryProfile> = {
  kai: {
    hero: 'kai',
    title: 'Momentum',
    mechanic: 'Dash out of a landed move and the next strike carries the momentum.',
    blurb: 'Confirmed hits link into a dash; the dash links into a burst.',
    rip: 'momentum',
    ripBonus: MR.ripBonus,
    launch: ['q'],
    finisher: 'Comet line',
    combos: [
      {
        id: 'kai_link',
        name: 'Momentum Link',
        steps: ['E lands', 'Dash in the last 0.2 s', 'Q or E'],
        cond: 'The first move must really hit',
        payoff: '+15% on the next hit; the dash starts early',
      },
      {
        id: 'kai_line',
        name: 'Comet Line',
        steps: ['Perfect evade', 'Q', 'E', 'R'],
        cond: 'Three different moves that each hit inside 2.2 s (in Stillfire Apex the Silver Echo fights on its own and is not a step)',
        payoff: 'The finishing hit gains +15% and a comet flare',
      },
    ],
  },
  ren: {
    hero: 'ren',
    title: 'Retaliation',
    mechanic: "A perfect evade turns the attacker's opening into a heavier answer; Ash Brands deepen it.",
    blurb: 'Predatory counters that reward reading a real attack.',
    rip: 'retaliation',
    ripBonus: 0.18,
    launch: ['e'],
    finisher: 'Ash rend',
    combos: [
      {
        id: 'ren_retort',
        name: "Hunter's Retort",
        steps: ['Perfect evade', 'Q pressure', 'E strike'],
        cond: 'Dash through a telegraphed attack, then hit within 1.2 s',
        payoff: '+18% on the answering hit, +10% more on a branded foe',
      },
      {
        id: 'ren_rend',
        name: 'Ash Rend',
        steps: ['Q', 'E', 'R'],
        cond: 'Three different moves that each hit',
        payoff: 'The last hit gains +15% and an ash flare',
      },
    ],
  },
  sora: {
    hero: 'sora',
    title: 'Precision',
    mechanic: 'An accurate release on a Star-Traced foe is rewarded; spraying is not.',
    blurb: 'Aim, mark, release.',
    rip: 'precision',
    ripBonus: MR.ripBonus,
    launch: ['r'],
    finisher: 'Constellation',
    combos: [
      {
        id: 'sora_mark',
        name: 'Marked Release',
        steps: ['Q marks', 'Line up E', 'Release on the mark'],
        cond: 'Target carries a Star Trace and sits within 15 degrees of your aim',
        payoff: '+12% on the release',
      },
      {
        id: 'sora_line',
        name: 'Constellation',
        steps: ['Q', 'E', 'R'],
        cond: 'Three different moves that each hit',
        payoff: 'The last hit gains +15% and a star flare',
      },
    ],
  },
  vex: {
    hero: 'vex',
    title: 'Reversal',
    mechanic: 'A clean parry opens one bounded reversal: your next move hits harder.',
    blurb: 'Parry, riposte, seal.',
    rip: 'reversal',
    ripBonus: MR.parryBonus,
    launch: [],
    finisher: 'Void echo',
    combos: [
      {
        id: 'vex_riposte',
        name: 'Portal Riposte',
        steps: ['Q parry', 'E riposte'],
        cond: 'The parry must land in the perfect window',
        payoff: '+25% on the riposte',
      },
      {
        id: 'vex_seal',
        name: 'Void Echo',
        steps: ['Q', 'E', 'R'],
        cond: 'Three different moves that each hit',
        payoff: 'The last hit gains +15% and a void flare',
      },
    ],
  },
  astra: {
    hero: 'astra',
    title: 'Gravity',
    mechanic: 'Gravity Crush and Orbit lift ordinary foes; hit them while they hang.',
    blurb: 'Lift, compress, land.',
    rip: 'gravity',
    ripBonus: MR.ripBonus,
    launch: ['q', 'e'],
    finisher: 'Horizon slam',
    combos: [
      {
        id: 'astra_lift',
        name: 'Lift and Land',
        steps: ['Q lifts', 'E while airborne', 'Landing impact'],
        cond: 'Ordinary foes only; bosses and rivals resist',
        payoff: '+10% on air hits and one landing impact',
      },
      {
        id: 'astra_slam',
        name: 'Horizon Slam',
        steps: ['Perfect evade', 'Q', 'E'],
        cond: 'Evade a real attack, then land two different moves',
        payoff: 'The last hit gains +15% and a gravity flare',
      },
    ],
  },
};
export const profileOf = (hero: string): MasteryProfile => MASTERY_PROFILES[hero] ?? GENERIC;
/** enemies that are never launched (heavies and objects); bosses, rivals and parts are excluded by the hook itself */
export const NO_LAUNCH = new Set([
  'bruiser',
  'aegis',
  'citadel_bulwark',
  'singularity_husk',
  'halo_sigil',
  'cantor',
  'cinder_mortar',
  'chain_warden',
  'null_herald',
  'rift_burrower',
]);
