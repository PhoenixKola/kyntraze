/** The two floors of the arena: the pitch (0) and the Sky Arena above it (1). Whatever moves carries `alt`, 0 to 1, between them; `z` stays the height above its own floor. */
import { clamp } from '../../core/Math';
import { TUNE } from '../content/kits';
import { GOAL_BOT, GOAL_TOP, RING_BOT, RING_TOP, type CoreS } from './types';
import type { Match } from './sim';
import { special } from './special';
import { DT } from './types';
import { T, hyp } from './units';

interface High {
  alt: number;
}
/** close enough in height to touch each other */
export const level = (a: High, b: High) => Math.abs(a.alt - b.alt) < 0.35;
export const isUp = (a: High) => a.alt > 0.65;
export const isDown = (a: High) => a.alt < 0.35;
/** the opening a core on this floor can score through, top and bottom */
export const mouth = (sky: boolean): [number, number] => (sky ? [RING_TOP, RING_BOT] : [GOAL_TOP, GOAL_BOT]);

/** The core leaves the pitch for the Sky Arena and keeps a part of its pace. */
export function sendUp(match: Match, keep: number) {
  const c = match.core;
  c.deck = 1;
  c.skyT = T(TUNE.skyFloat);
  c.vx *= keep;
  c.vy *= keep;
  c.z = 0;
  c.vz = 0;
  c.curve = 0;
  match.emit({ t: 'corerise', x: c.x, y: c.y });
}
export function sendDown(match: Match) {
  const c = match.core;
  c.deck = 0;
  c.skyT = 0;
  c.z = 0;
  c.vz = 0;
}
/** One tick between the floors: carried along by its holder, else rising, floating out its time, or falling. */
export function moveLevel(match: Match) {
  const c = match.core,
    by = match.players[c.holder];
  if (by && by.air > 0 && by.air < 4) {
    // it is taken along, not pulled down in one go
    c.alt += clamp(by.alt - c.alt, -DT / 0.12, DT / 0.12);
    c.deck = by.air === 3 ? 0 : 1;
    c.skyT = T(TUNE.skyFloat);
    if (c.alt === 0) c.deck = 0;
    return;
  }
  if (c.deck === 1) {
    c.alt = Math.min(1, c.alt + DT / TUNE.coreRise);
    if (c.alt === 1 && c.z <= 0 && --c.skyT <= 0) sendDown(match);
    return;
  }
  if (c.alt <= 0) return;
  c.alt = Math.max(0, c.alt - DT / (hyp(c.vx, c.vy) > TUNE.meteorPower * 0.8 ? TUNE.meteorFall : TUNE.coreFall));
  if (c.alt > 0) return;
  c.z = 1;
  c.vz = TUNE.landBounce * Math.sqrt(special(match).gravity);
  match.emit({ t: 'coreland', x: c.x, y: c.y });
}
/** where a falling core will come down */
export function landing(c: Pick<CoreS, 'x' | 'y' | 'vx' | 'vy' | 'alt'>, drag = 1): { x: number; y: number } {
  const t = c.alt * TUNE.coreFall,
    k = TUNE.coreFriction * TUNE.skyDrag * drag,
    f = (1 - Math.exp(-k * t)) / k;
  return { x: c.x + c.vx * f, y: c.y + c.vy * f };
}
