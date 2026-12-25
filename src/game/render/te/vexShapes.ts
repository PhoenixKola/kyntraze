/** Target Pass E: Vex's read-only presentation shapes, taken from the sim's own constants, branches and live mods (never a new targeting rule), so every
 *  drawn guard arc, cut, lane, seal and pulse is the resolved one. Pure: no Phaser, no state writes. */
import { VEX } from '../../../content/heroKits';
import { VEX1_AUTO, VEX1_E, VEX1_Q, VEX1_R, VEX1_V, VEX2_AUTO, VEX2_E, VEX2_R, VEX2_V } from '../../../content/vexCombat';

const has = (branches: readonly string[], id: string) => branches.includes(id);
export const vexShapes = {
  /** Parry Halo (base): guard arc (full degrees), perfect window, riposte reach and half-arc */
  haloArcDeg: (branches: readonly string[]) => VEX.q.arcDeg * (has(branches, 'reversal_guard') ? 1.25 : 1),
  haloPerfect: (form: number, branches: readonly string[]) =>
    VEX.q.perfect *
    (form === 1 ? VEX.q.formPerfect : form === 2 ? 1.35 : 1) *
    (has(branches, 'reversal_guard') ? 1.6 : has(branches, 'mirror_counter') ? 0.7 : 1),
  riposteReach: (branches: readonly string[]) => VEX.q.riposteReach * (has(branches, 'reversal_guard') ? 0.9 : 1),
  riposteArc: VEX.q.riposteArc,
  /** Rift Reversal strike reach at the arrival (width mod widens it by 60 %) */
  reversalReach: (beamWidth: number) => VEX.e.strikeReach * (1 + (beamWidth - 1) * 0.6),
  /** Oathbreaker Seal detonation wave */
  sealWave: (sphereRadius: number, branches: readonly string[]) =>
    VEX.r.wave * sphereRadius * (has(branches, 'marked_detonation') ? 1.3 : 1),
  /** Riftbound auto beat arcs and reach */
  edgeReach: VEX1_AUTO.reach,
  edgeArc: (step: number) => VEX1_AUTO.beats[step & 3].arc,
  /** Mirror Guard arc and perfect window */
  mirrorArcDeg: (branches: readonly string[]) => VEX1_Q.arcDeg * (has(branches, 'reversal_guard') ? 1.25 : 1),
  mirrorPerfect: (branches: readonly string[]) =>
    VEX1_Q.perfect * (has(branches, 'reversal_guard') ? 1.6 : has(branches, 'mirror_counter') ? 0.7 : 1),
  echoR: VEX1_Q.echoR,
  /** Rift Execution cut radius (drawn ring is the published cutR) and the clock of its beats */
  execCutR: (beamWidth: number) => VEX1_E.cutR * (1 + (beamWidth - 1) * 0.6),
  execArriveAt: VEX1_E.windup + VEX1_E.arrive,
  execCutAt: VEX1_E.windup + VEX1_E.arrive + VEX1_E.cut,
  /** Oath of Ruin: each seal's radius and its rupture time */
  sealR: (i: number, n: number, sphereRadius: number) => (i === n - 1 ? VEX1_R.finalR : VEX1_R.r) * sphereRadius,
  sealAt: (i: number) => VEX1_R.windup + VEX1_R.warn + i * VEX1_R.gap,
  /** Abyssal Fang lane: reach by tier (before walls), half-width, and the return pulses' clock after the lunge midpoint */
  fangReach: (tier: number) => VEX1_V.reach + VEX1_V.reachTier * tier,
  fangHalfWidth: VEX1_V.width / 2,
  fangPulseAt: (k: number) => VEX1_V.lunge * 0.5 + VEX1_V.pulseAt * (k + 1),
  /** Invisible Judgment: cut radius and the delay before a committed point resolves */
  judgR: VEX2_AUTO.cutR,
  judgDelay: VEX2_AUTO.delay,
  /** Dimensional Severance: field width is the full lane width; cut at warn, shocks after it, each with its widen factor */
  severHalf: (fieldWidth: number, shock: number) => (fieldWidth * (shock < 0 ? 1 : shock === 0 ? 1.4 : 1.2)) / 2,
  severCutAt: VEX2_E.warn,
  severShockAt: (k: number) => VEX2_E.warn + VEX2_E.shockGap * (k + 1),
  /** Domain of the Exile: radius, tick clock and duration */
  domainR: (sphereRadius: number) => VEX2_R.radius * sphereRadius,
  domainEvery: VEX2_R.every,
  domainDur: VEX2_R.dur,
  /** Event Horizon: orb radius, pull reach, eruption and later shock radii by tier */
  horizonPull: (tier: number) => VEX2_V.pullR + VEX2_V.pullTier * tier,
  horizonPulseR: (tier: number, i: number) => (i === 0 ? VEX2_V.eruptR + VEX2_V.eruptTier * tier : VEX2_V.shockR),
  horizonReach: (tier: number) => VEX2_V.range + VEX2_V.rangeTier * tier,
  horizonPullT: VEX2_V.pull,
  /** Judgment of the Exile: marks read at 0.3 s, cuts from 0.9 s one every 0.12 s */
  ultMarkAt: 0.3,
  ultCutAt: (i: number) => 0.9 + i * 0.12,
  ultMarkRange: 440,
  ultCap: 6,
} as const;
