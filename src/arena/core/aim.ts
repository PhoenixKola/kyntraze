/** Where the core is really sent: passes look for a teammate near the aim and lead them, and the optional aim help turns a near miss into the goal mouth. Pure, shared by the rules and by the marker on the pitch. */
import { clamp } from '../../core/Math';
import { TUNE } from '../content/kits';
import { goalX } from './geometry';
import { CORE_R, FIELD, GOAL_BOT, GOAL_TOP, PLAYER_R, RING_BOT, RING_TOP, type Team } from './types';
const hyp = Math.hypot;
interface Mate {
  idx: number;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
}
interface Pt {
  x: number;
  y: number;
}

/** how far from the athlete's centre a strike still meets the core */
export const strikeReach = (help: boolean, formReach: number) => PLAYER_R + CORE_R + TUNE.reach + formReach + (help ? TUNE.helpReach : 0);
/** the narrowest angle (as a cosine) between aim and core; with aim help the core may be anywhere around the athlete */
export const strikeArc = (help: boolean, arcCos: number) => (help ? -2 : arcCos);
/** the teammate a pass along (ax, ay) goes to, or -1 when nobody stands near that line */
export function passTarget(players: readonly Mate[], me: Mate, ax: number, ay: number, from: Pt): number {
  let best = -1,
    top = -9;
  for (const q of players) {
    if (!q.active || q.team !== me.team || q.idx === me.idx) continue;
    const dx = q.x - from.x,
      dy = q.y - from.y,
      d = hyp(dx, dy);
    if (d < TUNE.passMin || d > TUNE.passMax) continue;
    const cos = (dx * ax + dy * ay) / d,
      score = cos - d / 6000;
    if (cos >= TUNE.passCone && score > top) {
      top = score;
      best = q.idx;
    }
  }
  return best;
}
/** direction and speed of a pass so that it arrives in front of the mate at a speed they can play */
export function passShot(q: Mate, from: Pt, drag = 1): { x: number; y: number; speed: number } {
  const k = TUNE.coreFriction * drag;
  let tx = q.x,
    ty = q.y,
    speed: number = TUNE.passPower;
  for (let n = 0; n < 3; n++) {
    const d = hyp(tx - from.x, ty - from.y);
    speed = clamp(d * k + TUNE.passArrive, TUNE.passPower * 0.85, TUNE.passFast);
    const t = Math.min(1.1, -Math.log(Math.max(0.2, 1 - (d * k) / speed)) / k);
    tx = clamp(q.x + q.vx * t * 0.8, 50, FIELD.w - 50);
    ty = clamp(q.y + q.vy * t * 0.8, 50, FIELD.h - 50);
  }
  const dx = tx - from.x,
    dy = ty - from.y,
    d = hyp(dx, dy) || 1;
  return { x: dx / d, y: dy / d, speed };
}
/** a strike that would miss the opening by a little is turned to its nearest edge; anything else keeps the player's own aim */
export function helpAim(team: Team, ax: number, ay: number, from: Pt, sky = false): [number, number] {
  const gx = goalX(team === 0 ? 1 : 0),
    dx = gx - from.x;
  if (dx * ax <= 0 || Math.abs(ax) < 0.2) return [ax, ay];
  const at = from.y + (ay / ax) * dx,
    y = clamp(at, (sky ? RING_TOP : GOAL_TOP) + 36, (sky ? RING_BOT : GOAL_BOT) - 36);
  if (y === at) return [ax, ay];
  const d = hyp(dx, y - from.y) || 1,
    nx = dx / d,
    ny = (y - from.y) / d;
  return nx * ax + ny * ay >= TUNE.helpCos ? [nx, ny] : [ax, ay];
}
