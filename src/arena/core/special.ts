/** Special rules of an offline quick match. A match without one runs tick for tick as before. */
import type { Match } from './sim';
import { CORE_R, type CoreS, type PendingShot, type PlayerS, type Touch } from './types';
import { hyp } from './units';

export const SPECIAL_RULES = ['lowgrav', 'heavy', 'twin', 'awakened', 'guests'] as const;
export type SpecialRule = (typeof SPECIAL_RULES)[number];
export const SPECIAL_TEXT: Record<SpecialRule, { name: string; text: string }> = {
  lowgrav: { name: 'Low gravity', text: 'The core hangs in the air twice as long and rolls much further.' },
  heavy: { name: 'Heavy core', text: 'Strikes are slower, but a hard one knocks over whoever stands in its way.' },
  twin: { name: 'Two cores', text: 'Two cores are in play at once. Each goal counts and sets both back.' },
  awakened: { name: 'Awakened', text: 'Everyone plays in their last form, with one finisher after every kickoff.' },
  guests: {
    name: 'Rift guests',
    text: 'Rift creatures visit. Hit one hard to send it home: full boost.',
  },
};

interface Factors {
  gravity: number;
  drag: number;
  power: number;
  mass: number;
  knocks: boolean;
}
const PLAIN: Factors = { gravity: 1, drag: 1, power: 1, mass: 1, knocks: false },
  FACTORS: Record<SpecialRule, Factors> = {
    lowgrav: { gravity: 0.45, drag: 0.6, power: 1, mass: 1, knocks: false },
    heavy: { gravity: 1.25, drag: 1.1, power: 0.78, mass: 3.4, knocks: true },
    twin: PLAIN,
    awakened: PLAIN,
    guests: PLAIN,
  };
export const factorsOf = (rule?: SpecialRule): Factors => (rule ? FACTORS[rule] : PLAIN);
export const special = (m: Match): Factors => factorsOf(m.cfg.rule);
export const isRule = (x: unknown): x is SpecialRule => (SPECIAL_RULES as readonly unknown[]).includes(x);

/** a core with the memory that belongs to it: who touched it and which shot is on its way */
export interface Ball {
  core: CoreS;
  touches: Touch[];
  pending: PendingShot | null;
}
function swap(m: Match) {
  const s = m.spare!;
  m.spare = { core: m.core, touches: m.touches, pending: m.pending };
  m.core = s.core;
  m.touches = s.touches;
  m.pending = s.pending;
  m.swapped = !m.swapped;
}
/** the first core is the match's own core again */
export function firstCore(m: Match) {
  if (m.swapped) swap(m);
}
export function coreNear(m: Match, x: number, y: number) {
  if (m.spare && hyp(m.spare.core.x - x, m.spare.core.y - y) < hyp(m.core.x - x, m.core.y - y)) swap(m);
}
/** everything this athlete does now is about the core at their feet, or else the nearest one */
export function coreOf(m: Match, p: PlayerS) {
  if (!m.spare || m.core.holder === p.idx) return;
  if (m.spare.core.holder === p.idx) swap(m);
  else coreNear(m, p.x, p.y);
}
/** One turn for each core, always in the same order. A goal ends it. */
export function eachCore(m: Match, turn: () => void) {
  firstCore(m);
  turn();
  if (m.spare && (m.phase === 'live' || m.phase === 'so_live')) {
    swap(m);
    turn();
    firstCore(m);
    bump(m.core, m.spare.core);
  }
}
function bump(a: CoreS, b: CoreS) {
  const d = hyp(b.x - a.x, b.y - a.y);
  if (Math.abs(a.alt - b.alt) > 0.35) return;
  if (d >= CORE_R * 2 || d < 1e-6 || Math.abs(a.z - b.z) > CORE_R * 2) return;
  const nx = (b.x - a.x) / d,
    ny = (b.y - a.y) / d,
    pen = (CORE_R * 2 - d) / 2,
    vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  a.x -= nx * pen;
  a.y -= ny * pen;
  b.x += nx * pen;
  b.y += ny * pen;
  if (vn >= 0) return;
  a.vx += nx * vn;
  a.vy += ny * vn;
  b.vx -= nx * vn;
  b.vy -= ny * vn;
}
