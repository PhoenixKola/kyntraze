/** B67: the sim side of a rival encounter. It owns no rules of its own: it builds the `Env` the pure core talks to (standing fighters in, hazards / shots
 * / steps out), feeds the observation window from RESOLVED events only, applies the stance / interrupt / protection rules through the damage path,
 * resolves the telegraphed-ultimate clash once, and reports the encounter's result. Runs in the shared world update (never in a per-player phase). */
import type { Enemy, EnemyMode, GameState } from './GameState';
import { RIVALS, isRivalId } from '../nemesis/rivals';
import { MODE, finish, isOpen, makeNS, onDamaged, protectedNow, stepRival, type Env, type NS, type Tgt } from '../nemesis/core';
import { type Window, blankWindow, observe } from '../nemesis/observe';
import { type RivalDef, type RivalId, type Stage, type Tier, RULES, coreFor } from '../nemesis/types';
import { addEnemy, pushEnemyEvent } from './EntityRegistry';
import { blocked, slideMove } from './CollisionSystem';
import { HAZARD_CAP, SHOT_CAP, hazard, shot } from './bosses/kit';
import { groundDy, isRival } from '../content/enemies';
import { RULES as WORLD } from '../core/Rules';
import { standing, slotPlayer } from './CoopSystem';
import { COOP_BALANCE } from '../b22/pairs';
import type { EncounterStep } from '../b22/plan';
import { normalize } from '../core/Math';

/** everything the encounter remembers beside the enemy itself (plain data) */
export interface NemRun {
  rival: RivalId;
  tier: Tier;
  training: boolean /** the player has beaten this rival before: the rematch lines play */;
  rematch: boolean;
  win: Window;
  prev: Record<number, { x: number; y: number; dash: boolean; ult: boolean; d: number }>;
  sampleT: number;
  castSeen: number;
  hits: number;
  hurtBy: number;
  dodged: number;
  interrupts: number;
  clashes: number;
  clashFails: number;
  stages: number;
  transformedAt: number[];
  fusedAt: number;
  reformedAt: number;
  startedAt: number;
  over?: boolean;
  caption: { text: string; who: string; until: number } | null;
  captionN: number;
  announcedTarget: number;
  defeatedAt: number;
}
const CAST_KIND = /(start|cast|launch|fire|release|charge)$/;
const SKIP_KIND = /auto|fly|_od_|od_|shift|trace|end$|cancel/;

const dmgScale = (_s: GameState) => 1;
const nsOf = (e: Enemy): NS => (e.ex ??= {});
const caption = (s: GameState, r: RivalDef, text: string) => {
  const n = s.nem;
  if (!n || !text) return;
  n.caption = { text, who: r.name, until: s.time + 3.4 };
  n.captionN++;
};

/** place a rival in the arena in its intro state (outside the player's reach, never inside an obstacle) and clear the warm-up mobs */
export function spawnRival(s: GameState, id: RivalId, step?: EncounterStep): Enemy | null {
  const r = RIVALS[id],
    p = s.player,
    tier: Tier = s.plan.rival?.tier ?? 'standard',
    stepId = step?.id ?? 'rival';
  const hp = Math.round(r.hp * (step?.hpMul ?? 1) * (s.party ? COOP_BALANCE.bossHp : 1));
  for (let i = 0; i < 28; i++) {
    const a = ((s.seed % 12) / 12) * Math.PI * 2 + ((i * Math.PI) / 12) * (i % 2 ? 1 : -1),
      x = p.x + Math.cos(a) * 430,
      y = p.y + Math.sin(a) * 430;
    if (blocked(x, y, r.radius + 6) || x < 100 || y < 100 || x > WORLD.worldWidth - 100 || y > WORLD.worldHeight - 100) continue;
    const n = normalize(p.x - x, p.y - y);
    s.enemies = s.enemies.filter(o => isRival(o.kind));
    s.hazards = [];
    s.enemyShots = []; // the duel starts clean: warm-up mobs leave without paying anything
    const ns = makeNS(r, tier, s.seed);
    const e = addEnemy(s, {
      kind: id,
      x,
      y,
      hp,
      maxHp: hp,
      radius: r.radius,
      speed: r.ai.speed,
      damage: 0,
      touchCooldown: 0,
      mode: 'intro',
      modeT: 2.2,
      attackCd: 1,
      aimX: n.x,
      aimY: n.y,
      ai: { phase: 1, pat: 0, atk: '', step: 0, t: 0, acc: 0, exposed: false, invuln: true, side: 1, destX: 0, destY: 0, gap: 0, push: 0 },
      stepId,
      ex: ns,
    });
    s.nem = {
      rival: id,
      tier,
      training: !!s.plan.practice,
      rematch: !!(s.run as { rematch?: boolean }).rematch,
      win: blankWindow(),
      prev: {},
      sampleT: 0,
      castSeen: 0,
      hits: 0,
      hurtBy: 0,
      dodged: 0,
      interrupts: 0,
      clashes: 0,
      clashFails: 0,
      stages: 0,
      transformedAt: [],
      fusedAt: -1,
      reformedAt: -1,
      startedAt: s.time,
      caption: null,
      captionN: 0,
      announcedTarget: -1,
      defeatedAt: -1,
    };
    s.encounter.spawned[stepId] = true;
    s.b22.bossHurt = false;
    pushEnemyEvent(s, 'enemy_intro', e, n.x, n.y, id);
    caption(s, r, s.nem.rematch ? r.lines.rematch : r.lines.first);
    return e;
  }
  return null;
}

/** the world the pure core sees: only standing fighters, the shared hazard / shot lists capped as everywhere else, and collision-checked movement */
function envFor(s: GameState, e: Enemy, dt: number, nr: NemRun): Env {
  const slots = s.party ? [0, 1].filter(i => standing(s, i)) : [0];
  const targets: Tgt[] = slots.map(i => {
    const p = s.party ? slotPlayer(s, i) : s.player,
      pv = nr.prev[i],
      vx = pv ? (p.x - pv.x) / dt : 0,
      vy = pv ? (p.y - pv.y) / dt : 0;
    return { slot: i, id: i + 1, x: p.x, y: p.y, vx: Math.max(-400, Math.min(400, vx)), vy: Math.max(-400, Math.min(400, vy)) };
  });
  const r = RIVALS[e.kind as RivalId];
  return {
    now: s.time,
    dt,
    self: { x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, radius: e.radius },
    ground: { x: e.x, y: e.y + groundDy(e.radius) },
    targets,
    world: { w: WORLD.worldWidth, h: WORLD.worldHeight },
    dmgScale: dmgScale(s),
    step: (vx, vy, d) => {
      slideMove(e, vx, vy, d);
      e.x = Math.max(70, Math.min(WORLD.worldWidth - 70, e.x));
      e.y = Math.max(70, Math.min(WORLD.worldHeight - 70, e.y));
    },
    place: (x, y) => {
      if (!blocked(x, y, e.radius)) {
        e.x = x;
        e.y = y;
      }
    },
    free: (x, y, rad) => !blocked(x, y, rad),
    hazard: h => {
      if (s.hazards.filter(x => x.owner === e.id).length >= RULES.ownedCap * 2) return;
      hazard(s, {
        shape: h.shape,
        x: h.x,
        y: h.y,
        r: h.r,
        w: h.w,
        ang: h.ang,
        arc: h.arc,
        delay: h.delay,
        damage: h.damage,
        owner: e.id,
        tag: h.tag,
        active: h.active,
        pull: h.pull,
      });
    },
    shot: sh => {
      if (s.enemyShots.length < SHOT_CAP) shot(s, sh.x, sh.y, sh.ang, sh.speed, sh.radius, sh.damage, sh.ttl, 'prism', e.id);
    },
    clear: tag => {
      s.hazards = s.hazards.filter(h => h.owner !== e.id || (tag !== undefined && h.tag !== tag));
      if (tag === undefined) s.enemyShots = s.enemyShots.filter(x => x.owner !== e.id);
    },
    event: (kind, tag) => rivalEvent(s, e, r, kind, tag),
  };
}
function rivalEvent(s: GameState, e: Enemy, r: RivalDef, kind: string, tag?: string) {
  const nr = s.nem!;
  if (kind === 'move') pushEnemyEvent(s, 'enemy_telegraph', e, e.aimX, e.aimY, tag);
  else pushEnemyEvent(s, 'nemesis', e, e.aimX, e.aimY, `${kind}${tag ? `:${tag}` : ''}`);
  if (kind === 'phase') {
    const st = Number(tag);
    nr.stages = st;
    nr.transformedAt.push(s.time);
    caption(s, r, st === 1 ? r.lines.transform : r.lines.epic);
    pushEnemyEvent(s, 'enemy_phase', e, e.aimX, e.aimY, tag);
  } else if (kind === 'fusion') {
    nr.fusedAt = s.time;
    caption(s, r, r.lines.fusion);
  } else if (kind === 'reform') nr.reformedAt = s.time;
  else if (kind === 'interrupt') nr.interrupts++;
  else if (kind === 'cue') caption(s, r, tag ?? '');
  else if (kind === 'target') {
    nr.announcedTarget = Number(tag);
  }
}

/** resolved, visible events only: a dash that started, a technique that was cast, a straight run at the rival */
function observations(s: GameState, e: Enemy, nr: NemRun, dt: number) {
  const slots = s.party ? [0, 1].filter(i => standing(s, i)) : [0];
  nr.sampleT -= dt;
  const sample = nr.sampleT <= 0;
  if (sample) nr.sampleT = 0.5;
  for (const i of slots) {
    const p = s.party ? slotPlayer(s, i) : s.player,
      pv = nr.prev[i] ?? { x: p.x, y: p.y, dash: false, ult: false, d: Math.hypot(p.x - e.x, p.y - e.y) },
      dash = p.dashRemaining > 0,
      d = Math.hypot(p.x - e.x, p.y - e.y);
    if (dash && !pv.dash) observe(nr.win, s.time, 'dash');
    if (sample) {
      const vx = p.x - pv.x,
        vy = p.y - pv.y,
        v = Math.hypot(vx, vy);
      if (v > 0.5 * 250 * 0.5 * 0.5 && pv.d - d > 40) {
        const ux = (e.x - p.x) / (d || 1),
          uy = (e.y - p.y) / (d || 1);
        if ((vx * ux + vy * uy) / (v || 1) > 0.92) observe(nr.win, s.time, 'linear');
      }
      nr.prev[i] = { x: p.x, y: p.y, dash, ult: pv.ult, d };
    } else nr.prev[i] = { ...pv, dash };
  }
  for (const ev of s.abilityEvents)
    if (ev.id > nr.castSeen) {
      nr.castSeen = Math.max(nr.castSeen, ev.id);
      if (CAST_KIND.test(ev.kind) && !SKIP_KIND.test(ev.kind)) observe(nr.win, s.time, 'cast', 0.7);
    }
}

const EM: Record<number, EnemyMode> = {
  [MODE.intro]: 'intro',
  [MODE.telegraph]: 'windup',
  [MODE.commit]: 'strike',
  [MODE.recovery]: 'recover',
  [MODE.phase]: 'phase',
};
/** one tick of a live rival (called from updateBoss) */
export function updateNemesis(s: GameState, e: Enemy, dt: number) {
  if (!isRivalId(e.kind) || e.hp <= 0) return;
  const r = RIVALS[e.kind],
    ns = nsOf(e),
    nr = s.nem;
  if (!nr) return;
  observations(s, e, nr, dt);
  if (ns.mode === MODE.defeat || ns.mode === MODE.abort) return;
  const env = envFor(s, e, dt, nr);
  clashCheck(s, e, r, ns, nr);
  stepRival(ns, r, env, nr.win, dt);
  const ai = e.ai!;
  ai.invuln = protectedNow(ns);
  ai.exposed = isOpen(ns, r) || ns.mode === MODE.stagger;
  ai.phase = (ns.stage + 1) as 1 | 2 | 3;
  ai.atk = ns.mv >= 0 ? r.moves[ns.mv].id : '';
  e.mode = EM[ns.mode] ?? 'move';
  e.aimX = ns.fx;
  e.aimY = ns.fy;
  e.modeT = ns.mt;
  e.touchCooldown = Math.max(0, e.touchCooldown - dt);
  if (nr.caption && s.time > nr.caption.until) nr.caption = null;
  if (s.hazards.length > HAZARD_CAP) s.hazards.length = HAZARD_CAP;
}

/** the damage path: protected states take nothing, a guard stance scales the hit, an assist can be interrupted. Returns the damage that reaches the rival. */
export function rivalDamage(s: GameState, e: Enemy, dmg: number, opts?: { area?: boolean; proj?: boolean; fx?: boolean }): number {
  const r = RIVALS[e.kind as RivalId],
    ns = nsOf(e),
    nr = s.nem;
  if (!nr) return dmg;
  const kind = opts?.proj ? 'proj' : opts?.area ? 'area' : 'melee',
    p = s.player,
    env = envFor(s, e, 1 / 60, nr);
  const mul = onDamaged(ns, r, env, dmg, kind, p.x, p.y);
  if (mul > 0 && !opts?.fx) {
    nr.hits++;
    observe(nr.win, s.time, Math.hypot(p.x - e.x, p.y - e.y) > 240 ? 'ranged' : 'melee');
  }
  return dmg * mul;
}
/** a hostile hazard of this rival was honestly dodged (kept for feats) */
export function rivalDodged(s: GameState) {
  if (s.nem && s.nem.defeatedAt < 0) s.nem.dodged++;
}
export function rivalHurt(s: GameState) {
  if (s.nem && s.nem.defeatedAt < 0) s.nem.hurtBy++;
}
/** the rival fell: it owns nothing afterwards, the defeat line plays once */
export function nemesisDefeated(s: GameState, e: Enemy) {
  const r = RIVALS[e.kind as RivalId],
    ns = nsOf(e),
    nr = s.nem;
  if (!nr) return;
  finish(ns, envFor(s, e, 1 / 60, nr), 'defeat');
  nr.defeatedAt = s.time;
  caption(s, r, r.lines.defeat);
  s.hazards = s.hazards.filter(h => h.owner !== e.id);
  s.enemyShots = s.enemyShots.filter(x => x.owner !== e.id);
}
/** the encounter ended without a victory (the fighter fell, the run was abandoned): the rival stops acting and owns nothing */
export function nemesisAbort(s: GameState) {
  for (const e of s.enemies)
    if (isRival(e.kind) && e.hp > 0 && s.nem) {
      finish(nsOf(e), envFor(s, e, 1 / 60, s.nem), 'abort');
      s.hazards = s.hazards.filter(h => h.owner !== e.id);
      s.enemyShots = s.enemyShots.filter(x => x.owner !== e.id);
    }
}
export const rivalAlive = (s: GameState) => s.enemies.some(e => isRival(e.kind) && e.hp > 0);

/** The telegraphed-ultimate clash. A committed player ultimate that STARTS inside the rival's advertised response window, from inside its declared zone,
 * resolves exactly one clash: the rival's line is dispelled, nobody is hurt by the dispelled beats, the rival is left open for a short readable moment
 * and the player's ultimate keeps its normal cost, cooldown and damage (no bonus, no second hit). A dodge, a guard or moving out of range remains valid,
 * and a failed attempt costs nothing extra. */
function clashCheck(s: GameState, e: Enemy, r: RivalDef, ns: NS, nr: NemRun) {
  const slots = s.party ? [0, 1].filter(i => standing(s, i)) : [0];
  const m = ns.mv >= 0 ? r.moves[ns.mv] : undefined,
    c = m ? coreFor(m, ns.stage as Stage) : undefined,
    z = c?.clash;
  for (const i of slots) {
    const b = s.party ? s.party.slots[i].bag.b22 : s.b22,
      on = !!b.ult.act,
      was = nr.prev[i]?.ult ?? false;
    if (nr.prev[i]) nr.prev[i].ult = on;
    if (!on || was) continue; // only the press edge of a committed ultimate counts
    if (!m || !z || ns.clash || ns.mode === MODE.recovery || ns.mode === MODE.phase) continue;
    const p = s.party ? slotPlayer(s, i) : s.player,
      t = ns.mvT,
      inWindow = t >= z.from && t <= z.to;
    const ax = ns.aimX,
      ay = ns.aimY,
      dx = p.x - e.x,
      dy = p.y - e.y,
      along = dx * ax + dy * ay,
      side = Math.abs(-dx * ay + dy * ax);
    const inZone = along > -40 && along < z.len + 40 && side < z.w / 2 + p.radius + 70;
    if (!(inWindow && inZone)) {
      nr.clashFails++;
      continue;
    }
    ns.clash = 1;
    nr.clashes++;
    s.hazards = s.hazards.filter(h => h.owner !== e.id);
    s.enemyShots = s.enemyShots.filter(x => x.owner !== e.id);
    ns.mvT = c!.windup + c!.active;
    ns.op = Math.max(ns.op, RULES.clashRecover + 0.4);
    ns.mode = MODE.recovery;
    pushEnemyEvent(s, 'nemesis', e, ax, ay, `clash:${m.id}`);
    s.impacts.push({ id: s.nextId++, kind: 'pulse', x: (p.x + e.x) / 2, y: (p.y + e.y) / 2, ttl: RULES.clashT, life: RULES.clashT });
  }
}
