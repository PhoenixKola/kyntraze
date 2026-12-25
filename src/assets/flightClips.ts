/** P03: the authored flight clips every transformed form may carry (art/p03/tools/posekit.py, set "fly") and the one mapping from the shared flight presentation
 *  phase to a clip and frame. All three animators (Kai, the legacy heroes, registered profile heroes) call this, so a form's flight reads the same way whichever
 *  renderer draws it. A set without these clips returns null and the animator keeps its older flight mapping. */
import type { FlightView } from '../presentation/rush/flightPresentation';
import { FLIGHT } from '../presentation/rush/flightPresentation';

import type { FlyClip } from './flyClipNames';
export { FLY_CLIPS, type FlyClip } from './flyClipNames';
export interface FlyClipInfo {
  frames: number;
  fps: number;
  loop: boolean;
  events: Record<string, number | undefined>;
}
/** seconds of an accepted lift request before the body leaves the ground (every hero's holdToLift) */
const GATHER_S = 0.28;

const span = (a: FlyClipInfo, from: number, to: number, u: number) =>
  Math.min(a.frames - 1, from + Math.floor(Math.min(0.999, Math.max(0, u)) * Math.max(1, to - from)));
/** `striking`: an auto strike or a short airborne act is on screen right now (drawn with the air-cast pose); `clock` = seconds for looping clips */
export function flightClip(
  v: FlightView,
  info: (c: FlyClip) => FlyClipInfo | undefined,
  striking: boolean,
  clock: number,
): { clip: FlyClip; frame: number } | null {
  const loop = (c: FlyClip, a: FlyClipInfo) => {
    const n = Math.floor(v.t * a.fps + 1e-6),
      lead = a.events.loop_start ?? 0; // frames before loop_start play once as the phase begins
    return {
      clip: c,
      frame: !a.loop
        ? Math.min(a.frames - 1, n)
        : !lead
          ? Math.floor(clock * a.fps + 1e-6) % a.frames
          : n < lead
            ? n
            : lead + ((n - lead) % (a.frames - lead)),
    };
  };
  const pick = (...cs: FlyClip[]) => {
    for (const c of cs) {
      const a = info(c);
      if (a) return { c, a };
    }
    return null;
  };
  switch (v.phase) {
    case 'ground':
      return null;
    case 'gather': {
      const r = pick('FlyRise');
      if (!r) return null;
      const rel = r.a.events.release ?? 3;
      return { clip: r.c, frame: span(r.a, 0, rel, v.t / GATHER_S) };
    }
    case 'rise': {
      const r = pick('FlyRise');
      if (!r) return null;
      const rel = r.a.events.release ?? 3;
      return { clip: r.c, frame: Math.min(r.a.frames - 1, rel + Math.floor(v.t * r.a.fps + 1e-6)) };
    }
    case 'slam': {
      const r = pick('FlySlam');
      if (!r) return null;
      const imp = r.a.events.impact ?? 2;
      return {
        clip: r.c,
        frame:
          v.t < FLIGHT.slamDrop
            ? span(r.a, 0, imp, v.t / FLIGHT.slamDrop)
            : span(r.a, imp, r.a.frames, (v.t - FLIGHT.slamDrop) / FLIGHT.slamHold),
      };
    }
    case 'land': {
      const r = pick('FlyLand');
      if (!r) return null;
      const td = r.a.events.touchdown ?? 1;
      return {
        clip: r.c,
        frame:
          v.t < FLIGHT.landDrop
            ? span(r.a, 0, td, v.t / FLIGHT.landDrop)
            : span(r.a, td, r.a.frames, (v.t - FLIGHT.landDrop) / FLIGHT.landHold),
      };
    }
    default: {
      if (striking) {
        const r = pick('FlyCast');
        if (r) return loop(r.c, r.a);
      }
      const r =
        v.phase === 'bank'
          ? pick('FlyBank', 'FlyCruise', 'FlyHover')
          : v.phase === 'brake'
            ? pick('FlyBrake', 'FlyHover')
            : v.phase === 'cruise'
              ? pick('FlyCruise', 'FlyHover')
              : pick('FlyHover', 'FlyCruise');
      return r ? loop(r.c, r.a) : null;
    }
  }
}
