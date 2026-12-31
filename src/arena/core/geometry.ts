/** Shared field geometry: the same data feeds physics, the renderer and the generated art overlay. Points are quantised so every runtime builds identical walls. */
import { FIELD, GOAL_BOT, GOAL_TOP, PAD, RING_BOT, RING_TOP, type Team } from './types';
export interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  nx: number;
  ny: number;
  dx: number;
  dy: number;
  len2: number;
}
const q = (v: number) => Math.round(v * 1000) / 1000;
const seg = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number): Seg => {
  const dx = bx - ax,
    dy = by - ay,
    l = Math.hypot(nx, ny);
  return { ax, ay, bx, by, nx: nx / l, ny: ny / l, dx, dy, len2: dx * dx + dy * dy };
};
const ARC = 8;
function corner(cx: number, cy: number, a0: number, out: Seg[]) {
  const R = FIELD.corner;
  let px = q(cx + R * Math.cos(a0)),
    py = q(cy + R * Math.sin(a0));
  for (let i = 1; i <= ARC; i++) {
    const a = a0 + (Math.PI / 2) * (i / ARC),
      x = q(cx + R * Math.cos(a)),
      y = q(cy + R * Math.sin(a));
    out.push(seg(px, py, x, y, cx - (px + x) / 2, cy - (py + y) / 2));
    px = x;
    py = y;
  }
}
function build(top: number, bot: number): Seg[] {
  const { w, h, corner: c, goalD: D } = FIELD,
    s: Seg[] = [];
  s.push(seg(c, 0, w - c, 0, 0, 1), seg(c, h, w - c, h, 0, -1));
  corner(c, c, Math.PI, s);
  corner(w - c, c, -Math.PI / 2, s);
  corner(w - c, h - c, 0, s);
  corner(c, h - c, Math.PI / 2, s);
  if (bot > top) {
    s.push(seg(0, c, 0, top, 1, 0), seg(0, bot, 0, h - c, 1, 0), seg(w, c, w, top, -1, 0), seg(w, bot, w, h - c, -1, 0));
    s.push(seg(0, top, -D, top, 0, 1), seg(-D, top, -D, bot, 1, 0), seg(-D, bot, 0, bot, 0, -1));
    s.push(seg(w, top, w + D, top, 0, 1), seg(w + D, top, w + D, bot, -1, 0), seg(w + D, bot, w, bot, 0, -1));
  } else s.push(seg(0, c, 0, h - c, 1, 0), seg(w, c, w, h - c, -1, 0));
  return s;
}
export const CORE_WALLS = build(GOAL_TOP, GOAL_BOT),
  SKY_WALLS = build(RING_TOP, RING_BOT),
  PLAYER_WALLS = build(0, 0);
export const POSTS = [
  { x: 0, y: GOAL_TOP },
  { x: 0, y: GOAL_BOT },
  { x: FIELD.w, y: GOAL_TOP },
  { x: FIELD.w, y: GOAL_BOT },
] as const;
export const SKY_POSTS = [
  { x: 0, y: RING_TOP },
  { x: 0, y: RING_BOT },
  { x: FIELD.w, y: RING_TOP },
  { x: FIELD.w, y: RING_BOT },
] as const;
/** did a wall bounce happen on a goal post? (its event sits exactly on the post) */
export const onPost = (x: number, y: number) => [...POSTS, ...SKY_POSTS].some(p => p.x === x && p.y === y);
/** Team 0 defends the left goal and attacks right. */
export const goalX = (defending: Team) => (defending === 0 ? 0 : FIELD.w);
export const attackDir = (t: Team) => (t === 0 ? 1 : -1);

/** Boost pads: 16 small and 4 big ones on the pitch, 8 orbs in the Sky Arena, and the 4 launch pads that throw a rolling core up there. */
export interface PadAt {
  id: number;
  x: number;
  y: number;
  big: boolean;
  kind: number;
}
const HALF: [number, number, number][] = [
  [PAD.small, 390, 675],
  [PAD.small, 560, 250],
  [PAD.small, 560, 1100],
  [PAD.small, 860, 470],
  [PAD.small, 860, 880],
  [PAD.small, 300, 420],
  [PAD.small, 300, 930],
  [PAD.big, 190, 190],
  [PAD.big, 190, 1160],
  [PAD.orb, 420, 675],
  [PAD.orb, 820, 330],
  [PAD.orb, 820, 1020],
  [PAD.launch, 880, 180],
  [PAD.launch, 880, 1170],
];
const MIDDLE: [number, number, number][] = [
  [PAD.small, 1200, 230],
  [PAD.small, 1200, 1120],
  [PAD.orb, 1200, 360],
  [PAD.orb, 1200, 990],
];
export const PADS: PadAt[] = [...HALF, ...HALF.map(([k, x, y]) => [k, FIELD.w - x, y]), ...MIDDLE].map(([kind, x, y], id) => ({
  id,
  x,
  y,
  big: kind === PAD.big,
  kind,
}));
/** the pads of the pitch that only fill boost */
export const FUEL_PADS = PADS.filter(p => p.kind <= PAD.big),
  SKY_ORBS = PADS.filter(p => p.kind === PAD.orb),
  LAUNCH_PADS = PADS.filter(p => p.kind === PAD.launch);
/** Mirrored kickoff slots by team size (index 0 nearest the core). Team 0 shown; team 1 mirrors x and faces left. */
export const FORMATION: Record<number, [number, number][]> = {
  1: [[930, 675]],
  2: [
    [960, 550],
    [700, 840],
  ],
  3: [
    [960, 675],
    [740, 420],
    [740, 930],
  ],
};
export const slotFor = (team: Team, n: number, i: number): [number, number] => {
  const f = (FORMATION[n] ?? FORMATION[3])[i % 3 < n ? i : i % n];
  return team === 0 ? [f[0], f[1]] : [FIELD.w - f[0], f[1]];
};
