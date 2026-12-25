/** Target Pass E: Sora's read-only presentation shapes, taken from the sim's own constants and live mods (never a new targeting rule), so every drawn
 *  footprint, lane and pulse is the resolved one. Pure: no Phaser, no state writes. */
import { SORA } from '../../../content/heroKits';
import { SORA_E, SORA_Q, SORA_R, SORA_V } from '../../../content/soraCombat';
import { SERA_E, SERA_Q, SERA_R, SERA_V } from '../../../content/soraSeraph';

export const soraShapes = {
  /** Celestial Lance: half-width by tier (with the width mod and the legacy form scale) and the tier's reach before walls */
  lanceHalfWidth: (tier: number, beamWidth: number, form: boolean) => SORA.e.halfWidth[tier] * beamWidth * (form ? SORA.e.formWidth : 1),
  lanceReach: (tier: number) => SORA.e.length[tier],
  /** Zero Horizon: each orb's blast radius, the Zero Convergence blast */
  orbR: (sphereRadius: number) => SORA.r.radius * sphereRadius,
  convergenceR: (sphereRadius: number) => SORA.r.radius * sphereRadius * 1.3,
  /** Azure Prison: the hold radius (scaled by the Q radius) and the slightly wider shatter */
  prisonR: (qRadius: number) => SORA_Q.radius * (qRadius / SORA.base.qRadius),
  prisonShatterR: (r: number) => r * 1.05,
  /** Heaven's Spear landing radius with the width mod; the time each spear lands */
  spearR: (beamWidth: number) => SORA_E.radius * beamWidth,
  spearAt: (i: number) => SORA_E.lead + i * SORA_E.gap,
  /** Celestial Collapse pull and burst radii (Focus narrows both), the echo */
  collapse: (sphereRadius: number, focus: boolean) => {
    const sr = sphereRadius * (focus ? SORA_R.focusR : 1);
    return { pull: SORA_R.pullR * sr, burst: SORA_R.burstR * sr, echo: SORA_R.burstR * sr * 0.85 };
  },
  /** Astral Devastation pulse radius by tier and pulse index (0 burst, 1 wide ring, 2 afterpulse) */
  devPulseR: (tier: number, i: number) => (i === 0 ? SORA_V.burstR + SORA_V.burstGrow * tier : i === 1 ? SORA_V.ringR : SORA_V.afterR),
  devOrbR: (tier: number) => SORA_V.radius + SORA_V.radiusTier * tier,
  /** Constellation Pierce lane half-width and the time each lance resolves */
  pierceHalfWidth: SERA_Q.halfWidth,
  pierceAt: (i: number) => SERA_Q.lead + i * SERA_Q.gap,
  /** Seraph's Descent node radius, strike times and the convergence radius from the node spread */
  nodeR: (beamWidth: number) => SERA_E.radius * beamWidth,
  nodeAt: (i: number) => SERA_E.lead + i * SERA_E.gap,
  convR: (spread: number) => Math.min(220, spread + SERA_E.convR),
  /** Eventide Judgment: hold, sweep and nova radii and clocks */
  judg: (sphereRadius: number) => ({
    hold: SERA_R.holdR * sphereRadius,
    sweep: SERA_R.sweepR,
    nova: SERA_R.novaR,
    sweepAt: SERA_R.sweepAt,
    novaAt: SERA_R.novaAt,
    igniteAt: (i: number) => SERA_R.igniteFrom + i * SERA_R.igniteGap,
  }),
  /** Astral Rebirth pulse radius by tier and pulse index (0 burst, 1 ring, 2 phoenix, 3 aftershock) */
  rebirthPulseR: (tier: number, i: number) =>
    i === 0 ? SERA_V.burstR + SERA_V.burstGrow * tier : i === 1 ? SERA_V.ringR : i === 2 ? SERA_V.phoenixR : SERA_V.afterR,
  rebirthOrbR: (tier: number) => SERA_V.radius + SERA_V.radiusTier * tier,
  /** Azure Event Horizon: lineFx(… 820 long, w = 96) hits within w / 2 of the line, so the true half-width is 48 */
  ultBeam: { length: 820, halfWidth: 48, lockAt: 1.0, fireAt: 1.4 },
} as const;
