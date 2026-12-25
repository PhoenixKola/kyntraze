/** Target Pass E: Astra's read-only presentation shapes, taken from her kit (content/astraKit.ts) and the sim's own branches and live mods (never a new
 *  targeting rule), so every drawn field, orbit, well, line and snap is the resolved one. Pure: no Phaser, no state writes. */
import { ASTRA } from '../../../content/astraKit';

const has = (branches: readonly string[], id: string) => branches.includes(id);
export const astraShapes = {
  /** Gravity Crush radius as cast (c.len): form radius, scaled by qRadius, Overdrive and Crushing Pressure */
  crushR: (form: number, qRadius: number, od: boolean, branches: readonly string[]) =>
    ASTRA.q.radius[form] * (qRadius / ASTRA.base.qRadius) * (od ? ASTRA.od.qRadius : 1) * (has(branches, 'crushing_pressure') ? 0.88 : 1),
  /** the clock of every damaging pulse of a Crush form (base one snap, Dominion outer + inner, Empress three lifted pulses + the slam) */
  crushPulses: (form: number) => ASTRA.q.pulses[form].map(([at]) => at),
  crushWindup: (form: number) => ASTRA.q.windup[form],
  crushPullFrom: (form: number) => ASTRA.q.pullFrom[form],
  /** Gravitic Collapse: a jump is searched every `every` s and snaps 0.16 s after it lands, at most `jumps` times */
  chainSnapAt: (k: number) => ASTRA.q.chain.every * (k + 1) + 0.16,
  chainJumps: ASTRA.q.chain.jumps,
  /** Imperial Crush zone: pulse clock and life */
  zoneEvery: ASTRA.q.zone.every,
  zoneDur: ASTRA.q.zone.dur,
  /** Orbit Blades orbit radius (beamWidth widens it) and the 0.78 squash bladePos uses (not the 0.56 ground squash) */
  orbitR: (form: number, beamWidth: number) => ASTRA.e.radius[form] * beamWidth,
  orbitSquash: 0.78,
  orbitLift: 14,
  /** Crown of Blades expiry burst radius; Celestial Arsenal final line length and full width */
  expiryR: ASTRA.e.expiry.radius,
  lineLen: ASTRA.e.release.len,
  lineWidth: ASTRA.e.release.width,
  /** Event Horizon radius (sphereRadius and Deep Well), the Dominion's tightened radius after the swirl, its safe centre, and the aftershock reach */
  wellR: (form: number, sphereRadius: number, branches: readonly string[]) =>
    ASTRA.r.radius[form] * sphereRadius * (has(branches, 'deep_well') ? 0.9 : 1),
  wellTight: (form: number, t: number) => (form === 1 && t >= ASTRA.r.swirlUntil ? 0.85 : 1),
  safeR: ASTRA.r.carryKeep,
  aftershockR: 1.15,
  /** when a well collapses (Empress 0.6 s before its end) */
  wellCollapseAt: (form: number, dur: number) => (form === 2 ? dur - 0.6 : dur),
  /** Verdict / Decree radius and its windup and snap clocks */
  verdictR: (form: number) => ASTRA.v.radius[form],
  verdictWindup: (form: number) => ASTRA.v.windup[form],
  verdictSnapAt: (form: number) => ASTRA.v.snapAt[form],
  /** Sovereign Orbit finisher radius */
  finisherR: ASTRA.auto.finisher.radius,
  /** Worldbreaker: per-form radius, lift and slam clocks */
  ultR: (form: number) => ASTRA.ult.radius[form],
  ultLiftAt: ASTRA.ult.liftAt,
  ultSlamAt: (form: number) => ASTRA.ult.slamAt[form],
  ultDur: (form: number) => ASTRA.ult.dur[form],
} as const;
