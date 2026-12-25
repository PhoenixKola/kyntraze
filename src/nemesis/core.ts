/** B67: the rival state machine. intro -> assess -> approach -> telegraph -> commit -> recovery -> assess, with bounded stagger, phase reveal, earned
 * fusion, defeat and abort. PURE: it talks to the world only through `Env` (positions in, hazards / shots / steps out), keeps every number in a plain
 * record (so it travels in snapshots as `Enemy.ex`), and draws randomness from its own serialised stream. Decisions are made at ~6 Hz at boundaries,
 * never every frame. */
import {
  type Beat,
  type MoveCore,
  type MoveDef,
  type RivalDef,
  type Spawn,
  type Stage,
  type Tier,
  RIVAL_IDS,
  RULES,
  TIER_RULES,
  DECISION_DT,
  coreFor,
} from './types';
import { type Window, habits } from './observe';
import { choose, reactDelay, rangeFit, type PlanCtx } from './planner';

export type NS = Record<string, number>;
export const MODE = {
  intro: 0,
  assess: 1,
  approach: 2,
  telegraph: 3,
  commit: 4,
  recovery: 5,
  stagger: 6,
  phase: 7,
  defeat: 8,
  abort: 9,
} as const;
export const COMP = { follow: 0, windup: 1, assist: 2, recover: 3, merge: 4, gone: 5, reform: 6 } as const;
export const INTRO_T = 2.2;

export interface Tgt {
  slot: number;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}
export interface HazardCmd {
  shape: 'lane' | 'cone' | 'circle' | 'sigil';
  x: number;
  y: number;
  r: number;
  w?: number;
  ang: number;
  arc: number;
  delay: number;
  damage: number;
  tag: string;
  active?: number;
  pull?: number;
}
export interface ShotCmd {
  x: number;
  y: number;
  ang: number;
  speed: number;
  radius: number;
  damage: number;
  ttl: number;
  tag: string;
}
export interface Env {
  now: number;
  dt: number;
  self: { x: number; y: number; hp: number; maxHp: number; radius: number };
  ground: { x: number; y: number };
  targets: readonly Tgt[];
  world: { w: number; h: number };
  dmgScale: number;
  step(vx: number, vy: number, dt: number): void;
  place(x: number, y: number): void;
  free(x: number, y: number, r: number): boolean;
  hazard(h: HazardCmd): void;
  shot(s: ShotCmd): void;
  clear(tag?: string): void;
  event(kind: string, tag?: string, n?: number): void;
}

export function rnd(ns: NS): number {
  ns.rng = (ns.rng + 0x6d2b79f5) >>> 0;
  let t = ns.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const stageOfHp = (r: RivalDef, f: number): Stage => (f <= r.phaseAt[1] ? 2 : f <= r.phaseAt[0] ? 1 : 0);
const beatsOf = (m: MoveDef, c: MoveCore, tier: Tier): readonly Beat[] => {
  if (m.role !== 'basic' || !TIER_RULES[tier].basicBeats || !c.beats.length) return c.beats;
  const last = c.beats[c.beats.length - 1],
    prev = c.beats.length > 1 ? c.beats[c.beats.length - 2] : last;
  return [
    ...c.beats,
    {
      at: last.at + Math.max(0.4, last.at - prev.at),
      delay: last.delay,
      spawns: last.spawns.map(s => (s.k === 'cone' ? { ...s, off: -(s.off ?? 0.15) } : s)),
    },
  ];
};
export function makeNS(r: RivalDef, tier: Tier, seed: number): NS {
  const ns: NS = {
    rv: RIVAL_IDS.indexOf(r.id),
    tier: tier === 'veteran' ? 1 : 0,
    stage: 0,
    mode: MODE.intro,
    mt: 0,
    mv: -1,
    mvT: 0,
    rng: ((seed >>> 0) ^ 0x9e3779b9 ^ (RIVAL_IDS.indexOf(r.id) * 0x85ebca6b)) >>> 0,
    tgt: -1,
    tgtId: 0,
    tlock: 0,
    next: 0,
    lastDef: -99,
    fuse: 0,
    fuseT: 0,
    fi: 0,
    atkN: 0,
    cm: COMP.follow,
    cx: 0,
    cy: 0,
    cNext: 3,
    cAt: 0,
    op: 0,
    prot: 0,
    aimX: 1,
    aimY: 0,
    fx: 1,
    fy: 0,
    dx: 0,
    dy: 0,
    brace: 0,
    cnt: 0,
    ia: 0,
    side: 1,
    r0: -1,
    r1: -1,
    r2: -1,
    ult: 0,
    cues: 0,
    clash: 0,
    clashT: 0,
    feat: 0,
    dodged: 0,
    stagger: 0,
    revealN: 0,
  };
  r.moves.forEach((_, i) => {
    ns[`c${i}`] = 0;
  });
  r.moves.forEach((m, i) => {
    if (m.role === 'ultimate') ns[`c${i}`] = 6;
    if (m.role === 'assist') ns[`c${i}`] = 2;
  });
  return ns;
}
const clampW = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const dir = (ns: NS, ax: number, ay: number) => {
  const d = Math.hypot(ax, ay) || 1;
  ns.aimX = ax / d;
  ns.aimY = ay / d;
};
const ang = (ns: NS) => Math.atan2(ns.aimY, ns.aimX);
const targetOf = (ns: NS, env: Env): Tgt | undefined => env.targets.find(t => t.slot === ns.tgt);

/** target the nearest standing fighter, keep it for the lock time (hysteresis), and announce a switch */
function pickTarget(ns: NS, env: Env, dt: number) {
  ns.tlock = Math.max(0, ns.tlock - dt);
  const cur = targetOf(ns, env);
  if (!env.targets.length) {
    ns.tgt = -1;
    return;
  }
  const d = (t: Tgt) => Math.hypot(t.x - env.self.x, t.y - env.self.y);
  let best = env.targets[0];
  for (const t of env.targets) if (d(t) < d(best) - 1e-6 || (Math.abs(d(t) - d(best)) <= 1e-6 && t.slot < best.slot)) best = t;
  if (!cur) {
    ns.tgt = best.slot;
    ns.tgtId = best.id;
    ns.tlock = RULES.targetLock;
    if (env.targets.length > 1) env.event('target', String(best.slot));
    return;
  }
  if (ns.tlock <= 0 && best.slot !== cur.slot && d(best) < d(cur) * 0.75) {
    ns.tgt = best.slot;
    ns.tgtId = best.id;
    ns.tlock = RULES.targetLock;
    env.event('target', String(best.slot));
  }
}
function safeDest(env: Env, ns: NS, dist: number, off: number): { x: number; y: number } {
  const a = ang(ns) + off,
    g = env.ground,
    r = env.self.radius + 6;
  for (let d = dist; d > 20; d -= 20) {
    const x = g.x + Math.cos(a) * d,
      y = g.y + Math.sin(a) * d - (g.y - env.self.y);
    if (x > 60 && y > 60 && x < env.world.w - 60 && y < env.world.h - 60 && env.free(x, y, r)) return { x, y: y + (g.y - env.self.y) };
  }
  return { x: g.x, y: g.y };
}

function placeSpawn(ns: NS, r: RivalDef, env: Env, s: Spawn, c: MoveCore, delay: number, tgt: Tgt | undefined) {
  const base = ang(ns),
    g = env.ground,
    dmg = c.dmg * env.dmgScale * ('dm' in s && s.dm !== undefined ? s.dm : 1),
    tag0 = ('tag' in s && s.tag) || '';
  const tag = dmg <= 0 && !tag0 ? 'cue' : tag0 || r.id;
  const tp = tgt ? { x: tgt.x, y: tgt.y + 24 } : { x: g.x + ns.aimX * 200, y: g.y + ns.aimY * 200 };
  if (s.k === 'lane') {
    const a = base + (s.off ?? 0);
    let ox = g.x,
      oy = g.y;
    if (s.from === 'target') {
      ox = tp.x;
      oy = tp.y;
    } else if (s.from === 'dest') {
      ox = ns.dx;
      oy = ns.dy + (g.y - env.self.y);
    } else if (s.from === 'far') {
      ox = g.x + Math.cos(base) * s.len;
      oy = g.y + Math.sin(base) * s.len;
    }
    env.hazard({ shape: 'lane', x: ox, y: oy, r: s.len, w: s.w, ang: a, arc: 0, delay, damage: dmg, tag, active: s.active ?? 0.25 });
  } else if (s.k === 'cone') {
    env.hazard({ shape: 'cone', x: g.x, y: g.y, r: s.r, ang: base + (s.off ?? 0), arc: s.arc, delay, damage: dmg, tag });
  } else if (s.k === 'circle') {
    let x = g.x,
      y = g.y;
    const a = base + (s.off ?? 0);
    if (s.at === 'target') {
      x = tp.x;
      y = tp.y;
    } else if (s.at === 'dest') {
      x = ns.dx;
      y = ns.dy + (g.y - env.self.y);
    } else if (s.at === 'ahead') {
      x = g.x + Math.cos(a) * (s.d ?? 160);
      y = g.y + Math.sin(a) * (s.d ?? 160);
    } else if (s.at === 'lead') {
      x = tp.x + (tgt?.vx ?? 0) * 0.9;
      y = tp.y + (tgt?.vy ?? 0) * 0.9;
    } else if (s.at === 'side') {
      const px = -ns.aimY * ns.side,
        py = ns.aimX * ns.side,
        o = s.off ?? 0;
      x = tp.x + (px * Math.cos(o) - py * Math.sin(o)) * 120;
      y = tp.y + (px * Math.sin(o) + py * Math.cos(o)) * 120;
    } else if (s.d) {
      x = g.x + Math.cos(a) * s.d;
      y = g.y + Math.sin(a) * s.d;
    }
    env.hazard({
      shape: 'circle',
      x: clampW(x, 40, env.world.w - 40),
      y: clampW(y, 40, env.world.h - 40),
      r: s.r,
      ang: 0,
      arc: 0,
      delay,
      damage: dmg,
      tag,
      ...(s.pull ? { pull: s.pull, active: delay + 0.9 } : {}),
    });
  } else if (s.k === 'shots') {
    // a harmless cue cone shows the fan's direction during the warning; the shots themselves leave at resolution time
    env.hazard({ shape: 'cone', x: g.x, y: g.y, r: 220, ang: base + (s.off ?? 0), arc: s.spread || 0.2, delay, damage: 0, tag: 'cue' });
  } else if (s.k === 'ring') {
    env.hazard({ shape: 'sigil', x: g.x, y: g.y, r: 70, ang: 0, arc: 0, delay, damage: 0, tag: 'cue' });
  }
}
function fireShots(ns: NS, r: RivalDef, env: Env, s: Spawn, c: MoveCore) {
  if (s.k !== 'shots' && s.k !== 'ring') return;
  const g = env.ground,
    base = ang(ns) + (s.off ?? 0),
    dmg = c.dmg * env.dmgScale * (s.dm ?? 1);
  if (s.k === 'shots')
    for (let i = 0; i < s.n; i++) {
      const f = s.n === 1 ? 0 : i / (s.n - 1) - 0.5;
      env.shot({ x: g.x, y: g.y - 20, ang: base + f * s.spread, speed: s.speed, radius: s.radius, damage: dmg, ttl: s.ttl, tag: r.id });
    }
  else
    for (let i = 0; i < s.n; i++) {
      const a = (i / s.n) * Math.PI * 2 + base;
      if (Math.abs(Math.atan2(Math.sin(a - base), Math.cos(a - base))) < (s.gaps * Math.PI) / s.n) continue;
      env.shot({ x: g.x, y: g.y - 20, ang: a, speed: s.speed, radius: s.radius, damage: dmg, ttl: s.ttl, tag: r.id });
    }
}

/** start a move: lock the aim, resolve the root destination once, set its cooldown, remember it */
function begin(ns: NS, r: RivalDef, env: Env, idx: number) {
  const m = r.moves[idx],
    c = coreFor(m, ns.stage as Stage),
    tg = targetOf(ns, env);
  if (tg) dir(ns, tg.x - env.self.x, tg.y - env.self.y);
  ns.mv = idx;
  ns.mvT = 0;
  ns.mode = MODE.telegraph;
  ns.brace = 0;
  ns.cnt = 0;
  ns.ia = 0;
  ns.clash = 0;
  ns.side = rnd(ns) < 0.5 ? 1 : -1;
  ns[`c${idx}`] = c.cd + c.windup + c.active;
  ns.r2 = ns.r1;
  ns.r1 = ns.r0;
  ns.r0 = idx;
  if (m.role === 'defense') ns.lastDef = env.now;
  if (m.role !== 'assist' && m.role !== 'defense') ns.atkN++;
  if (m.role === 'assist') {
    ns.cm = COMP.windup;
    ns.cAt = env.now;
  }
  if (c.root) {
    const d = safeDest(env, ns, c.root.dist, c.root.off ?? 0);
    ns.dx = d.x;
    ns.dy = d.y;
    ns.sx = env.self.x;
    ns.sy = env.self.y;
  } else {
    ns.dx = env.self.x;
    ns.dy = env.self.y;
  }
  env.event('move', m.id);
  if (c.cue && ns.cues < 40) {
    ns.cues++;
    env.event('cue', c.cue);
  }
}
function endMove(ns: NS, r: RivalDef, env: Env) {
  const m = r.moves[ns.mv];
  if (m?.role === 'assist') {
    ns.cm = COMP.follow;
    ns.cNext = r.companion.cadence;
  }
  ns.mv = -1;
  ns.mode = MODE.assess;
  ns.brace = 0;
  ns.next = env.now + reactDelay(ns.tier ? 'veteran' : 'standard');
}
/** abandon the current move immediately (target gone, phase reveal, defeat): nothing it owns may outlive it */
function cancelMove(ns: NS, r: RivalDef, env: Env, mode: number = MODE.assess) {
  if (ns.mv >= 0 && r.moves[ns.mv]?.role === 'assist') ns.cm = COMP.follow;
  env.clear();
  ns.mv = -1;
  ns.mode = mode;
  ns.mt = 0;
  ns.brace = 0;
  ns.next = env.now + 0.4;
}

function planCtx(ns: NS, r: RivalDef, env: Env, win: Window, dist: number): PlanCtx {
  const cd = r.moves.map((_, i) => ns[`c${i}`]),
    recent = [ns.r2, ns.r1, ns.r0].filter(i => i >= 0);
  return {
    rival: r,
    tier: ns.tier ? 'veteran' : 'standard',
    stage: ns.stage as Stage,
    dist,
    now: env.now,
    cd,
    habits: habits(win, env.now),
    recent,
    lastDefense: ns.lastDef,
    assistReady: false,
    ultReady: false,
    roll: () => rnd(ns),
  };
}
function roleIdx(r: RivalDef, role: MoveDef['role']): number[] {
  return r.moves.map((m, i) => (m.role === role ? i : -1)).filter(i => i >= 0);
}

function decide(ns: NS, r: RivalDef, env: Env, win: Window) {
  const tg = targetOf(ns, env);
  if (!tg) return;
  const dist = Math.hypot(tg.x - env.self.x, tg.y - env.self.y),
    hpF = env.self.hp / env.self.maxHp;
  // 1. a queued transformation fires at this safe boundary, one stage at a time
  const want = stageOfHp(r, hpF);
  if (want > ns.stage) {
    reveal(ns, r, env, (ns.stage + 1) as Stage);
    return;
  }
  // 2. the earned fusion: only in Form II, after the buildup, never straight after the reveal
  if (ns.stage === 2 && ns.fuse === 0 && ns.atkN >= r.fusion.build && hpF > 0.06) {
    ns.fuse = 1;
    ns.fuseT = r.fusion.dur;
    ns.cm = COMP.merge;
    ns.cAt = env.now;
    env.event('fusion', r.companion.id);
  }
  if (ns.fuse === 1) {
    if (ns.fuseT <= 0) {
      ns.fuse = 2;
      ns.fuseT = r.fusion.open;
      ns.op = r.fusion.open;
      ns.mode = MODE.stagger;
      ns.mt = 0;
      env.event('fusion_end');
      return;
    }
    const fi = roleIdx(r, 'fusion'),
      pick = fi.filter(i => ns[`c${i}`] <= 0),
      idx = pick.length ? pick[ns.fi % pick.length] : -1;
    ns.fi++;
    if (idx >= 0) begin(ns, r, env, idx);
    else {
      ns.mode = MODE.approach;
      steerToBand(ns, r, env, tg, dist, DECISION_DT);
    }
    return;
  }
  // 3. the ultimate, once it is ready (from Form I), then the declared companion assist, then the planner
  const ult = roleIdx(r, 'ultimate')[0];
  if (
    ult !== undefined &&
    ns.stage >= r.moves[ult].from &&
    ns[`c${ult}`] <= 0 &&
    rangeFit(r.moves[ult], ns.stage as Stage, dist) > 0.5 &&
    rnd(ns) < 0.55
  ) {
    begin(ns, r, env, ult);
    return;
  }
  const as = roleIdx(r, 'assist')[0];
  if (as !== undefined && ns.cm === COMP.follow && ns.cNext <= 0 && ns[`c${as}`] <= 0 && rnd(ns) < 0.5) {
    begin(ns, r, env, as);
    return;
  }
  const pick = choose(planCtx(ns, r, env, win, dist));
  if (pick) {
    begin(ns, r, env, pick.idx);
    return;
  }
  ns.mode = MODE.approach;
}
function reveal(ns: NS, r: RivalDef, env: Env, to: Stage) {
  cancelMove(ns, r, env, MODE.phase);
  ns.stage = to;
  ns.prot = ns.revealN === 0 ? RULES.revealMax : RULES.protectedT;
  ns.revealN++;
  ns.mt = 0;
  ns.atkN = 0;
  ns.fuse = 0;
  r.moves.forEach((m, i) => {
    if (m.role === 'ultimate') ns[`c${i}`] = Math.max(ns[`c${i}`], 5);
    if (m.role !== 'ultimate' && m.role !== 'assist') ns[`c${i}`] = Math.min(ns[`c${i}`], 1.5);
  });
  env.event('phase', String(to));
}
function steerToBand(ns: NS, r: RivalDef, env: Env, tg: Tgt, dist: number, dt: number) {
  const sp = r.ai.speed * r.ai.stageSpeed[ns.stage] * (ns.tier ? 1.06 : 1),
    [lo, hi] = r.ai.band,
    dx = tg.x - env.self.x,
    dy = tg.y - env.self.y,
    u = 1 / (dist || 1);
  if (ns.fuse === 1 || dist > hi) env.step(dx * u * sp, dy * u * sp, dt);
  else if (dist < lo * 0.75) env.step(-dx * u * sp * 0.8, -dy * u * sp * 0.8, dt);
  else env.step(-dy * u * sp * 0.5 * ns.side, dx * u * sp * 0.5 * ns.side, dt); // hold the band by circling at half speed
  dir(ns, dx, dy);
  ns.fx = ns.aimX;
  ns.fy = ns.aimY;
}

/** the one tick of the rival. Call once per fixed step from the shared world update (never from a per-player phase). */
export function stepRival(ns: NS, r: RivalDef, env: Env, win: Window, dt: number): void {
  const now = env.now,
    tier: Tier = ns.tier ? 'veteran' : 'standard';
  ns.mt += dt;
  ns.prot = Math.max(0, ns.prot - dt);
  ns.op = Math.max(0, ns.op - dt);
  ns.cNext = Math.max(0, ns.cNext - dt);
  if (ns.fuse === 1 || ns.fuse === 2) ns.fuseT = Math.max(0, ns.fuseT - dt);
  for (let i = 0; i < r.moves.length; i++) ns[`c${i}`] = Math.max(0, ns[`c${i}`] - dt);
  if (ns.mode === MODE.defeat || ns.mode === MODE.abort) return;
  pickTarget(ns, env, dt);
  const tg = targetOf(ns, env);
  if (!tg) {
    if (ns.mv >= 0 || ns.mode === MODE.telegraph || ns.mode === MODE.commit) cancelMove(ns, r, env, MODE.assess);
    return;
  } // nobody standing: hold, own nothing
  // companion follows its owner, flanking a little when the rival declares an assist
  {
    const want =
      ns.cm === COMP.windup || ns.cm === COMP.assist
        ? { x: tg.x - ns.aimX * 90 - ns.aimY * 130 * ns.side, y: tg.y - ns.aimY * 90 + ns.aimX * 130 * ns.side }
        : { x: env.self.x - ns.fx * 70 + ns.fy * 60, y: env.self.y - ns.fy * 70 - ns.fx * 60 };
    if (ns.cx === 0 && ns.cy === 0) {
      ns.cx = want.x;
      ns.cy = want.y;
    }
    const k = Math.min(1, dt * (ns.cm === COMP.windup ? 6 : 4));
    ns.cx += (want.x - ns.cx) * k;
    ns.cy += (want.y - ns.cy) * k;
  }
  if (ns.cm === COMP.merge && now - ns.cAt > 0.7) ns.cm = COMP.gone;
  if (ns.cm === COMP.reform && now - ns.cAt > 0.9) {
    ns.cm = COMP.follow;
    ns.cNext = Math.max(ns.cNext, r.companion.cadence * 0.5);
  }
  switch (ns.mode) {
    case MODE.intro:
      dir(ns, tg.x - env.self.x, tg.y - env.self.y);
      ns.fx = ns.aimX;
      ns.fy = ns.aimY;
      if (ns.mt >= INTRO_T) {
        ns.mode = MODE.assess;
        ns.next = now + reactDelay(tier);
        ns.mt = 0;
        env.event('intro_end');
      }
      return;
    case MODE.phase:
      if (ns.mt >= (ns.revealN <= 1 ? RULES.revealMax : RULES.protectedT)) {
        ns.mode = MODE.assess;
        ns.next = now + 0.25;
        ns.mt = 0;
        ns.prot = 0;
      }
      return;
    case MODE.stagger:
      if (ns.fuse === 2) {
        if (ns.fuseT <= 0) {
          ns.fuse = 3;
          ns.cm = COMP.reform;
          ns.cAt = now;
          env.event('reform', r.companion.id);
          ns.mode = MODE.assess;
          ns.next = now + reactDelay(tier);
        }
      } else if (ns.mt >= ns.stagger) {
        ns.mode = MODE.assess;
        ns.next = now + 0.2;
      }
      return;
    case MODE.assess:
      dir(ns, tg.x - env.self.x, tg.y - env.self.y);
      ns.fx = ns.aimX;
      ns.fy = ns.aimY;
      if (now >= ns.next) decide(ns, r, env, win);
      return;
    case MODE.approach: {
      const dist = Math.hypot(tg.x - env.self.x, tg.y - env.self.y);
      steerToBand(ns, r, env, tg, dist, dt);
      if (now >= ns.next) {
        decide(ns, r, env, win);
        ns.next = now + DECISION_DT;
      }
      return;
    }
    default:
      break;
  }
  // telegraph / commit / recovery: the move's own timeline
  const m = r.moves[ns.mv];
  if (!m) {
    ns.mode = MODE.assess;
    return;
  }
  const c = coreFor(m, ns.stage as Stage),
    beats = beatsOf(m, c, tier),
    t0 = ns.mvT,
    t1 = t0 + dt,
    rec = c.recover * TIER_RULES[tier].recover,
    firstHit = c.windup,
    lastHit = c.windup + c.active;
  ns.mvT = t1;
  for (const b of beats) {
    if (b.at >= t0 && b.at < t1) {
      for (const s of b.spawns) placeSpawn(ns, r, env, s, c, b.delay, tg);
      if (m.role === 'assist') ns.cm = COMP.assist;
    }
    const res = b.at + b.delay;
    if (res >= t0 && res < t1) for (const s of b.spawns) fireShots(ns, r, env, s, c);
  }
  if (c.root && t1 > c.root.at && t0 < c.root.at + c.root.dur) {
    if (c.root.kind === 'blink') {
      if (t0 < c.root.at && t1 >= c.root.at) {
        env.place(ns.dx, ns.dy);
        dir(ns, tg.x - ns.dx, tg.y - ns.dy);
      }
    } else {
      const sp = (c.root.dist / c.root.dur) * (c.root.kind === 'step' ? 0.7 : 1),
        sgn = c.root.kind === 'back' ? -1 : 1;
      env.step(Math.cos(ang(ns) + (c.root.off ?? 0)) * sp * sgn, Math.sin(ang(ns) + (c.root.off ?? 0)) * sp * sgn, dt);
    }
  }
  if (c.stance) {
    ns.brace = t1 >= c.stance.at && t1 < c.stance.at + c.stance.dur ? 1 : 0;
  }
  if (ns.cnt === 1 && c.stance?.counter) {
    const tg2 = tg;
    dir(ns, tg2.x - env.self.x, tg2.y - env.self.y);
    for (const s of c.stance.counter.spawns) placeSpawn(ns, r, env, s, c, c.stance.counter.delay, tg2);
    ns.cnt = 2;
    ns.op = Math.max(ns.op, 0.4);
    env.event('counter', m.id);
  }
  if (t1 < firstHit) ns.mode = MODE.telegraph;
  else if (t1 < lastHit) ns.mode = MODE.commit;
  else {
    if (ns.mode !== MODE.recovery) {
      ns.op = Math.max(ns.op, c.open ?? 0);
    }
    ns.mode = MODE.recovery;
  }
  if (t1 >= lastHit + rec) endMove(ns, r, env);
}

/** how much of an incoming hit the rival keeps, plus the bookkeeping of a guard counter and an interruptible assist. Called from the sim's damage path with the resolved attacker kind and position. */
export function onDamaged(
  ns: NS,
  r: RivalDef,
  env: Env,
  dmg: number,
  kind: 'melee' | 'proj' | 'area',
  fromX: number,
  fromY: number,
): number {
  if (ns.prot > 0 || ns.mode === MODE.phase || ns.mode === MODE.intro) return 0;
  const m = ns.mv >= 0 ? r.moves[ns.mv] : undefined;
  let mul = 1;
  if (m && ns.brace) {
    const c = coreFor(m, ns.stage as Stage),
      st = c.stance;
    if (st) {
      const vs = st.vs === 'any' || st.vs === kind;
      let front = true;
      if (st.arc !== undefined) {
        const d = Math.hypot(fromX - env.self.x, fromY - env.self.y) || 1,
          dot = ((fromX - env.self.x) * ns.fx + (fromY - env.self.y) * ns.fy) / d;
        front = dot >= Math.cos(st.arc);
      }
      if (vs && front && !(st.once && ns.cnt >= 2)) {
        mul = st.keep;
        if (st.counter && ns.cnt === 0) ns.cnt = 1;
        if (st.once && st.vs === 'proj') ns.cnt = 2;
        env.event('guard', m.id);
      }
    }
  }
  if (m?.role === 'assist' && m.interrupt && ns.mvT < coreFor(m, ns.stage as Stage).windup) {
    ns.ia += dmg * mul;
    if (ns.ia >= env.self.maxHp * m.interrupt) {
      env.clear('assist');
      env.event('interrupt', m.id);
      ns.cm = COMP.follow;
      ns.cNext = r.companion.cadence;
      ns.mv = -1;
      ns.mode = MODE.stagger;
      ns.mt = 0;
      ns.stagger = 0.9;
      ns.op = 1.1;
    }
  }
  return mul;
}
/** the rival fell or the encounter ended: nothing it owns survives and it never acts again */
export function finish(ns: NS, env: Env, how: 'defeat' | 'abort') {
  env.clear();
  ns.mode = how === 'defeat' ? MODE.defeat : MODE.abort;
  ns.mv = -1;
  ns.cm = COMP.gone;
  ns.brace = 0;
  ns.fuse = Math.max(ns.fuse, 3);
}
export const isOpen = (ns: NS, r: RivalDef): boolean =>
  ns.op > 0 || (ns.mv >= 0 && r.moves[ns.mv]?.role === 'assist' && ns.mvT < coreFor(r.moves[ns.mv], ns.stage as Stage).windup);
export const protectedNow = (ns: NS): boolean => ns.prot > 0 || ns.mode === MODE.intro || ns.mode === MODE.phase;
export { rangeFit };
