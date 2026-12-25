/** Where hands, beams and the sphere are on the body for the way it faces. */
import type { Face, GameState, Cast } from './GameState';
import { blocked } from './CollisionSystem';
import { normalize } from '../core/Math';
import { PUNCH_FIST, BEAM_MUZZLE, SPHERE_RELEASE } from '../content/handAnchors';
import { KAI_SCALE, KAI_GROUND_DY } from '../assets/kaiAnimation';

export const FORM_KEY = ['base', 'f1', 'f2', 'f3'] as const;
/** Anchor table lookup that falls back to Form II until the Form III anchors exist for a table/facing. */
export const anchor = <T extends Record<string, Record<Face, { x: number; y: number }>>>(t: T, form: number, face: Face) =>
  ((t as Record<string, Record<Face, { x: number; y: number }> | undefined>)[FORM_KEY[form]] ?? t.f2)[face];
export function beamLength(x: number, y: number, dx: number, dy: number, max: number): number {
  for (let d = 0; d <= max; d += 8) if (blocked(x + dx * d, y + dy * d, 0)) return Math.max(0, d - 8);
  return max;
}
export const AXIS: Record<Face, [number, number]> = { east: [1, 0], west: [-1, 0], south: [0, 1], north: [0, -1] };
/** Cardinal sprite facing for a direction: horizontal wins ties (the same rule the renderer used before B05.1). */
export const faceOf = (dx: number, dy: number): Face =>
  Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : dy >= 0 ? 'south' : 'north';
/** Rotate the aim toward the facing axis until it is within `max` rad of it. */
export function clampToFace(dx: number, dy: number, face: Face, max: number) {
  const [ax, ay] = AXIS[face];
  const n = normalize(dx, dy);
  const a = Math.atan2(ax * n.y - ay * n.x, ax * n.x + ay * n.y); // signed angle axis -> aim
  if (Math.abs(a) <= max) return n;
  const t = Math.sign(a) * max;
  const c = Math.cos(t),
    s2 = Math.sin(t);
  return { x: ax * c - ay * s2, y: ax * s2 + ay * c };
}
/** World position of Kai's striking fist for an automatic attack facing `face` (the same exported contact anchors the Beam / Dragon use). */
export const fistWorld = (s: GameState, form: number, face: Face) => worldPoint(s, anchor(PUNCH_FIST, form, face));
export const punchOrigin = (s: GameState, c: Cast) => worldPoint(s, anchor(PUNCH_FIST, c.form, c.face));
export const worldPoint = (s: GameState, pt: { x: number; y: number }) => ({
  x: s.player.x + pt.x * KAI_SCALE,
  y: s.player.y + KAI_GROUND_DY + pt.y * KAI_SCALE,
});
/** Where the two fists meet at release, in world px: the sim lane and the thrown sphere start here (table generated from the exported sprite anchors). */
export const beamOrigin = (s: GameState, c: Cast) => worldPoint(s, anchor(BEAM_MUZZLE, c.form, c.face));
export const sphereOrigin = (s: GameState, c: Cast) => worldPoint(s, anchor(SPHERE_RELEASE, c.form, c.face));
