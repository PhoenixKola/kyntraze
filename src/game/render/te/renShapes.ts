/** Target Pass E: Ren's read-only presentation shapes. Every value is derived from the sim's own constants and live mods (never a new targeting rule),
 *  so a drawn footprint is the real one. Pure: no Phaser, no state writes; The Pass E geometry checks hold it to the sim. */
import { REN } from '../../../content/heroKits';
import { REN_E, REN_R, REN_V } from '../../../content/renCombat';
import { ASH_V } from '../../../content/renEclipse';

export type RenUltEvent = 'ult_start' | 'ult_charge' | 'ult_collapse';
type Ring = { x: number; y: number; r: number; t: number; kind: string };

export const renShapes = {
  /** Crimson Break: reach is the live Q radius (Ascendant used a longer reach), the arc is the sim's half-angle */
  breakReach: (qRadius: number, form: number) => qRadius * (form === 1 ? REN.q.formReach : 1),
  breakArc: (REN.q.arcDeg * Math.PI) / 180,
  breakBeats: (form: number) => (form === 1 ? REN.q.formBeats : REN.q.beats),
  /** Meteor Rush strike radius: a confirmed hop vs the fallback rush, with the beam-width mod */
  rushBlast: (confirmed: boolean, form: number, beamWidth: number) =>
    (confirmed ? REN.e.blast : REN.e.fallbackBlast) * beamWidth * (form === 1 ? REN.e.formBlast : 1),
  bloodstarR: (sphereRadius: number) => REN.r.radius * sphereRadius,
  /** the radius of a later front (ring / rebound / echo) as the sim published it in hx.rings at the same point */
  ringRadius(rings: readonly Ring[], x: number, y: number, kind: 'ring' | 'rebound'): number | null {
    let best: Ring | null = null;
    for (const r of rings) if (r.kind === kind && Math.abs(r.x - x) < 1 && Math.abs(r.y - y) < 1 && (!best || r.t < best.t)) best = r;
    return best ? best.r : null;
  },
  /** Scarlet Rampage: slam / shoulder / empty-rush radius, each with the width mod */
  rampageR: (mode: 'slam' | 'shoulder' | 'miss', beamWidth: number) =>
    (mode === 'slam' ? REN_E.slamR : mode === 'shoulder' ? REN_E.shoulderR : REN_E.missR) * beamWidth,
  /** Crimson Catastrophe: the k-th fist point (alternating sides of the committed centre) and the sim times of each blow */
  catPoint: (tx: number, ty: number, k: number) => ({ x: tx + (k % 2 ? 1 : -1) * REN_R.fistOffset, y: ty }),
  catHitAt: (k: number) => REN_R.windup + k * REN_R.gap,
  catFinalAt: () => REN_R.windup + (REN_R.hits - 1) * REN_R.gap + REN_R.finalGap,
  /** Crimson Nova Fist pulse radius by tier and pulse index (tier 3 pulse 1 is the band ring, inner edge eruptR * 0.8) */
  novaPulseR(tier: number, i: number): number {
    if (tier <= 1) return REN_V.burstR + REN_V.burstGrow * tier;
    if (tier === 2) return i === 0 ? REN_V.burstR + REN_V.burstGrow * 2 : REN_V.spiralR + 20 * (i - 1);
    return i === 0 ? REN_V.eruptR : REN_V.ringR;
  },
  /** Eclipse Fang pulse radius by tier and pulse index */
  fangPulseR(tier: number, i: number): number {
    if (tier <= 1) return ASH_V.pulseR + ASH_V.pulseGrow * tier;
    if (tier === 2) return i === 0 ? ASH_V.pulseR + ASH_V.pulseGrow * 2 : ASH_V.followR;
    return i === 0 ? ASH_V.jawR * 0.8 : i === 1 ? ASH_V.jawR : ASH_V.eruptR;
  },
  /** Scarlet Cataclysm collapse: the sim's contact / miss radii (UltimateSystem) */
  ultCollapseR: (contact: boolean) => (contact ? 200 : 150),
} as const;
