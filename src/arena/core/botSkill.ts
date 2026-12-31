/** What a computer athlete does with the newer moves: slides, supersonic runs and knockouts, flight, dives and the tricks. Everything here ends as an ordinary key press, and how often it comes off depends on the difficulty. */
import { TUNE } from '../content/kits';
import { LAUNCH_PADS, attackDir, goalX } from './geometry';
import { isDown, isUp, landing, level } from './levels';
import type { Rng } from './rng';
import type { Match } from './sim';
import { CORE_R, FIELD, HELD, PLAYER_R, PRESS, type Difficulty, type PlayerS } from './types';
import { hyp, unit } from './units';

export interface Skill {
  /** keeps the boost on until it breaks the barrier */ sonic: number;
  /** hunts a rival while supersonic */ ko: number;
  /** slides at a carrier in reach, asked every tick */ slide: number;
  /** gets out of the way of a supersonic rival or a slide */ dodge: number;
  /** goes up after a core in the Sky Arena */ fly: number;
  /** takes the core over a launch pad */ launch: number;
  dive: number;
  /** lets a charged strike go on its mark */ sweet: number;
  /** slide cancels, wall kicks and fast take-offs */ trick: number;
}
export const SKILL: Record<Difficulty, Skill> = {
  initiate: { sonic: 0, ko: 0, slide: 0.004, dodge: 0, fly: 0.12, launch: 0, dive: 0, sweet: 0.05, trick: 0 },
  adept: { sonic: 0.45, ko: 0.2, slide: 0.03, dodge: 0.22, fly: 0.55, launch: 0.05, dive: 0.012, sweet: 0.3, trick: 0.15 },
  ascendant: { sonic: 0.95, ko: 0.6, slide: 0.1, dodge: 0.6, fly: 0.95, launch: 0.16, dive: 0.05, sweet: 0.75, trick: 0.6 },
};

/** keys the skills ask for this tick, and where the feet should go instead */
export interface Wish {
  press: number;
  held: number;
  mx?: number;
  my?: number;
  ax?: number;
  ay?: number;
}
export class SkillBrain {
  /** going up after the core, or staying there with it */ up = false;
  private rose = false;
  private threat = -1;
  private route = -1;
  private rolled = 0;
  private canceling = false;
  private brace = 0;
  constructor(
    private readonly k: Skill,
    private readonly rng: Rng,
  ) {}

  reset() {
    this.up = false;
    this.route = -1;
    this.threat = -1;
  }
  /** Called with every decision: who follows the core up. */
  decide(m: Match, p: PlayerS, rank: PlayerS[], role: number) {
    const c = m.core,
      high = c.deck === 1;
    if (high && !this.rose) {
      const mine = rank.indexOf(p),
        guard = Math.abs(c.x - goalX(p.team)) < 900 && role === 2;
      this.up = (mine === 0 || guard) && p.energy > (p.air > 0 ? 8 : 34) && this.rng.chance(this.k.fly);
    }
    this.rose = high;
    if (!high && !(m.core.holder === p.idx && p.air > 0)) this.up = false;
    if (this.up && p.energy < 3) this.up = false;
    this.route = -1;
    if (c.holder === p.idx && p.air === 0 && p.energy > 45 && this.rng.chance(this.k.launch)) {
      const dir = attackDir(p.team),
        near = LAUNCH_PADS.filter(q => m.pads[q.id].t <= 0 && (q.x - p.x) * dir > -40 && hyp(q.x - p.x, q.y - p.y) < 620);
      if (near.length) this.route = near[0].id;
    }
  }
  /** a launch pad on the way, while the core is at the feet */
  launchAt(m: Match, p: PlayerS): { x: number; y: number } | null {
    if (this.route < 0 || m.core.holder !== p.idx) return null;
    return LAUNCH_PADS.find(q => q.id === this.route) ?? null;
  }
  /** where to wait for a core that is up there or coming down */
  under(m: Match, p: PlayerS): { x: number; y: number } | null {
    const c = m.core;
    if (this.up || c.alt < 0.35 || p.air > 0) return null;
    const q = c.deck ? c : landing(c);
    return { x: q.x - attackDir(p.team) * 46, y: q.y };
  }
  /** a supersonic run needs an unbroken boost */
  keepsBoost(p: PlayerS, far: number) {
    if (p.air > 0 || far < 330 || p.energy < 6) return false;
    if (p.sonic > 0) return true;
    return p.rush > 0.15 && this.rolled > 0;
  }
  roll(p: PlayerS) {
    if (p.rush <= 0) this.rolled = this.rng.chance(this.k.sonic) ? 1 : 0;
  }
  /** a rival worth running over: whoever has the core, or stands between it and their goal */
  prey(m: Match, p: PlayerS): PlayerS | null {
    if (p.sonic <= 0 || !this.rng.chance(this.k.ko)) return null;
    const v = hyp(p.vx, p.vy) || 1;
    let best: PlayerS | null = null,
      top = 0.72;
    for (const q of m.players) {
      if (!q.active || q.team === p.team || q.koImm > 0 || !level(p, q)) continue;
      const d = hyp(q.x - p.x, q.y - p.y),
        cos = ((q.x - p.x) * p.vx + (q.y - p.y) * p.vy) / (d * v || 1) + (m.core.holder === q.idx ? 0.15 : 0);
      if (d < 620 && cos > top) {
        top = cos;
        best = q;
      }
    }
    return best;
  }

  /** The keys of one tick. */
  act(m: Match, p: PlayerS, role: number): Wish | null {
    const w: Wish = { press: 0, held: 0 },
      c = m.core,
      dir = attackDir(p.team);
    if (p.stagger > 0 || p.abilT > 0) return null;
    const out = this.evade(m, p);
    if (out) return out;
    if (this.canceling && p.slideT > 0) {
      if (p.slideT <= 7 && p.dashCd <= 0 && p.energy >= TUNE.dashCost) {
        this.canceling = false;
        return { press: PRESS.DASH, held: HELD.BOOST, mx: dir, my: this.lane(p) };
      }
    } else if (p.slideT <= 0) this.canceling = false;
    if (p.wallT > 0 && p.air === 0 && p.energy > 40 && this.rng.chance(this.k.trick * 0.3))
      return { press: PRESS.DASH, held: HELD.BOOST, mx: p.wallX * 0.6 + dir * 0.4, my: p.wallY };
    const carrier = m.players[c.holder];
    if (
      carrier &&
      carrier.team !== p.team &&
      p.air === 0 &&
      p.slideT <= 0 &&
      p.slideCd <= 0 &&
      p.energy > 16 &&
      p.dashT <= 0 &&
      level(p, carrier)
    ) {
      const tx = c.x + carrier.vx * 0.14 - p.x,
        ty = c.y + carrier.vy * 0.14 - p.y,
        d = hyp(tx, ty),
        late = carrier.charging ? 2 : 1;
      if (d < 215 && d > 60 && this.rng.chance(this.k.slide * late)) {
        const [mx, my] = unit(tx, ty);
        this.canceling = this.rng.chance(this.k.trick);
        return { press: PRESS.SLIDE, held: 0, mx, my, ax: mx, ay: my };
      }
    }
    // up after the core
    const wants = this.up || (this.route >= 0 && c.holder === p.idx && this.padNear(p) && p.energy > 30);
    if (wants && p.air !== 4) {
      const close = hyp(c.x - p.x, c.y - p.y) < 700 || p.air > 0;
      if (close) w.held |= HELD.FLY;
    }
    if (p.air === 2) {
      const [gx, gy] = unit(goalX(p.team === 0 ? 1 : 0) - c.x, FIELD.h / 2 - c.y),
        [rx, ry] = unit(c.x - p.x, c.y - p.y),
        d = hyp(c.x - p.x, c.y - p.y);
      if (isUp(c) && d < 150 && rx * gx + ry * gy > 0.93 && this.rng.chance(this.k.dive * 2))
        return { press: PRESS.SLIDE, held: 0, ax: gx, ay: gy };
      if (
        isDown(c) &&
        carrier &&
        carrier.team !== p.team &&
        d < TUNE.diveSpeed * TUNE.diveTime + TUNE.slamR * 0.6 &&
        this.rng.chance(this.k.dive * 3)
      )
        return { press: PRESS.SLIDE, held: 0, ax: rx, ay: ry };
      if (role === 0 && c.holder === p.idx && c.z <= 0 && this.rng.chance(this.k.trick * 0.02)) w.press |= PRESS.FLICK;
    }
    return w.press || w.held ? w : null;
  }
  private lane(p: PlayerS) {
    return (FIELD.h / 2 - p.y) / FIELD.h;
  }
  private padNear(p: PlayerS) {
    return LAUNCH_PADS.some(q => hyp(q.x - p.x, q.y - p.y) < 130);
  }
  /** Someone comes in supersonic or sliding: each run is judged once. */
  private evade(m: Match, p: PlayerS): Wish | null {
    if (p.air === 4 || p.dashT > 0 || p.slideT > 0) return null;
    if (this.brace > 0) {
      this.brace--;
      return { press: 0, held: HELD.MAGNET, mx: 0, my: 0 };
    }
    let near: PlayerS | null = null;
    for (const q of m.players) {
      if (!q.active || q.team === p.team || !level(p, q)) continue;
      const slides = q.slideT > 0 && m.core.holder === p.idx;
      if (q.sonic <= 0 && !slides) continue;
      const v = hyp(q.vx, q.vy) || 1,
        dx = p.x - q.x,
        dy = p.y - q.y,
        along = (dx * q.vx + dy * q.vy) / v,
        off = Math.abs(dx * q.vy - dy * q.vx) / v;
      if (along > 0 && off < PLAYER_R * 2 + CORE_R && (along - PLAYER_R * 2) / v < 0.2) near = q;
    }
    if (!near) {
      this.threat = -1;
      return null;
    }
    if (this.threat === near.idx) return null;
    this.threat = near.idx;
    if (!this.rng.chance(this.k.dodge)) return null;
    const [ux, uy] = unit(near.vx, near.vy),
      side = this.rng.chance(0.5) ? 1 : -1;
    if (near.sonic > 0 && p.magCd <= 0 && this.rng.chance(this.k.trick * 0.5)) {
      this.brace = 11;
      return { press: 0, held: HELD.MAGNET, mx: 0, my: 0 };
    }
    return { press: p.dashCd <= 0 && p.energy >= TUNE.dashCost ? PRESS.DASH : PRESS.SLIDE, held: 0, mx: -uy * side, my: ux * side };
  }
}
