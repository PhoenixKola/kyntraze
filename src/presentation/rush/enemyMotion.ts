/** Enemy motion sheets (scripts/build-enemy-motion.py): 16 poses per view (east, south, north) in an 8-column grid; the B07 sheet stays for the death frames. */
export const MOTION_KINDS = ['pursuer', 'flanker', 'bruiser', 'ranged', 'aegis', 'cantor'] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];
export const enemyMotionKey = (k: string) => `enemy-motion-${k}`; export const enemyMotionUrl = (k: string) => `/art/enemies/motion/${k}.webp`;
export const enemyMotionManifestKey = (k: string) => `enemy-motion-manifest-${k}`; export const enemyMotionManifestUrl = (k: string) => `/art/enemies/motion/${k}.json`;
export interface EnemyMotionManifest { frame_width: number; frame_height: number; origin_px: [number, number]; frames_per_view: number; views: string[]; fps: number; clips: Record<'move' | 'windup' | 'strike' | 'recover' | 'hurt' | 'idle', number[]> }
export type EnemyView = 'east' | 'south' | 'north';
/** Which view a mob shows: its smoothed travel (or aim) direction, with hysteresis so a diagonal walker does not flicker between side and front. */
export function pickView(cur: EnemyView, dx: number, dy: number): EnemyView {
  const ax = Math.abs(dx), ay = Math.abs(dy); if (ax + ay < 1e-3) return cur;
  if (cur === 'east') return ay > ax * 1.45 ? (dy > 0 ? 'south' : 'north') : 'east';
  if (ax > ay * 1.2) return 'east'; return dy > 0 ? 'south' : 'north';
}
export interface MotionPick { mode: string; windupProg: number; modeAge: number; recoverU: number; hurt: number; hurtPose: number; walkT: number; speedK: number; moving: boolean }
/** Pose index within one view: two-step wind-up, release then follow-through, follow-through into recover, two-step hurt, an 8-frame walk and a held idle. */
export function pickMotionFrame(m: Pick<EnemyMotionManifest, 'clips' | 'fps'>, i: MotionPick): number {
  const c = m.clips;
  if (i.mode === 'windup') return i.windupProg < 0.4 ? c.windup[0] : c.windup[1];
  if (i.mode === 'strike') return i.modeAge < 0.09 ? c.strike[0] : c.strike[1];
  if (i.mode === 'recover') return i.recoverU < 0.4 ? c.strike[1] : c.recover[0];
  if (i.hurt > 0) return i.hurt > i.hurtPose * 0.5 ? c.hurt[0] : c.hurt[1];
  if (!i.moving) return c.idle[0];
  return c.move[Math.floor(i.walkT * m.fps * i.speedK) % c.move.length];
}
