/** Which clip and frame fits a moment of the simulation. */
import type { FlyClip } from './flightClips';
import type { FlightView } from '../presentation/rush/flightPresentation';
import { RIFT } from '../content/stillfire';
import { BEAM, SPHERE } from '../content/abilities';
import { DRAGON, CANNON } from '../content/cometheart';

export type Facing = 'south' | 'north' | 'east' | 'west';
export type KaiBaseClip =
  | 'Idle'
  | 'Run'
  | 'BasicPunch'
  | 'Dash'
  | 'Hurt'
  | 'Death'
  | 'Beam'
  | 'Sphere'
  | 'RunLower'
  | 'RunPunchUpper'
  | 'Lunge'
  | 'Uppercut'
  | 'Slam'
  | 'Kick'
  | 'Glide'
  | 'Dive'
  | 'Jab'
  | 'Hook'
  | 'Cyclone'
  | 'Rampage'
  | 'Pound'
  | 'NovaCharge'
  | 'Takeoff'
  | 'Strike1'
  | 'Strike2'
  | 'Strike3'
  | 'Strike4'
  | 'CastQ'
  | 'CastE'
  | 'CastR'
  | 'VCharge'
  | 'VRelease'
  | 'Hover'
  | 'Blink'
  | FlyClip;
/** Transform exists only in the Form I sheets. */
export type KaiClip = KaiBaseClip | 'Transform' | 'IdleSpecial' | 'Guard' | 'Riposte';
/** Which art set is shown: the approved base Kai, or the separately authored Form I sheets (never a tinted base). */
export type KaiForm = 'base' | 'f1' | 'f2' | 'f3';
/** Leg phases per strike step in RunPunchUpper. */
export const RUN_PHASES = 8;
/** Sim dash length (MovementSystem): the Dash clip's travel frames are mapped onto it so the animation follows the real dash. */
export const SIM_DASH_SECONDS = 0.22;
export interface KaiClipInfo {
  sheet: string;
  frames: number;
  fps: number;
  loop: boolean;
  events: Record<string, number>;
  /** Clips added in B03G carry their own tight frame; Idle/Run/BasicPunch use the manifest-level frame. */
  frame_width?: number;
  frame_height?: number;
  origin_px?: [number, number];
  terminal?: 'once' | 'hold_last_frame';
}
/** Keyboard facing. A diagonal keeps the current facing if it is one of the two pressed directions, otherwise prefers horizontal: deterministic, no flicker. */
export function facingFromInput(prev: Facing, x: number, y: number): Facing {
  if (!x && !y) return prev;
  const h: Facing | null = x > 0 ? 'east' : x < 0 ? 'west' : null;
  const v: Facing | null = y > 0 ? 'south' : y < 0 ? 'north' : null;
  if (h && v) return prev === h || prev === v ? prev : h;
  return (h ?? v) as Facing;
}
/** Facing toward an offset (attack target), with hysteresis so a target near a diagonal does not flip every frame. */
export function facingFromVector(prev: Facing, dx: number, dy: number): Facing {
  const ax = Math.abs(dx),
    ay = Math.abs(dy);
  const h: Facing = dx >= 0 ? 'east' : 'west',
    v: Facing = dy >= 0 ? 'south' : 'north';
  const prevHorizontal = prev === 'east' || prev === 'west';
  if (prevHorizontal) return ax >= ay * 0.75 ? h : v;
  return ay >= ax * 0.75 ? v : h;
}
export const STRIKE_CLIP: Record<string, 'BasicPunch' | 'Lunge' | 'Uppercut' | 'Slam' | 'Kick'> = {
  kick: 'Kick',
  spin: 'Slam',
  uppercut: 'Uppercut',
  dragonfist: 'Uppercut',
  finisher: 'Kick',
};
export interface AnimFrameInput {
  /** Seconds of simulated time to advance; 0 while paused / choosing an upgrade / dead. */
  dt: number;
  alive: boolean;
  moving: boolean;
  inputX: number;
  inputY: number;
  runSpeed: number;
  dashing: boolean;
  dashX: number;
  dashY: number;
  /** Sim dash seconds left (drives the Dash clip's progress) and a one-frame flag set when the sim actually removed player HP. */
  dashRemaining?: number;
  hurt?: boolean;
  /** The sim's form flag (player.form); an edge 0 -> 1 starts the transformation, 1 -> 0 the power-down. */
  form?: number;
  /** B12 Form II reveal (sim.cinema): the whole body plays the Transform clip mapped onto this timeline. `to` = the form it ends in (B13: 3 = Stillfire Apex). */
  cinema?: { t: number; dur: number; commitAt: number; to?: number } | null;
  /** Seconds until the sim's automatic weapon fires, and whether an enemy is in range right now. */
  attackClock: number;
  hasTarget: boolean;
  targetDx: number;
  targetDy: number;
  /** Set on the render frame where the sim fired a fresh basic attack (offset to its first target). */
  shot: { dx: number; dy: number } | null;
  /** The sim's active signature ability (player.cast): its clock drives the Beam / Sphere clip so the release frame lands on the sim's release tick. */
  /** One-frame trigger: Surge Step started (plays the Lunge clip once). */
  lunge?: boolean;
  /** B25.1: kind of the auto-attack beat in flight / about to fire (selects the strike clip), Skybreaker flight seconds (0 = grounded) */
  beat?: string;
  flyT?: number /** Pass D2: index of the auto beat that fired (selects the FlyStrike frame) */;
  beatIdx?: number;
  /** P03: the shared flight presentation of this fighter (phases, lift, landing); with the authored Fly clips it drives the whole airborne body */ flight?: FlightView;
  cast?: {
    id: number;
    kind: CastKind;
    face: Facing;
    t: number;
    dur?: number;
    dirX: number;
    dirY: number;
    released?: boolean;
    rt?: number;
    form?: number;
  } | null;
}
/** `legs` is the RunLower frame drawn under the hero sprite while the attack plays during movement (null = the whole body is the clip frame). */
export interface AnimPose {
  facing: Facing;
  clip: KaiClip;
  frame: number;
  legs: number | null /** which sheet set the frame belongs to */;
  form: KaiForm /** events raised by the update that produced this pose */;
  events: readonly KaiAnimEvent[];
}
/** Minimum seconds between facing changes, so target switches and diagonal jitter cannot flip the sprite every frame. */
export const FACING_DWELL = 0.12;
/** Pass D2: the air-mode casts and their airborne pose; the dive a ground move opens on when it was asked for in the air (s) */
export const AIR_CAST_CLIP: Partial<Record<CastKind, KaiClip>> = {
  scatter: 'FlyThrow',
  flare: 'FlyThrow',
  crucible: 'FlyThrow',
  comet: 'FlyBrace',
  rift: 'FlyBrace',
};
export const AIR_DIVE_S = 0.14;
export const MAX_PUNCH_RATE = 2.5;
export const DASH_RECOVERY_SECONDS = 0.12;
/** After the Death clip has played through, hold its final frame this long before Results may appear. */
export const DEATH_RESULTS_HOLD_SECONDS = 0.35;
/** Powering down: the Transform clip's pre-commit (base hair) frames play backwards over this long. */
export const FORM_REVERT_SECONDS = 0.25;
/** Animation events raised on the update where they happen (render-side hooks for FX and, later, audio). */
export type KaiAnimEvent = 'form_start' | 'form_commit' | 'form_end';
/** Clip frame for a cast at sim time t: frames before the clip's `release` event are spread over the sim's wind-up, the rest over what is left, so the release frame lands on the release tick whatever the clip's fps. */
export type CastKind =
  'signature' | 'beam' | 'sphere' | 'dragon' | 'comet' | 'rift' | 'reversal' | 'scatter' | 'meteor' | 'flare' | 'crucible';
/** The sheet clip each cast plays: Dragonfang Rush is a body-driven BasicPunch (its `impact` frame is the release), Cometbreaker the Beam clip. */
export const CAST_CLIP: Record<CastKind, 'Beam' | 'Sphere' | 'BasicPunch' | 'Lunge' | 'Uppercut' | 'Slam'> = {
  beam: 'Beam',
  sphere: 'Sphere',
  dragon: 'BasicPunch',
  comet: 'Beam',
  rift: 'Beam',
  signature: 'Beam',
  reversal: 'Sphere',
  scatter: 'BasicPunch',
  meteor: 'Lunge',
  flare: 'Uppercut',
  crucible: 'Slam',
};
/** Silver Rift: anticipation, a seamless looping charge hold (events hold_start..hold_end) for as long as E is held, then the release tail. Instinct Reversal spreads the whole Sphere clip over the string of strikes. */
export function riftFrame(a: KaiClipInfo, t: number, dur: number | undefined, released: boolean, rt: number): number {
  const hs = a.events.hold_start ?? 3,
    he = Math.max(hs, a.events.hold_end ?? hs + 3),
    rel = a.events.release ?? he + 1;
  if (!released) {
    if (t < RIFT.minCharge) return Math.min(hs - 1, Math.floor((t / RIFT.minCharge) * hs));
    return hs + (Math.floor((t - RIFT.minCharge) * Math.max(8, a.fps)) % (he - hs + 1));
  }
  const tail = Math.max(0.1, (dur ?? t + 0.5) - (t - rt));
  return Math.min(a.frames - 1, rel + Math.floor(Math.min(0.999999, rt / tail) * (a.frames - rel)));
}
/** Charged signature techniques: Solar Vortex plays the Sphere palm-orb clip, Thunderstar Breaker the braced Lunge thrust, Singularity Palm the precise BasicPunch palm. Charge ramps into the clip's coil frame and holds there (a planted palm, never the beam stance); the release frame lands on the sim's release and the rest plays out the recovery. */
export const SIG_CLIP: Record<number, 'Sphere' | 'Lunge' | 'BasicPunch'> = { 1: 'Sphere', 2: 'Lunge', 3: 'BasicPunch' };
export function sigFrame(a: KaiClipInfo, t: number, dur: number | undefined, released: boolean, rt: number): number {
  const rel = Math.max(2, a.events.release ?? a.events.impact ?? Math.floor(a.frames / 2)),
    hold = rel - 1;
  if (!released) return t < 0.3 ? Math.min(hold, Math.floor((t / 0.3) * hold)) : hold - (Math.floor(t * 7) % 2);
  const tail = Math.max(0.1, (dur ?? t + 0.5) - (t - rt));
  return Math.min(a.frames - 1, rel + Math.floor(Math.min(0.999999, rt / tail) * (a.frames - rel)));
}
export function castFrame(a: KaiClipInfo, kind: CastKind, t: number, dur?: number, released = false, rt = 0): number {
  if (kind === 'signature') return sigFrame(a, t, dur, released, rt);
  if (kind === 'rift') return riftFrame(a, t, dur, released, rt);
  if (kind === 'reversal') return Math.min(a.frames - 1, Math.floor(((t * 5) % 1) * Math.min(a.frames, 10)) + (released ? 0 : 0)); // a sustained string of strikes loops a quick strike motion
  if (kind === 'scatter') {
    const imp = a.events.impact ?? Math.floor(a.frames / 2),
      lo = Math.max(0, imp - 3),
      hi = Math.min(a.frames - 1, imp + 2);
    return lo + Math.floor(((t / 0.14) % 1) * (hi - lo + 1));
  }
  if (kind === 'meteor') {
    const imp = a.events.impact ?? a.events.release ?? Math.floor(a.frames / 2),
      lo = Math.max(0, imp - 3),
      hi = Math.min(a.frames - 1, imp + 2);
    return t < 0.12 ? Math.max(0, Math.floor((t / 0.12) * lo)) : lo + Math.floor((((t - 0.12) / 0.17) % 1) * (hi - lo + 1));
  }
  if (kind === 'flare' || kind === 'crucible') {
    const rel = a.events.release ?? Math.floor(a.frames / 2),
      tr = kind === 'flare' ? 0.2 : 0.55;
    if (t < tr) return Math.min(rel - 1, Math.max(0, Math.floor((t / tr) * rel)));
    return Math.min(
      a.frames - 1,
      rel + Math.floor(Math.min(0.999999, (t - tr) / Math.max(0.1, (dur ?? tr + 0.5) - tr)) * (a.frames - rel)),
    );
  }
  const rel = (kind === 'dragon' ? a.events.impact : a.events.release) ?? Math.floor(a.frames / 2);
  const tr = kind === 'beam' ? BEAM.charge : kind === 'sphere' ? SPHERE.gather : kind === 'dragon' ? DRAGON.windup : CANNON.gather;
  const total =
    dur ??
    (kind === 'beam'
      ? BEAM.charge + BEAM.fire + BEAM.recover
      : kind === 'sphere'
        ? SPHERE.gather + SPHERE.recover
        : kind === 'dragon'
          ? DRAGON.windup + DRAGON.lunge + DRAGON.recover
          : CANNON.gather + CANNON.fire + CANNON.recover);
  if (t < tr) return Math.min(rel - 1, Math.max(0, Math.floor((t / tr) * rel)));
  return Math.min(a.frames - 1, rel + Math.floor(Math.min(0.999999, (t - tr) / (total - tr)) * (a.frames - rel)));
}
