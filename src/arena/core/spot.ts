/** Freeplay: a remembered moment (ball and player) that can be put back as often as wanted. */
import { resetKickoff } from './flow';
import type { Match } from './sim';
import { CORE_R, FIELD, PLAYER_R } from './types';
import { TUNE } from '../content/kits';
import { isUp } from './levels';
import { T } from './units';

type Body = { x: number; y: number; vx: number; vy: number };
export interface Spot {
  core: Body & { spin: number; deck: number; alt: number };
  player: Body & { fx: number; fy: number; air: number; alt: number };
}
const AHEAD = 90,
  EDGE = PLAYER_R + CORE_R * 2 + 6;

const me = (m: Match) => m.players.find(p => p.human);

export function takeSpot(m: Match): Spot | null {
  const p = me(m),
    c = m.core;
  if (!p || m.phase !== 'live') return null;
  return {
    core: { x: c.x, y: c.y, vx: c.vx, vy: c.vy, spin: c.spin, deck: c.deck, alt: c.alt },
    player: { x: p.x, y: p.y, vx: p.vx, vy: p.vy, fx: p.fx, fy: p.fy, ...(isUp(p) ? { air: 2, alt: 1 } : { air: 0, alt: 0 }) },
  };
}

/** The ball at rest just ahead of the player, on the pitch side when they stand at a wall. */
export function inFront(m: Match): Spot | null {
  const p = me(m);
  if (!p) return null;
  const inside = (x: number, y: number) => x > EDGE && x < FIELD.w - EDGE && y > EDGE && y < FIELD.h - EDGE;
  let { fx, fy } = p;
  if (!inside(p.x + fx * AHEAD, p.y + fy * AHEAD)) {
    const dx = FIELD.w / 2 - p.x,
      dy = FIELD.h / 2 - p.y,
      d = Math.hypot(dx, dy) || 1;
    fx = dx / d;
    fy = dy / d;
  }
  return {
    core: { x: p.x + fx * AHEAD, y: p.y + fy * AHEAD, vx: 0, vy: 0, spin: 0, deck: isUp(p) ? 1 : 0, alt: isUp(p) ? 1 : 0 },
    player: { x: p.x, y: p.y, vx: 0, vy: 0, fx, fy, ...(isUp(p) ? { air: 2, alt: 1 } : { air: 0, alt: 0 }) },
  };
}

export function putSpot(m: Match, s: Spot) {
  if (m.phase === 'ended') return;
  resetKickoff(m);
  if (m.phase !== 'live') m.setPhase('live', 0);
  Object.assign(m.core, s.core, {
    curve: 0,
    curveX: 0,
    curveY: 0,
    lastX: s.core.x,
    lastY: s.core.y,
    skyT: s.core.deck ? T(TUNE.skyFloat) : 0,
  });
  const p = me(m);
  if (!p) return;
  Object.assign(p, s.player, { ax: s.player.fx, ay: s.player.fy, energy: TUNE.energyMax, sigCd: 0 });
}
