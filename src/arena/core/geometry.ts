/** Shared field geometry: the same data feeds physics, the renderer and the generated art overlay. Points are quantised so every runtime builds identical walls. */
import { FIELD, GOAL_BOT, GOAL_TOP, type Team } from './types';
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
function build(pockets: boolean): Seg[] {
  const { w, h, corner: c, goalD: D } = FIELD,
    s: Seg[] = [];
  s.push(seg(c, 0, w - c, 0, 0, 1), seg(c, h, w - c, h, 0, -1));
  corner(c, c, Math.PI, s);
  corner(w - c, c, -Math.PI / 2, s);
  corner(w - c, h - c, 0, s);
  corner(c, h - c, Math.PI / 2, s);
  if (pockets) {
    s.push(
      seg(0, c, 0, GOAL_TOP, 1, 0),
      seg(0, GOAL_BOT, 0, h - c, 1, 0),
      seg(w, c, w, GOAL_TOP, -1, 0),
      seg(w, GOAL_BOT, w, h - c, -1, 0),
    );
    s.push(seg(0, GOAL_TOP, -D, GOAL_TOP, 0, 1), seg(-D, GOAL_TOP, -D, GOAL_BOT, 1, 0), seg(-D, GOAL_BOT, 0, GOAL_BOT, 0, -1));
    s.push(seg(w, GOAL_TOP, w + D, GOAL_TOP, 0, 1), seg(w + D, GOAL_TOP, w + D, GOAL_BOT, -1, 0), seg(w + D, GOAL_BOT, w, GOAL_BOT, 0, -1));
  } else s.push(seg(0, c, 0, h - c, 1, 0), seg(w, c, w, h - c, -1, 0));
  return s;
}
export const CORE_WALLS = build(true),
  PLAYER_WALLS = build(false);
export const POSTS = [
  { x: 0, y: GOAL_TOP },
  { x: 0, y: GOAL_BOT },
  { x: FIELD.w, y: GOAL_TOP },
  { x: FIELD.w, y: GOAL_BOT },
] as const;
/** did a wall bounce happen on a goal post? (its event sits exactly on the post) */
export const onPost = (x: number, y: number) => POSTS.some(p => p.x === x && p.y === y);
/** Team 0 defends the left goal and attacks right. */
export const goalX = (defending: Team) => (defending === 0 ? 0 : FIELD.w);
export const attackDir = (t: Team) => (t === 0 ? 1 : -1);

/** Boost pads: 8 small (4 per half, mirrored) and 2 medium (1 per half). */
const SMALL: [number, number][] = [
  [360, 150],
  [360, 750],
  [560, 300],
  [560, 600],
];
export const PADS: { id: number; x: number; y: number; big: boolean }[] = (() => {
  const out: { id: number; x: number; y: number; big: boolean }[] = [];
  let id = 0;
  for (const [x, y] of SMALL) out.push({ id: id++, x, y, big: false });
  for (const [x, y] of SMALL) out.push({ id: id++, x: FIELD.w - x, y, big: false });
  out.push({ id: id++, x: 140, y: 450, big: true }, { id: id++, x: FIELD.w - 140, y: 450, big: true });
  return out;
})();
/** Mirrored kickoff slots by team size (index 0 nearest the core). Team 0 shown; team 1 mirrors x and faces left. */
export const FORMATION: Record<number, [number, number][]> = {
  1: [[620, 450]],
  2: [
    [640, 360],
    [480, 560],
  ],
  3: [
    [640, 450],
    [500, 280],
    [500, 620],
  ],
};
export const slotFor = (team: Team, n: number, i: number): [number, number] => {
  const f = (FORMATION[n] ?? FORMATION[3])[i % 3 < n ? i : i % n];
  return team === 0 ? [f[0], f[1]] : [FIELD.w - f[0], f[1]];
};
