/** Renderer-independent city simulation: the avatar's input-to-motion, the familiar's follow behaviour and resident patrols. Bounded delta time, normalised diagonals, one collision path (NavGrid.step), no DOM and no clocks. */
import type { Dir } from '../content';
import { dist, type NavGrid, type Pt } from './nav';

/** a city walk and a run (Run cycle); the stepping cycle is stride-matched to these in locomotion.ts */
export const WALK = 190,
  SPRINT = 400,
  ACCEL = 1500,
  DECEL = 2100,
  MAX_DT = 0.05;
export interface Intent {
  x: number;
  y: number;
  sprint: boolean;
}
const clampDt = (dt: number) => Math.min(MAX_DT, Math.max(0, dt));
/** Nearest cardinal facing with hysteresis, so a slight stick wobble never flips the sprite. */
export function facing(prev: Dir, vx: number, vy: number): Dir {
  if (Math.hypot(vx, vy) < 8) return prev;
  const horiz = Math.abs(vx) > Math.abs(vy),
    prevHoriz = prev === 'east' || prev === 'west';
  const useHoriz =
    horiz === prevHoriz
      ? horiz
      : Math.abs(vx) > Math.abs(vy) * (prevHoriz ? 0.78 : 1.28)
        ? true
        : Math.abs(vy) > Math.abs(vx) * (prevHoriz ? 1.28 : 0.78)
          ? false
          : prevHoriz;
  return useHoriz ? (vx > 0 ? 'east' : 'west') : vy > 0 ? 'south' : 'north';
}
const dirFromTo = (a: Pt, b: Pt, prev: Dir): Dir => facing(prev, b[0] - a[0], b[1] - a[1]);

export class Avatar {
  pos: Pt;
  vel: Pt = [0, 0];
  face: Dir;
  path: Pt[] = [];
  sprinting = false;
  frozen = false;
  steps = 0;
  private stride = 0;
  constructor(
    private nav: NavGrid,
    at: Pt,
    face: Dir = 'south',
  ) {
    this.pos = nav.nearest(at[0], at[1]);
    this.face = face;
  }
  setNav(nav: NavGrid, at: Pt, face: Dir) {
    this.nav = nav;
    this.pos = nav.nearest(at[0], at[1]);
    this.vel = [0, 0];
    this.path = [];
    this.face = face;
  }
  get moving() {
    return Math.hypot(this.vel[0], this.vel[1]) > 12;
  }
  walkTo(to: Pt): boolean {
    const p = this.nav.path(this.pos, to);
    if (!p) return false;
    this.path = p;
    return true;
  }
  stop() {
    this.vel = [0, 0];
    this.path = [];
  }
  /** @returns true on the frame a footstep lands */
  update(dt: number, input: Intent): boolean {
    dt = clampDt(dt);
    if (dt <= 0) return false;
    let ix = input.x,
      iy = input.y;
    const mag = Math.hypot(ix, iy);
    if (this.frozen) {
      ix = iy = 0;
      this.path = [];
    } else if (mag > 0.02) {
      this.path = [];
      if (mag > 1) {
        ix /= mag;
        iy /= mag;
      }
    } else if (this.path.length) {
      const [tx, ty] = this.path[0],
        dx = tx - this.pos[0],
        dy = ty - this.pos[1],
        d = Math.hypot(dx, dy);
      if (d < 8) {
        this.path.shift();
      } else {
        ix = dx / d;
        iy = dy / d;
      }
    }
    const top = input.sprint && !this.frozen ? SPRINT : WALK,
      tx = ix * top,
      ty = iy * top;
    const rate = (tx || ty ? ACCEL : DECEL) * dt,
      ddx = tx - this.vel[0],
      ddy = ty - this.vel[1],
      dd = Math.hypot(ddx, ddy);
    this.vel = dd <= rate ? [tx, ty] : [this.vel[0] + (ddx / dd) * rate, this.vel[1] + (ddy / dd) * rate];
    this.sprinting = input.sprint && mag > 0.02;
    const before = this.pos;
    this.pos = this.nav.step(this.pos, this.vel[0] * dt, this.vel[1] * dt);
    if (this.pos[0] === before[0] && this.pos[1] === before[1] && (tx || ty)) {
      this.vel = [0, 0];
      if (this.path.length) this.path.shift();
    }
    this.face = facing(this.face, this.vel[0], this.vel[1]);
    const moved = dist(before, this.pos);
    this.stride += moved;
    if (this.stride > 58) {
      this.stride = 0;
      this.steps++;
      return true;
    }
    return false;
  }
}

export type FamState = 'idle' | 'move' | 'react';
export class Follower {
  pos: Pt;
  state: FamState = 'idle';
  flip = false;
  hover = 0;
  catchUp = 0;
  reactT = 0;
  private stuck = 0;
  private t = 0;
  constructor(
    private nav: NavGrid,
    at: Pt,
    private gap = 74,
  ) {
    this.pos = nav.nearest(at[0], at[1]);
  }
  setNav(nav: NavGrid, at: Pt) {
    this.nav = nav;
    this.pos = nav.nearest(at[0], at[1]);
    this.catchUp = 0;
  }
  react() {
    this.reactT = 0.9;
  }
  /** @returns true on the frame it catches up with an intentional effect after being left far behind */
  update(dt: number, owner: Pt, ownerFace: Dir): boolean {
    dt = clampDt(dt);
    this.t += dt;
    let jumped = false;
    const back: Pt = ownerFace === 'east' ? [-1, 0.12] : ownerFace === 'west' ? [1, 0.12] : ownerFace === 'north' ? [0.2, 1] : [-0.3, -0.5];
    const want = this.nav.nearest(owner[0] + back[0] * this.gap, owner[1] + back[1] * this.gap * 0.55),
      d = dist(this.pos, want);
    if (dist(this.pos, owner) > 640 || this.stuck > 1.2) {
      this.pos = this.nav.nearest(owner[0] + back[0] * 40, owner[1] + back[1] * 22);
      this.catchUp = 0.6;
      this.stuck = 0;
      jumped = true;
    } else if (d > 14) {
      const speed = Math.min(430, 60 + d * 4.2),
        step = Math.min(d, speed * dt),
        nx = ((want[0] - this.pos[0]) / d) * step,
        ny = ((want[1] - this.pos[1]) / d) * step,
        before = this.pos;
      this.pos = this.nav.step(this.pos, nx, ny);
      this.stuck = dist(before, this.pos) < step * 0.2 ? this.stuck + dt : 0;
      if (Math.abs(nx) > 0.3) this.flip = nx < 0;
      this.state = 'move';
    } else {
      this.state = 'idle';
      this.stuck = 0;
      if (owner[0] !== this.pos[0]) this.flip = owner[0] < this.pos[0];
    }
    this.catchUp = Math.max(0, this.catchUp - dt);
    this.reactT = Math.max(0, this.reactT - dt);
    if (this.reactT > 0) this.state = 'react';
    this.hover = Math.sin(this.t * 3.1) * 5;
    return jumped;
  }
}

export class Patroller {
  pos: Pt;
  face: Dir = 'south';
  moving = false;
  private i = 0;
  private wait = 0;
  look: Pt | null = null;
  constructor(
    private nav: NavGrid,
    private route: Pt[],
    private dwell: number,
    seed = 0,
  ) {
    this.pos = nav.nearest(route[0][0], route[0][1]);
    this.i = seed % Math.max(1, route.length);
    this.wait = 0.4 + (seed % 5) * 0.5;
  }
  /** `near` is the avatar's position when it is close enough to greet: the resident stops and looks at it. */
  update(dt: number, near: Pt | null): void {
    dt = clampDt(dt);
    this.look = near;
    if (near) {
      this.moving = false;
      this.face = dirFromTo(this.pos, near, this.face);
      return;
    }
    if (this.wait > 0) {
      this.wait -= dt;
      this.moving = false;
      return;
    }
    const target = this.route[this.i],
      d = dist(this.pos, target);
    if (d < 6) {
      this.i = (this.i + 1) % this.route.length;
      this.wait = this.dwell * (0.7 + ((this.i * 37) % 7) / 10);
      this.moving = false;
      return;
    }
    const sp = 92 * dt,
      before = this.pos;
    this.pos = this.nav.step(
      this.pos,
      ((target[0] - this.pos[0]) / d) * Math.min(sp, d),
      ((target[1] - this.pos[1]) / d) * Math.min(sp, d),
    );
    this.moving = dist(before, this.pos) > 0.05;
    if (!this.moving) {
      this.i = (this.i + 1) % this.route.length;
      this.wait = 0.5;
    }
    this.face = dirFromTo(before, this.pos, this.face);
  }
}
