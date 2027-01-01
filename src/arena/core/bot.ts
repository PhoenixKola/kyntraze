/** Bot brains. They only produce ordinary Inputs (same legal actions, costs, cooldowns and strike windows as a human) from the public match state, with reaction delay and aim error by difficulty. */
import { stepClear } from './guests';
import { clamp } from '../../core/Math';
import { TUNE } from '../content/kits';
import { CORE_WALLS, FUEL_PADS, POSTS, SKY_ORBS, SKY_POSTS, SKY_WALLS, attackDir, goalX } from './geometry';
import { CALL, answers } from './calls';
import { Rng } from './rng';
import { abilityReady } from './abilities';
import { bankPace, canBank } from './tricks';
import { SKILL, SkillBrain } from './botSkill';
import { isUp, level } from './levels';
import { coreOf, special } from './special';
import {
  CORE_MAX,
  CORE_R,
  FIELD,
  GOAL_BOT,
  GOAL_TOP,
  HELD,
  NO_INPUT,
  PLAYER_R,
  PRESS,
  type Difficulty,
  type Input,
  type PlayerS,
  type Team,
} from './types';
import type { Match } from './sim';
const hyp = Math.hypot;
const unit = (x: number, y: number, fx = 1, fy = 0): [number, number] => {
  const l = hyp(x, y);
  return l > 1e-6 ? [x / l, y / l] : [fx, fy];
};

export const DIFFICULTY: Record<
  Difficulty,
  {
    reaction: number;
    aimErr: number;
    boost: number;
    pass: number;
    charge: number;
    ability: number;
    speed: number;
    /** chance per tick to lift the core over a rival in the way */ lift: number;
    /** how often a shot is met perfectly, and how often it is only stopped */ parry: number;
    trap: number;
    /** where the second player falls back to, as a part of the way from the own goal to the core */ cover: number;
    /** how much more often the keeper answers a shot than the others */ keep: number;
    /** how often a fake shot is believed, and the chance to try one */ bite: number;
    fake: number;
    name: string;
    help: boolean;
  }
> = {
  initiate: {
    reaction: 21,
    aimErr: 0.2,
    boost: 0.5,
    pass: 0.1,
    charge: 0.1,
    ability: 0.45,
    speed: 0.92,
    lift: 0,
    parry: 0,
    trap: 0.12,
    cover: 0.7,
    keep: 1.5,
    bite: 0.9,
    fake: 0,
    name: 'Initiate',
    help: true,
  },
  adept: {
    reaction: 11,
    aimErr: 0.15,
    boost: 0.8,
    pass: 0.3,
    charge: 0.4,
    ability: 0.75,
    speed: 1,
    lift: 0.02,
    parry: 0.1,
    trap: 0.25,
    cover: 0.6,
    keep: 2.2,
    bite: 0.65,
    fake: 0.08,
    name: 'Adept',
    help: true,
  },
  ascendant: {
    reaction: 7,
    aimErr: 0.08,
    boost: 1,
    pass: 0.45,
    charge: 0.7,
    ability: 1,
    speed: 1,
    lift: 0.06,
    parry: 0.26,
    trap: 0.3,
    cover: 0.55,
    keep: 2,
    bite: 0.4,
    fake: 0.16,
    name: 'Ascendant',
    help: true,
  },
};

/** Path samples every `every` seconds up to `seconds`, from one integration pass. */
export function predictSamples(
  x: number,
  y: number,
  vx: number,
  vy: number,
  every: number,
  seconds: number,
  /** the next angled wall gives it pace */ lively = false,
  drag = 1,
  sky = false,
): { x: number; y: number; vx: number; vy: number }[] {
  const h = 1 / 60,
    per = Math.max(1, Math.round(every / h)),
    n = Math.round(seconds / h),
    out: { x: number; y: number; vx: number; vy: number }[] = [{ x, y, vx, vy }],
    walls = sky ? SKY_WALLS : CORE_WALLS,
    posts = sky ? SKY_POSTS : POSTS;
  for (let i = 1; i <= n; i++) {
    const f = Math.exp(-TUNE.coreFriction * drag * (sky ? TUNE.skyDrag : 1) * h);
    vx *= f;
    vy *= f;
    x += vx * h;
    y += vy * h;
    for (const s of walls) {
      const t = clamp(((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.len2, 0, 1),
        ox = x - (s.ax + s.dx * t),
        oy = y - (s.ay + s.dy * t),
        d2 = ox * ox + oy * oy;
      if (d2 >= CORE_R * CORE_R) continue;
      let nx = s.nx,
        ny = s.ny,
        pen: number;
      if (t <= 0 || t >= 1) {
        const d = Math.sqrt(d2) || 1e-6;
        nx = ox / d;
        ny = oy / d;
        pen = CORE_R - d;
      } else pen = CORE_R - (ox * s.nx + oy * s.ny);
      x += nx * pen;
      y += ny * pen;
      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        const tx = -ny,
          ty = nx,
          before = hyp(vx, vy),
          gainK = lively ? bankPace(vn, before) : 0,
          vt = vx * tx + vy * ty;
        vx = tx * vt * TUNE.wallTan - nx * vn * TUNE.wallE;
        vy = ty * vt * TUNE.wallTan - ny * vn * TUNE.wallE;
        if (gainK) {
          const k = Math.min(CORE_MAX, before * gainK) / (hyp(vx, vy) || 1);
          vx *= k;
          vy *= k;
          lively = false;
        }
      }
    }
    for (const q of posts) {
      const dx = x - q.x,
        dy = y - q.y,
        R = CORE_R + FIELD.post,
        d2 = dx * dx + dy * dy;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2) || 1e-6,
        nx = dx / d,
        ny = dy / d;
      x += nx * (R - d);
      y += ny * (R - d);
      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        vx -= 1.88 * vn * nx;
        vy -= 1.88 * vn * ny;
      }
    }
    if (i % per === 0 || i === n) out.push({ x, y, vx, vy });
  }
  return out;
}

const near = (m: Match, q: PlayerS) => hyp(m.core.x - q.x, m.core.y - q.y) <= hyp(m.spare!.core.x - q.x, m.spare!.core.y - q.y);
interface Plan {
  role: 0 | 1 | 2;
  tx: number;
  ty: number;
  boost: boolean;
  aimX: number;
  aimY: number;
  strike: 0 | 1 | 2;
  hold: number;
  ability: -1 | 0 | 1 | 2;
  dash: boolean;
  form: boolean;
  pass: boolean;
}
/** how long after a kickoff nobody shoots straight at the goal, in ticks */
const OPENING = 60 * 3,
  /** how far from the middle of the goal the keeper stands when the core is near */ KEEP_OUT = 120;
export class Bot {
  private plan: Plan = {
    role: 0,
    tx: 0,
    ty: 0,
    boost: false,
    aimX: 1,
    aimY: 0,
    strike: 0,
    hold: 0,
    ability: -1,
    dash: false,
    form: false,
    pass: false,
  };
  private timer = 0;
  /** ticks of play since the last kickoff */ private played = 0;
  private other = false;
  private hist: { x: number; y: number; vx: number; vy: number }[] = [];
  private holdLeft = 0;
  private striking = 0;
  /** the shot already judged and the answer to it, and the ticks spent on a rival's fake */
  private judged = -1;
  private guard: '' | 'parry' | 'trap' = '';
  private fooled = 0;
  private fakeSeen = -99;
  private trick = false;
  private skill: SkillBrain;
  readonly rng: Rng;
  constructor(
    readonly seat: number,
    readonly diff: Difficulty,
    seed: number,
  ) {
    this.rng = new Rng(seed * 7919 + seat * 104729 + 1);
    this.timer = this.rng.int(6);
    this.skill = new SkillBrain(SKILL[diff], this.rng);
  }

  think(m: Match): Input {
    const p = m.players[this.seat],
      D = DIFFICULTY[this.diff];
    if (!p?.active || p.disconnected) return NO_INPUT;
    coreOf(m, p);
    if (m.swapped !== this.other) {
      this.other = m.swapped;
      this.hist = [];
    }
    this.hist.push({ x: m.core.x, y: m.core.y, vx: m.core.vx, vy: m.core.vy });
    if (this.hist.length > 30) this.hist.shift();
    const live = m.phase === 'live' || m.phase === 'so_live';
    if (!live) {
      this.played = 0;
      this.striking = 0;
      this.holdLeft = 0;
      this.skill.reset();
      const dir = attackDir(p.team);
      return { ...NO_INPUT, ax: dir, ay: 0 };
    }
    this.played++;
    if (--this.timer <= 0) {
      this.timer = D.reaction;
      this.decide(m, p);
    }
    const out = this.act_(m, p),
      clear = this.diff === 'initiate' || p.air > 0 ? null : stepClear(m, p, this.diff === 'adept' ? 0.55 : 0.2);
    return clear ? { ...out, mx: clear[0], my: clear[1] } : out;
  }
  private seen() {
    return this.hist[Math.max(0, this.hist.length - 1 - Math.round(DIFFICULTY[this.diff].reaction * 0.6))];
  }
  private decide(m: Match, p: PlayerS) {
    const D = DIFFICULTY[this.diff],
      team = p.team,
      dir = attackDir(team),
      foe: Team = team === 0 ? 1 : 0,
      c = this.seen(),
      plan = this.plan;
    const mates = m.players.filter(q => q.team === team && q.active),
      foes = m.players.filter(q => q.team !== team && q.active);
    // time to intercept: the core path a short way ahead
    let tgt = { x: c.x, y: c.y, t: 0 };
    const spd = TUNE.boostSpeed;
    const samples = predictSamples(c.x, c.y, c.vx, c.vy, 0.1, 1.6, canBank(m), special(m).drag, isUp(m.core));
    for (let k = 1; k < samples.length; k++) {
      const pr = samples[k],
        t = k * 0.1;
      tgt = { x: pr.x, y: pr.y, t };
      if (hyp(pr.x - p.x, pr.y - p.y) / spd <= t) break;
    }
    // a person running for the core gets it: their computer teammates look for space instead
    const dist = (q: PlayerS) => hyp(q.x - tgt.x, q.y - tgt.y) * (q.human && q.team === team && hyp(q.vx, q.vy) > 90 ? 0.6 : 1);
    const rank = [...mates].sort((a, b) => dist(a) - dist(b) || a.idx - b.idx),
      myRank = rank.indexOf(p);
    const ownGoalX = goalX(team),
      oppGoalX = goalX(foe);
    const coreInMyHalf = (c.x - FIELD.w / 2) * -dir > 0,
      threat = c.vx * -dir > 250 && this.headingAt(c, ownGoalX);
    let role: 0 | 1 | 2 = myRank === 0 ? 0 : myRank === 1 && mates.length > 2 ? 1 : mates.length === 1 ? 0 : myRank === 1 ? 1 : 2;
    if (mates.length > 2) {
      const keeper = [...mates].sort((a, b) => Math.abs(a.x - ownGoalX) - Math.abs(b.x - ownGoalX) || a.idx - b.idx)[0],
        out = rank.filter(q => q !== keeper),
        // the keeper comes out only for a core it reaches before everybody else
        alone = dist(keeper) < Math.min(dist(out[0]) * 0.8, ...foes.map(q => dist(q) * 0.8)) && Math.abs(tgt.x - ownGoalX) < 760;
      role = p === keeper ? (alone ? 0 : 2) : p === out[0] && !alone ? 0 : 1;
    }
    if (mates.length === 2 && myRank === 1) role = (c.x - ownGoalX) * dir < FIELD.w * 0.68 || threat ? 2 : 1;
    if (mates.length === 1) {
      const myD = dist(p),
        foeD = Math.min(...foes.map(dist), 9999);
      role = myD <= foeD * 1.15 || !coreInMyHalf ? 0 : 2;
    }
    // with a second core about, whoever is nearest to this one goes for it
    if (m.spare && role === 1 && !mates.some(q => q !== p && dist(q) < dist(p) && near(m, q))) role = 0;
    const caller = mates.find(q => q.human && q !== p && q.pingCd > 0),
      call = caller && answers(m.players, m.core, caller, caller.lastPing) === p.idx ? caller.lastPing : -1;
    if (call === CALL.PASS || call === CALL.SHOOT) role = 0;
    else if (call === CALL.COVER) role = 2;
    else if (call === CALL.MINE) role = threat ? 2 : 1;
    plan.role = role;
    this.skill.decide(m, p, rank, role);
    plan.ability = -1;
    plan.dash = false;
    plan.strike = 0;
    plan.pass = false;
    plan.form = !!p.formReady && hyp(p.x - c.x, p.y - c.y) < 950 && this.rng.chance(0.7);
    // the first touches after a kickoff build an attack; a shot straight from the centre spot would meet no defence
    const opening = this.played < OPENING && m.phase === 'live',
      goalAim = { x: oppGoalX, y: opening ? (this.seat % 4 < 2 ? 0.08 : 0.92) * FIELD.h : FIELD.h / 2 + this.rng.range(-130, 130) };
    if (role === 0) {
      const shotX = goalAim.x - tgt.x,
        shotY = goalAim.y - tgt.y;
      let [sx, sy] = unit(shotX, shotY, dir, 0);
      const mate = rank.find(q => q !== p),
        onTargetOpen = !foes.some(q => hyp(q.x - tgt.x, q.y - tgt.y) < 170 && level(q, p) && (q.x - tgt.x) * dir > 0);
      if (call === CALL.PASS) {
        [sx, sy] = unit(caller!.x + caller!.vx * 0.3 - tgt.x, caller!.y + caller!.vy * 0.3 - tgt.y, dir, 0);
        plan.pass = true;
      } else if (
        call !== CALL.SHOOT &&
        mate &&
        D.pass > 0 &&
        this.rng.chance(D.pass) &&
        (!onTargetOpen || hyp(tgt.x - oppGoalX, 0) > 1250) &&
        (mate.x - tgt.x) * dir > -60
      ) {
        [sx, sy] = unit(mate.x + mate.vx * 0.3 - tgt.x, mate.y + mate.vy * 0.3 - tgt.y, dir, 0);
        plan.pass = true;
      }
      // aim error (rotation by a small random fraction)
      const err = this.rng.range(-D.aimErr, D.aimErr);
      const ex = sx - sy * err,
        ey = sy + sx * err;
      [sx, sy] = unit(ex, ey, dir, 0);
      plan.aimX = sx;
      plan.aimY = sy;
      const back = PLAYER_R + CORE_R + 4;
      plan.tx = tgt.x - sx * back;
      plan.ty = tgt.y - sy * back;
      const closeNow = hyp(p.x - tgt.x, p.y - tgt.y);
      if (closeNow > 170) {
        plan.tx = clamp(plan.tx, PLAYER_R, FIELD.w - PLAYER_R);
        plan.ty = clamp(plan.ty, PLAYER_R, FIELD.h - PLAYER_R);
      } else {
        plan.tx = tgt.x;
        plan.ty = tgt.y;
      }
      plan.hold =
        hyp(tgt.x - oppGoalX, tgt.y - FIELD.h / 2) > 640 && this.rng.chance(D.charge) && onTargetOpen && !plan.pass && !opening
          ? this.rng.chance(SKILL[this.diff].sweet)
            ? 0.69
            : this.rng.range(0.25, 0.62)
          : 0;
      const pad = this.skill.launchAt(m, p),
        below = this.skill.under(m, p);
      if (pad) {
        plan.tx = pad.x;
        plan.ty = pad.y;
      } else if (below) {
        plan.tx = clamp(below.x, 60, FIELD.w - 60);
        plan.ty = clamp(below.y, 60, FIELD.h - 60);
      }
    } else if (role === 1) {
      const lead = rank[0];
      const side = lead && lead.y < FIELD.h / 2 ? 1 : -1;
      plan.tx = clamp(c.x + dir * 260, 200, FIELD.w - 200);
      plan.ty = clamp(FIELD.h / 2 + side * 320, 130, FIELD.h - 130);
      plan.aimX = dir;
      plan.aimY = 0;
      const owner = m.touches[m.touches.length - 1]?.team;
      if (coreInMyHalf && owner === foe && call !== CALL.MINE) {
        // the other side is coming: fall back between the core and the goal, a little to the side the keeper leaves open
        const back = D.cover;
        plan.tx = clamp(ownGoalX + (c.x - ownGoalX) * back, 200, FIELD.w - 200);
        plan.ty = clamp(FIELD.h / 2 + (c.y - FIELD.h / 2) * back - side * 40, 130, FIELD.h - 130);
      } else if (coreInMyHalf) plan.tx = clamp(c.x + dir * 110, 200, FIELD.w - 200);
    } else {
      const gx = ownGoalX + dir * 160,
        gy = FIELD.h / 2;
      const k = clamp(0.26 + 0.00007 * hyp(c.x - ownGoalX, 0), 0.26, 0.42);
      plan.tx = gx + (c.x - gx) * k * 0.3;
      plan.ty = clamp(gy + (c.y - gy) * k * 1.4, GOAL_TOP - 70, GOAL_BOT + 70);
      const close = Math.abs(c.x - ownGoalX) < 1000;
      if (close && !threat) {
        // stand on the line from the core to the middle of the goal, near the mouth
        const [ux, uy] = unit(c.x - ownGoalX, c.y - gy, dir, 0);
        plan.tx = ownGoalX + ux * KEEP_OUT;
        plan.ty = clamp(gy + uy * KEEP_OUT, GOAL_TOP - 20, GOAL_BOT + 20);
      }
      if (threat) {
        plan.tx = ownGoalX + dir * Math.min(90, Math.abs(c.x - ownGoalX) * 0.6);
        plan.ty = clamp(this.crossAt(samples, plan.tx) ?? c.y, GOAL_TOP - 10, GOAL_BOT + 10);
      }
      plan.aimX = dir;
      plan.aimY = 0;
      if (hyp(p.x - c.x, p.y - c.y) < 230 && level(p, m.core)) {
        const [ux, uy] = unit(c.x - p.x, c.y - p.y);
        plan.aimX = dir * 0.8 + ux * 0.2;
        plan.aimY = uy * 0.5;
        [plan.aimX, plan.aimY] = unit(plan.aimX, plan.aimY, dir, 0);
        plan.tx = c.x - plan.aimX * 40;
        plan.ty = c.y - plan.aimY * 40;
      }
    }
    const far = hyp(plan.tx - p.x, plan.ty - p.y),
      rescue = threat && role !== 1;
    plan.boost = far > (rescue ? 60 : 260) && p.energy > (rescue ? 4 : 22) && this.rng.chance(rescue ? 1 : D.boost);
    this.skill.roll(p);
    if (!rescue && this.skill.keepsBoost(p, far)) plan.boost = true;
    const prey = role === 2 ? null : this.skill.prey(m, p);
    if (prey) {
      plan.tx = prey.x + prey.vx * 0.2;
      plan.ty = prey.y + prey.vy * 0.2;
      plan.boost = true;
    }
    if (p.energy < 34 && role !== 0 && !(role === 2 && (coreInMyHalf || threat))) {
      const pad = (p.air > 0 ? SKY_ORBS : FUEL_PADS)
        .filter(q => m.pads[q.id].t <= 0 && (call !== CALL.MINE || hyp(q.x - c.x, q.y - c.y) > 240))
        .sort((a, b) => hyp(a.x - p.x, a.y - p.y) - hyp(b.x - p.x, b.y - p.y))[0];
      if (pad && hyp(pad.x - p.x, pad.y - p.y) < 480) {
        plan.tx = pad.x;
        plan.ty = pad.y;
        plan.boost = false;
      }
    }
    plan.dash =
      role !== 1 &&
      p.dashCd <= 0 &&
      p.sonic <= 0 &&
      (rescue
        ? far > 110 && p.energy >= TUNE.dashCost && this.rng.chance(D.ability)
        : far > 480 && p.energy > 70 && this.rng.chance(0.25 * D.ability));
    if (!opening && level(p, m.core) && this.rng.chance(D.ability) && call !== CALL.PASS)
      plan.ability = this.pickAbility(p, role, c, threat, foes, dir);
  }
  /** the height at which the predicted path passes the line x */
  private crossAt(path: { x: number; y: number }[], x: number): number | null {
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1],
        b = path[k];
      if ((a.x - x) * (b.x - x) <= 0 && a.x !== b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
    }
    return null;
  }
  private headingAt(c: { x: number; y: number; vx: number; vy: number }, gx: number) {
    if (Math.abs(c.vx) < 60) return false;
    const t = (gx - c.x) / c.vx;
    if (t < 0 || t > 2.6) return false;
    const y = c.y + c.vy * t;
    return y > GOAL_TOP - 20 && y < GOAL_BOT + 20;
  }
  private pickAbility(
    p: PlayerS,
    role: number,
    c: { x: number; y: number; vx: number; vy: number },
    threat: boolean,
    foes: PlayerS[],
    dir: number,
  ): -1 | 0 | 1 | 2 {
    const [ax, ay] = unit(this.plan.aimX, this.plan.aimY, dir, 0),
      dc = hyp(c.x - p.x, c.y - p.y),
      along = (c.x - p.x) * ax + (c.y - p.y) * ay,
      foeNear = foes.some(q => hyp(q.x - p.x, q.y - p.y) < 260 && (q.x - p.x) * ax + (q.y - p.y) * ay > 0);
    const R = (s: 0 | 1 | 2) => !abilityReady(p, s);
    switch (p.hero) {
      case 'kai':
        if (role === 0 && R(0) && dc < 260 && along > 40 && dc > 70) return 0;
        if (role === 0 && R(1) && foeNear && dc < 200) return 1;
        if (
          R(2) &&
          along > 80 &&
          along < 360 &&
          Math.abs(-(c.x - p.x) * ay + (c.y - p.y) * ax) < 90 &&
          this.headingAt({ x: c.x, y: c.y, vx: ax * 600, vy: ay * 600 }, goalX(p.team === 0 ? 1 : 0))
        )
          return 2;
        break;
      case 'ren':
        if (role !== 1 && R(0) && dc < 250 && along > 30 && dc > 70) return 0;
        if (R(1) && foeNear && role !== 1) return 1;
        if (R(2) && role === 0 && along > 60 && along < 380 && Math.abs(-(c.x - p.x) * ay + (c.y - p.y) * ax) < 100) return 2;
        break;
      case 'sora':
        if (R(0) && dc < 120 && role !== 2) return 0;
        if (R(1) && (threat || (role === 2 && dc < 260))) return 1;
        if (R(2) && role !== 2 && along > 60 && along < 400 && Math.abs(-(c.x - p.x) * ay + (c.y - p.y) * ax) < 80) return 2;
        break;
      case 'astra':
        if (R(0) && role !== 2 && dc < 110 && along > 20 && along < 90) return 0;
        if (R(1) && (threat || (role === 2 && dc < 260))) return 1;
        if (R(2) && role !== 2 && along > 100 && along < 360 && Math.abs(-(c.x - p.x) * ay + (c.y - p.y) * ax) < 70) return 2;
        break;
      case 'vex':
        if (R(0) && role === 2 && threat && dc > 300) return 0;
        if (R(1) && (threat || (role === 2 && dc < 240))) return 1;
        if (R(2) && threat && hyp(c.x - goalX(p.team), 0) < 700) return 2;
        break;
    }
    return -1;
  }
  /** carrying the core at a rival who stands in the way: over them it goes */
  private lifts(m: Match, p: PlayerS, k: number): boolean {
    if (k <= 0 || m.core.holder !== p.idx || p.flickCd > 0) return false;
    const [ux, uy] = unit(p.vx, p.vy, attackDir(p.team), 0);
    return (
      m.players.some(q => {
        const dx = q.x - p.x,
          dy = q.y - p.y,
          d = hyp(dx, dy);
        return q.active && q.team !== p.team && level(q, p) && d > 95 && d < 190 && (dx * ux + dy * uy) / d > 0.85;
      }) && this.rng.chance(k)
    );
  }
  /** A rival's shot is coming: answer it perfectly, only stop it, or miss the moment. Decided once per shot; an early key only stops it. */
  private guards(m: Match, p: PlayerS): boolean {
    const D = DIFFICULTY[this.diff],
      c = m.core,
      last = m.touches[m.touches.length - 1],
      v = hyp(c.vx, c.vy);
    if (!last || last.team === p.team || last.kind !== 1 || !level(p, c) || v < TUNE.blockSpeed || c.z > TUNE.bodyHeight) return false;
    const dx = p.x - c.x,
      dy = p.y - c.y,
      along = (dx * c.vx + dy * c.vy) / v,
      off = Math.abs(dx * c.vy - dy * c.vx) / v,
      eta = (along - PLAYER_R - CORE_R) / v;
    if (along < 0 || off > 60 || eta > 0.36) return false;
    if (last.tick !== this.judged) {
      this.judged = last.tick;
      const roll = this.rng.next() / (this.plan.role === 2 ? D.keep : 1);
      this.guard = roll < D.parry ? 'parry' : roll < D.parry + D.trap && eta > TUNE.parryWindow + 0.03 ? 'trap' : '';
    }
    return this.guard === 'trap' || (this.guard === 'parry' && eta < 0.13);
  }
  /** a rival close by breaks off a swing: some of the time this athlete has already jumped at it */
  private bites(m: Match, p: PlayerS) {
    for (const q of m.players) {
      if (q.team === p.team || q.fakeT <= 0 || m.tick - this.fakeSeen < 60) continue;
      this.fakeSeen = m.tick;
      if (hyp(q.x - p.x, q.y - p.y) < 260 && this.rng.chance(DIFFICULTY[this.diff].bite)) this.fooled = 24;
    }
  }
  private act_(m: Match, p: PlayerS): Input {
    const D = DIFFICULTY[this.diff],
      plan = this.plan;
    let press = 0,
      held = D.help ? HELD.HELP : 0;
    const dx = plan.tx - p.x,
      dy = plan.ty - p.y,
      d = hyp(dx, dy);
    let mx = 0,
      my = 0;
    if (d > 14) {
      [mx, my] = unit(dx, dy);
      const s = d < 80 ? d / 80 : 1;
      mx *= s * D.speed;
      my *= s * D.speed;
    }
    if (p.stagger > 0) {
      mx = my = 0;
    }
    this.bites(m, p);
    if (this.fooled > 0) {
      this.fooled--;
      const by = m.players.find(q => q.team !== p.team && q.fakeT > 0);
      if (by) [mx, my] = unit(by.fx, by.fy);
      else mx = my = 0;
      return { ...NO_INPUT, mx, my, ax: plan.aimX, ay: plan.aimY };
    }
    if (this.guards(m, p)) {
      const [ux, uy] = unit(m.core.x - p.x, m.core.y - p.y);
      return { mx: 0, my: 0, ax: ux, ay: uy, held: held | HELD.MAGNET, press };
    }
    if (plan.boost) held |= HELD.BOOST;
    const wish = this.skill.act(m, p, plan.role);
    if (wish) {
      held |= wish.held;
      if (wish.press || wish.mx !== undefined)
        return {
          mx: wish.mx ?? mx,
          my: wish.my ?? my,
          ax: wish.ax ?? plan.aimX,
          ay: wish.ay ?? plan.aimY,
          held,
          press: press | wish.press,
        };
    }
    if (plan.dash) {
      press |= PRESS.DASH;
      plan.dash = false;
    }
    if (plan.form) {
      press |= PRESS.FORM;
      plan.form = false;
    }
    if (p.fin === 1 && plan.role === 0 && hyp(p.x - m.core.x, p.y - m.core.y) < 200 && Math.abs(p.x - goalX(p.team === 0 ? 1 : 0)) < 1000)
      press |= PRESS.FORM;
    if (this.lifts(m, p, D.lift)) press |= PRESS.FLICK;
    if (plan.ability >= 0) {
      const slot = plan.ability;
      plan.ability = -1;
      press |= slot === 0 ? PRESS.A : slot === 1 ? PRESS.B : PRESS.SIG;
    }
    // aim: toward the plan aim, or at the core / own goal clear direction for defenders
    const ax = plan.aimX,
      ay = plan.aimY;
    // strike control: tap or charge when the predicted core will be in reach of the strike window
    const c = m.core,
      pred = { x: c.x + c.vx * 0.083, y: c.y + c.vy * 0.083 },
      rx = pred.x - p.x,
      ry = pred.y - p.y,
      rd = hyp(rx, ry),
      reach = PLAYER_R + CORE_R + TUNE.reach * 0.9;
    if (
      this.striking === 0 &&
      level(p, c) &&
      p.air !== 4 &&
      p.slideT <= 0 &&
      p.strikeCd <= 0 &&
      p.stagger <= 0 &&
      p.abilT <= 0 &&
      p.dashT <= 0 &&
      p.windT <= 0 &&
      p.contactT <= 0
    ) {
      const inArc = rd < reach && (D.help || (rx * ax + ry * ay) / Math.max(rd, 1) > 0.55);
      const defendClear = plan.role === 2 && rd < reach && (c.vx * attackDir(p.team) < 0 || hyp(c.vx, c.vy) < 120);
      if (inArc || (defendClear && (rx * ax + ry * ay) / Math.max(rd, 1) > 0.5)) {
        if (plan.pass) {
          press |= PRESS.PASS;
          plan.pass = false;
        } else {
          press |= PRESS.STRIKE;
          held |= HELD.STRIKE;
          this.striking = 1;
          this.holdLeft = Math.max(0, Math.round(plan.hold * 60));
          const near = m.players.some(q => q.active && q.team !== p.team && hyp(q.x - p.x, q.y - p.y) < 210);
          this.trick = near && m.core.holder === p.idx && p.fin !== 2 && this.rng.chance(D.fake);
          if (this.trick) this.holdLeft = 14;
        }
      } else if (plan.hold > 0 && rd < reach * 2.3 && (rx * ax + ry * ay) / Math.max(rd, 1) > 0.9) {
        press |= PRESS.STRIKE;
        held |= HELD.STRIKE;
        this.striking = 1;
        this.holdLeft = Math.round(plan.hold * 60);
      }
    } else if (this.striking === 1) {
      if (this.trick && this.holdLeft <= 0 && p.charging) {
        this.trick = false;
        this.striking = 0;
        press |= PRESS.PASS;
      } else if (this.holdLeft > 0 && p.charging) {
        this.holdLeft--;
        held |= HELD.STRIKE;
      } else {
        this.striking = 2;
        press |= PRESS.STRIKE_UP;
      }
    } else if (this.striking === 2) {
      if (p.windT <= 0 && p.contactT <= 0) this.striking = 0;
    }
    if (this.striking === 2 && p.contactT === 0 && p.windT === 0) this.striking = 0;
    if (!p.charging && this.striking === 1 && p.stagger > 0) this.striking = 0;
    return { mx, my, ax, ay, held, press };
  }
}
