/** B55 Fracture Odyssey: the headless journey director. A validated state machine (combat -> clear_pending -> exit_open -> exit_prompt -> sanctuary ->
 * route_select -> transferring -> combat, with the finale ending in the run's one victory), five objective families, side encounters, resonance
 * fragments, the Silent Archive detour and every command that advances any of it. No browser, image, sound or wall-clock dependency: the same seed,
 * choices and inputs always produce the same journey. */
import { clearMasteryTransient } from './mastery/hooks';
import { RULES } from '../core/Rules';
import { SeededRng } from '../core/SeededRng';
import { ENEMIES, isBoss, type MobKind } from '../content/enemies';
import { BOSSES } from '../content/bosses';
import type { ArenaId } from '../content/arenas';
import { streamSeed } from '../b22/plan';
import { RELIC_IDS, type RelicId } from '../b22/relics';
import { isRivalId } from '../nemesis/rivals';
import type { RivalId } from '../nemesis/types';
import {
  FINALE_MODS,
  OBJ_ICON,
  REALM,
  RISK,
  SANCTUARY,
  SIDES,
  journeyOffersRival,
  makeNode,
  makeRivalNode,
  optionsAfter,
  rivalOfRun,
  stagePlan,
  type FinaleMod,
  type ObjFamily,
  type Realm,
  type StageNode,
} from '../odyssey/data';
import type { Anchor, Decision, JourneyEntry, OdyResult, OdyState, Objective, SideState } from '../odyssey/types';
import type { Enemy, Fighter, GameState } from './GameState';
import { blocked, setActiveArena } from './CollisionSystem';
import { addEnemy, addPickup, pushEnemyEvent } from './EntityRegistry';
import { bossAlive, spawnBoss } from './BossAiSystem';
import { spawnEnemy } from './EnemyDirector';
import { grantRelic, relicPool } from './B22Encounters';
import { eachFighter, inSlot as partySlot, slotPlayer, standing as partyStanding } from './CoopSystem';

const W = RULES.worldWidth,
  H = RULES.worldHeight,
  GRACE = 7,
  TOUCH = 78;
const inSlot = (s: GameState, i: number, fn: () => void) => {
  if (s.party) partySlot(s, i, fn);
  else fn();
};
const standing = (s: GameState, i: number) => (s.party ? partyStanding(s, i) : s.player.hp > 0);
const od$ = (s: GameState) => s.odyssey!;
const nSlots = (s: GameState) => (s.party ? s.party.slots.length : 1);

/* ------------------------------------------------------------------ small world helpers */
function fighters(s: GameState): { p: Fighter; i: number }[] {
  if (!s.party) return s.player.hp > 0 ? [{ p: s.player, i: 0 }] : [];
  const out: { p: Fighter; i: number }[] = [];
  for (let i = 0; i < s.party.slots.length; i++) if (standing(s, i)) out.push({ p: slotPlayer(s, i), i });
  return out;
}
const eachSlot = (s: GameState, fn: (i: number) => void) => {
  for (let i = 0; i < nSlots(s); i++) inSlot(s, i, () => fn(i));
};
const near = (fs: { p: Fighter }[], x: number, y: number, r: number) => fs.some(f => (f.p.x - x) ** 2 + (f.p.y - y) ** 2 <= r * r);
const stageRng = (od: OdyState, tag: string) => new SeededRng(streamSeed(od.root, `${tag}:${od.ix}`));
const open = (x: number, y: number, r: number) => !blocked(x, y, r) && x > 120 && y > 120 && x < W - 120 && y < H - 120;
/** The nearest open point to (x, y): a deterministic spiral, never a random position. */
function openNear(x: number, y: number, r: number): { x: number; y: number } {
  if (open(x, y, r)) return { x, y };
  for (let d = 16; d <= 700; d += 16)
    for (let a = 0; a < 24; a++) {
      const px = x + Math.cos((a / 24) * Math.PI * 2) * d,
        py = y + Math.sin((a / 24) * Math.PI * 2) * d;
      if (open(px, py, r)) return { x: px, y: py };
    }
  return { x: W / 2, y: H / 2 };
}
interface PickOpts {
  sep: number;
  clear: number;
  avoid?: { x: number; y: number; r: number }[];
  margin?: number;
}
/** Validated random-looking points: collision checked, separated, kept away from the avoid circles. Relaxes the separation, then scans a grid, so a placement can never fail silently. */
export function pickPoints(rng: SeededRng, n: number, o: PickOpts): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [],
    m = o.margin ?? 260,
    avoid = o.avoid ?? [];
  const ok = (x: number, y: number, sep: number) =>
    open(x, y, o.clear) &&
    avoid.every(a => (x - a.x) ** 2 + (y - a.y) ** 2 >= a.r * a.r) &&
    out.every(q => (x - q.x) ** 2 + (y - q.y) ** 2 >= sep * sep);
  let sep = o.sep;
  for (let round = 0; round < 4 && out.length < n; round++, sep *= 0.7)
    for (let t = 0; t < 220 && out.length < n; t++) {
      const x = rng.between(m, W - m),
        y = rng.between(m, H - m);
      if (ok(x, y, sep)) out.push({ x, y });
    }
  for (let gy = m; gy <= H - m && out.length < n; gy += 60)
    for (let gx = m; gx <= W - m && out.length < n; gx += 60) if (ok(gx, gy, sep * 0.5)) out.push({ x: gx, y: gy });
  while (out.length < n) {
    const p = openNear(W / 2 + out.length * 120, H / 2, o.clear);
    out.push(p);
  }
  return out;
}
const segClear = (a: { x: number; y: number }, b: { x: number; y: number }, r: number) => {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  for (let t = 0; t <= d; t += 24) if (blocked(a.x + ((b.x - a.x) * t) / d, a.y + ((b.y - a.y) * t) / d, r)) return false;
  return true;
};
const anchor = (id: string, p: { x: number; y: number }, sym = 0): Anchor => ({ id, x: p.x, y: p.y, p: 0, done: false, sym });
const blankObj = (family: ObjFamily): Objective => ({
  family,
  phase: 'explore',
  anchors: [],
  active: 0,
  ids: [],
  called: false,
  spawnFail: 0,
  callAt: 0,
  beacon: null,
  route: [],
  order: [],
  next: 0,
  wrong: 0,
  interrupted: false,
  gate: null,
  guardianId: 0,
  note: '',
  cd: 0,
});
const say = (s: GameState, text: string, sub = '') => {
  s.announce = { id: 'step', text, sub, at: s.time };
};

/* ------------------------------------------------------------------ creation */
export function initOdyssey(s: GameState, entry: Realm, runId = ''): OdyState {
  const root = s.seed,
    node = makeNode(root, 0, entry, { options: optionsAfter([]) });
  const od: OdyState = {
    v: 1,
    runId,
    root,
    rules: s.plan.rules,
    living: !!s.plan.living,
    entry,
    nodes: [node],
    journal: [],
    ix: 0,
    node,
    stage: 'combat',
    stageStart: 0,
    bias: node.bias,
    combat: 0,
    totalCombat: 0,
    grace: GRACE,
    obj: blankObj(node.objective),
    side: null,
    fragment: null,
    exit: null,
    fragments: [],
    resonance: [],
    discoveries: [],
    claimed: [],
    guardians: [],
    decision: null,
    resume: null,
    archive: { offered: false, entered: false, done: false },
    rival: { offered: false, entered: false, done: false, id: rivalOfRun(root) },
    ready: [],
    readyLeft: 0,
    mod: null,
    hazardSrc: null,
    pact: 1,
    result: null,
    notices: [],
    nid: 0,
  };
  s.odyssey = od;
  s.plan = stagePlan(node, od.living);
  s.arenaId = node.arena as ArenaId;
  setActiveArena(s.arenaId);
  s.spawnTimer = GRACE;
  s.nextFlanker = 7;
  layoutStage(s, node);
  journalStart(s);
  return od;
}
function journalStart(s: GameState) {
  const od = od$(s),
    n = od.node;
  od.journal.push({
    ix: od.ix,
    arena: n.arena,
    realm: n.realm,
    name: n.name,
    guardian: n.guardianName,
    guardianDown: false,
    risk: n.risk,
    objective: n.objective,
    seconds: 0,
    side: n.side,
    sideDone: false,
    fragment: false,
  } as JourneyEntry);
}
const cur = (od: OdyState) => od.journal[od.journal.length - 1];

/** Builds the stage's objective, side encounter and fragment from validated anchors. */
function layoutStage(s: GameState, node: StageNode) {
  const od = od$(s),
    rng = stageRng(od, 'layout'),
    sp = openNear(1100, 800, 40);
  const avoid = [{ x: sp.x, y: sp.y, r: 420 }];
  let obj = blankObj(node.objective);
  const place = (n: number, sep: number, extra: { x: number; y: number; r: number }[] = []) =>
    pickPoints(rng, n, { sep, clear: 74, avoid: [...avoid, ...extra] });
  if (node.kind === 'finale') {
    obj.phase = 'gate';
    obj.note = 'Walk to the gate at the heart of the Seam';
  } else if (node.kind === 'secret' && isRivalId(node.guardian)) {
    obj.phase = 'gate';
    obj.note = 'Walk to the gate: a rival waits';
  } else if (node.objective === 'relay') {
    obj.anchors = place(3, 620).map((p, i) => anchor(`relay${i}`, p));
    obj.note = 'Attune the glowing relay';
  } else if (node.objective === 'seal') {
    obj.anchors = place(3, 520).map((p, i) => anchor(`seal${i}`, p, i));
    const order = [0, 1, 2];
    for (let i = 2; i > 0; i--) {
      const j = rng.int(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    obj.order = order;
    obj.note = 'Light the shrines in the order shown';
  } else if (node.objective === 'escort') {
    let route: { x: number; y: number }[] = [];
    for (let t = 0; t < 90 && !route.length; t++) {
      const pts = place(4, 420);
      pts.sort((a, b) => Math.hypot(a.x - sp.x, a.y - sp.y) - Math.hypot(b.x - sp.x, b.y - sp.y));
      if (pts.slice(1).every((p, i) => segClear(pts[i], p, 28))) route = pts;
    }
    if (route.length) {
      obj.route = route;
      obj.beacon = { x: route[0].x, y: route[0].y, idx: 1, wait: true };
      obj.note = 'Stay near the beacon; it follows the road';
    } else {
      obj = blankObj('relay');
      obj.anchors = place(3, 620).map((p, i) => anchor(`relay${i}`, p));
      obj.note = 'Attune the glowing relay';
      od.node = { ...node, objective: 'relay' };
      od.nodes[od.nodes.length - 1] = od.node;
    } // a validated fallback, never a broken route
  } else {
    obj.note = 'Break the named guard';
    obj.callAt = GRACE + 5;
  }
  od.obj = obj;
  const used = [...obj.anchors, ...(obj.route ?? [])].map(a => ({ x: a.x, y: a.y, r: 200 }));
  od.side = null;
  od.fragment = null;
  if (node.kind === 'primary') {
    if (node.side) {
      const p = place(1, 300, used)[0];
      od.side = { id: node.side, x: p.x, y: p.y, st: 'idle', ids: [], p: 0, paid: false } as SideState;
      used.push({ x: p.x, y: p.y, r: 200 });
    }
    const f = pickPoints(rng, 1, { sep: 300, clear: 74, avoid: [{ x: sp.x, y: sp.y, r: 520 }, ...used] })[0];
    od.fragment = { x: f.x, y: f.y, p: 0, got: false };
  }
}

/* ------------------------------------------------------------------ per-fighter world reset (declared carry vs reset) */
/** Clears everything bound to the old world on the ACTIVE fighter, and keeps the build, cooldowns, Drive, forms, ultimate and Overdrive intact. */
function resetFighter(s: GameState, place: { x: number; y: number }) {
  const p = s.player;
  s.cast = null;
  s.sphere = null;
  s.blasts = [];
  s.echoes = [];
  s.selector.open = false;
  s.cinema = null;
  const hx = s.hx;
  hx.act = null;
  hx.bolts = [];
  hx.orbs = [];
  hx.echoOrbs = [];
  hx.orbPhase = 'none';
  hx.orbT = 0;
  hx.rings = [];
  hx.pending = [];
  hx.arcs = [];
  hx.traces = [];
  hx.brands = [];
  hx.sf = [];
  hx.vf = [];
  if (hx.kk) {
    hx.kk.shots = [];
    hx.kk.clone = null;
    hx.kk.pillars = [];
    hx.kk.riseHits = {};
    hx.kk.riseDir = null;
    hx.kk.crucible = null;
  }
  if (hx.ax) hx.ax = undefined; // B65: a registered hero's blades, wells and shards belong to the old world
  if (s.b22.ult.act) s.b22.ult.act = null;
  clearMasteryTransient(s);
  p.dashRemaining = 0;
  p.dashDx = 0;
  p.dashDy = 0;
  p.vx = 0;
  p.vy = 0;
  p.flyOn = false;
  p.flyT = 0;
  p.flyHold = 0;
  p.air = 0;
  p.invulnerable = Math.max(p.invulnerable, 2);
  p.x = place.x;
  p.y = place.y;
  s.b22.dashStart = null;
  s.b22.bearings = [];
  const f = s.fam;
  if (f) {
    f.tid = 0;
    f.pend.length = 0;
    f.fx = [];
    if (f.mode !== 'merge' && f.mode !== 'gone') {
      f.x = p.x + f.side * 36;
      f.y = p.y - 6;
      f.lx = p.x;
    }
  }
}
/** The stage lifecycle's single entry: validated, once, from the route vote. */
function beginStage(s: GameState, node: StageNode) {
  const od = od$(s);
  cur(od).seconds = Math.round(od.combat);
  setActiveArena(node.arena as ArenaId);
  s.arenaId = node.arena as ArenaId;
  s.enemies = [];
  s.enemyShots = [];
  s.hazards = [];
  s.pickups = [];
  s.impacts = [];
  s.enemyEvents = [];
  s.abilityEvents = [];
  s.announce = null;
  s.upgradeOffers = [];
  s.encounter = { spawned: {}, forced: false, doneAt: {} };
  s.b22.announced = {};
  s.b22.zones = [];
  s.b22.fx = [];
  s.b22.marks = [];
  s.b22.hits = [];
  s.b22.castHits = [];
  s.b22.ev = [];
  s.b22.endStep = null;
  s.lastBossDefeatAt = -1;
  s.arenaHazard = { nextAt: 0, count: 0, quietUntil: s.time + 5 };
  s.bossReward = 0;
  s.rewardPick = false;
  s.nextFlanker = 7;
  od.ix++;
  od.node = node;
  od.nodes.push(node);
  od.stageStart = s.time;
  od.bias = node.bias;
  od.combat = 0;
  od.grace = GRACE;
  od.pact = 1;
  od.exit = null;
  od.stage = 'transferring';
  od.decision = null;
  od.mod = node.mod;
  od.hazardSrc = node.mod ? FINALE_MODS[node.mod].hazardFrom : null;
  s.plan = stagePlan(node, od.living);
  s.spawnTimer = GRACE;
  const sp = openNear(1100, 800, 40);
  eachSlot(s, i => resetFighter(s, openNear(sp.x + (i ? 76 : 0), sp.y, 30)));
  layoutStage(s, node);
  journalStart(s);
  if (s.lf) settleLiving(s);
  od.ready = Array.from({ length: nSlots(s) }, () => false);
  od.readyLeft = SANCTUARY.readyTimeout;
  s.phase = 'odyssey';
}
/** Unresolved Living Fractures events are settled once as left-behind; earned rewards, the ledger and timed boons / curses (exact remaining time, frozen while away) carry over. The stage stream is re-seeded. */
function settleLiving(s: GameState) {
  const lf = s.lf!,
    od = od$(s);
  for (const ev of lf.events)
    if (ev.st !== 'won' && ev.st !== 'failed' && ev.st !== 'expired') {
      ev.st = 'expired';
      lf.stats.expired++;
    }
  lf.events = [];
  lf.rng = new SeededRng(streamSeed(od.root, `lf:${od.ix}`));
  lf.nextAt = s.time + lf.rng.between(95, 140);
  lf.waitSince = -1;
}

/* ------------------------------------------------------------------ objectives */
const hpFor = (s: GameState, kind: MobKind) => {
  const d = ENEMIES[kind],
    od = od$(s),
    pt = s.time - od.stageStart + od.bias;
  return (d.hp + Math.floor(pt / 60) * d.hpPerMinute) * s.run.enemyHpMult * od.node.foeHpMul * od.pact;
};
function spawnNamed(s: GameState, rng: SeededRng, kind: string, stepId: string, hpMul = 1): Enemy | null {
  const def = ENEMIES[kind as MobKind];
  if (!def) return null;
  const fs = fighters(s),
    c = fs[0]?.p ?? s.player;
  const tryAt = (x: number, y: number) => {
    if (!open(x, y, def.radius + 8)) return null;
    const th = Math.atan2(c.y - y, c.x - x),
      hp = hpFor(s, kind as MobKind) * hpMul;
    return addEnemy(s, {
      kind: kind as MobKind,
      x,
      y,
      hp,
      maxHp: hp,
      radius: def.radius,
      speed: def.moveSpeed,
      damage: def.damage,
      touchCooldown: 0,
      attackCd: def.attack.cooldown * 0.6,
      aimX: Math.cos(th),
      aimY: Math.sin(th),
      stepId,
    });
  };
  for (let a = 0; a < 30; a++) {
    const th = rng.between(0, Math.PI * 2),
      r = rng.between(470, 640),
      e = tryAt(c.x + Math.cos(th) * r, c.y + Math.sin(th) * r);
    if (e) return e;
  }
  const alt = pickPoints(rng, 1, { sep: 100, clear: def.radius + 8, avoid: [{ x: c.x, y: c.y, r: 360 }], margin: 140 })[0];
  return alt ? tryAt(alt.x, alt.y) : null;
}
const stillAlive = (s: GameState, ids: number[]) => s.enemies.some(e => ids.includes(e.id) && e.hp > 0);
function pulse(s: GameState, rng: SeededRng, n: number) {
  for (let i = 0; i < n; i++) if (s.enemies.length < 90) spawnEnemy(s, rng);
}

function updateObjective(s: GameState, dt: number, rng: SeededRng) {
  const od = od$(s),
    o = od.obj,
    fs = fighters(s),
    t = s.time - od.stageStart;
  if (o.phase === 'explore') {
    if (o.family === 'relay') {
      const a = o.anchors[o.active];
      if (!a) {
        o.phase = 'gate';
        return;
      }
      const here = near(fs, a.x, a.y, 120);
      if (here) {
        if (a.p === 0) pulse(s, rng, 3 + od.node.chapter);
        a.p = Math.min(1, a.p + dt / 12);
        o.interrupted = false;
        o.note = `Attuning relay ${o.active + 1} of ${o.anchors.length}`;
      } else if (a.p > 0) {
        a.p = Math.max(0, a.p - dt * 0.3);
        o.interrupted = true;
        o.note = 'Relay charge draining: return to the beacon';
      } else o.note = `Reach relay ${o.active + 1} of ${o.anchors.length}`;
      if (a.p >= 1) {
        a.done = true;
        o.active++;
        o.interrupted = false;
        say(
          s,
          `RELAY ${o.active} OF ${o.anchors.length}`,
          o.active >= o.anchors.length ? 'The way to the guardian opens' : 'Find the next beacon',
        );
      }
      if (o.active >= o.anchors.length) {
        o.phase = 'gate';
        o.note = 'The guardian gate has opened';
      }
    } else if (o.family === 'seal') {
      o.note = `Next: shrine ${o.order[o.next] + 1}${o.wrong ? ` (resets: ${o.wrong})` : ''}`;
      o.cd = Math.max(0, o.cd - dt);
      for (const a of o.anchors)
        if (o.cd <= 0 && !a.done && near(fs, a.x, a.y, TOUCH)) {
          const idx = o.anchors.indexOf(a);
          if (idx === o.order[o.next]) {
            a.done = true;
            o.next++;
            o.cd = 0.5;
            if (o.next >= o.anchors.length) {
              o.phase = 'gate';
              o.note = 'The seal is whole';
              say(s, 'SEAL COMPLETE', 'The guardian gate opens');
            }
          } else {
            for (const b of o.anchors) b.done = false;
            o.next = 0;
            o.wrong++;
            o.cd = 1.4;
            o.note = 'Wrong shrine: the sequence resets';
          }
          break;
        }
    } else if (o.family === 'escort' && o.beacon) {
      const b = o.beacon,
        tgt = o.route[b.idx];
      if (!tgt) {
        o.phase = 'gate';
        o.note = 'The beacon has arrived';
        return;
      }
      b.wait = !near(fs, b.x, b.y, 200);
      o.interrupted = b.wait;
      o.note = b.wait ? 'The beacon waits: stay close' : `Escorting the beacon (${b.idx} of ${o.route.length - 1})`;
      if (!b.wait) {
        const d = Math.hypot(tgt.x - b.x, tgt.y - b.y),
          k = Math.min(1, (64 * dt) / Math.max(1, d));
        b.x += (tgt.x - b.x) * k;
        b.y += (tgt.y - b.y) * k;
        if (d < 14) {
          b.idx++;
          if (b.idx >= o.route.length) {
            o.phase = 'gate';
            o.note = 'The beacon has arrived';
            say(s, 'BEACON HOME', 'The guardian gate opens');
          }
        }
      }
    } else if (o.family === 'breach') {
      if (!o.called) {
        if (t >= o.callAt) callBreach(s, rng);
        else o.note = 'Hold your ground: the guard approaches';
        return;
      }
      const want = REALM[od.node.realm!].breach.reduce((n, g) => n + g.n, 0);
      if (o.ids.length < want) {
        o.spawnFail++;
        if (t % 1 < dt) callBreach(s, rng, true);
      }
      if (o.ids.length >= want && !stillAlive(s, o.ids)) {
        o.phase = 'gate';
        o.note = 'The guard is broken';
        say(s, 'GUARD BROKEN', 'The guardian gate opens');
      } else
        o.note = `Break the named guard: ${o.ids.filter(id => s.enemies.some(e => e.id === id && e.hp > 0)).length} left${o.ids.length < want ? ' (more arriving)' : ''}`;
    }
    if (o.phase === 'gate') placeGate(s);
  }
  if (o.phase === 'gate') {
    if (!o.gate) placeGate(s);
    const g = o.gate!;
    if (bossAlive(s)) return;
    if (near(fs, g.x, g.y, TOUCH + 20)) g.p = Math.min(1, g.p + dt / 1.4);
    else g.p = Math.max(0, g.p - dt * 0.8);
    o.note = od.node.kind === 'finale' ? 'Touch the gate to call the Sovereign' : 'Touch the guardian gate';
    if (g.p >= 1) {
      const step = s.plan.steps[0],
        e = spawnBoss(s, od.node.guardian, { ...step, hpMul: (step.hpMul ?? 1) * od.pact });
      if (e) {
        o.phase = 'guardian';
        o.guardianId = e.id;
        o.note = `Defeat ${od.node.guardianName}`;
        s.arenaHazard.quietUntil = s.time + 4;
      } else {
        o.spawnFail++;
        g.p = 0.9;
      }
    }
  } else if (o.phase === 'guardian') o.note = `Defeat ${od.node.guardianName}`;
}
function placeGate(s: GameState) {
  const od = od$(s),
    rng = stageRng(od, 'gate'),
    sp = openNear(1100, 800, 40),
    anchors = [...od.obj.anchors, ...(od.obj.route ?? [])].map(a => ({ x: a.x, y: a.y, r: 160 }));
  const p = pickPoints(rng, 1, {
    sep: 100,
    clear: 90,
    avoid: [{ x: sp.x, y: sp.y, r: od.node.kind === 'finale' ? 520 : 420 }, ...anchors],
  })[0];
  od.obj.gate = { x: p.x, y: p.y, p: 0 };
}
function callBreach(s: GameState, rng: SeededRng, refill = false) {
  const od = od$(s),
    o = od.obj,
    groups = REALM[od.node.realm!].breach;
  o.called = true;
  let k = 0;
  for (const g of groups)
    for (let i = 0; i < g.n; i++, k++) {
      if (k < o.ids.length) continue;
      const e = spawnNamed(s, rng, g.kind, 'breach');
      if (e) o.ids.push(e.id);
      else if (!refill) o.spawnFail++;
    }
  if (!refill && o.ids.length) say(s, 'THE GUARD ARRIVES', 'Break the marked foes');
}

/* ------------------------------------------------------------------ side encounters and fragments */
function grantPick(s: GameState) {
  s.bossReward++;
  s.rewardAt = Math.max(s.rewardAt, s.time + 0.5);
}
function healAll(s: GameState, frac: number) {
  eachSlot(s, i => {
    if (standing(s, i) || !s.party) s.player.hp = Math.min(s.player.maxHp, s.player.hp + s.player.maxHp * frac);
  });
}
function updateSide(s: GameState, rng: SeededRng) {
  const od = od$(s),
    sd = od.side;
  if (!sd || sd.st === 'done') return;
  const fs = fighters(s),
    realm = od.node.realm ? REALM[od.node.realm] : null;
  if (sd.st === 'idle') {
    if (!near(fs, sd.x, sd.y, TOUCH) || od.obj.phase === 'guardian') return;
    sd.st = 'live';
    od.claimed.push(`side:${od.ix}`);
    if (sd.id === 'cache') {
      say(s, 'THE CACHE OPENS', 'An ambush answers');
      for (const g of (realm?.breach ?? []).slice(0, 2))
        for (let i = 0; i < Math.min(g.n, 2); i++) {
          const e = spawnNamed(s, rng, g.kind, 'side');
          if (e) sd.ids.push(e.id);
        }
      if (!sd.ids.length) {
        sd.st = 'done';
        sd.paid = true;
        grantPick(s);
      }
    } else if (sd.id === 'bargain') {
      od.pact = 1.15;
      sd.st = 'done';
      sd.paid = true;
      grantPick(s);
      healAll(s, 0.2);
      say(s, 'THE PACT IS SEALED', 'Foes are tougher until the guardian falls');
      cur(od).sideDone = true;
    } else {
      const kind = od.node.arena === 'aetherfall' || od.node.arena === 'paradox' ? 'citadel_bulwark' : 'aegis';
      const e = spawnNamed(s, rng, kind, 'side', 1.6);
      if (e) {
        sd.ids.push(e.id);
        say(s, 'THE HUNT BEGINS', 'Fell the marked elite');
      } else {
        sd.st = 'idle';
      }
    }
  } else if (sd.st === 'live' && !stillAlive(s, sd.ids)) {
    sd.st = 'done';
    sd.paid = true;
    cur(od).sideDone = true;
    if (sd.id === 'cache') {
      grantPick(s);
      say(s, 'CACHE CLAIMED', SIDES.cache.reward);
    } else if (sd.id === 'hunt') {
      for (let i = 0; i < 4; i++)
        addPickup(s, { x: sd.x + Math.cos(i * 1.6) * 40, y: sd.y + Math.sin(i * 1.6) * 28, xp: 6 + od.node.chapter * 2, age: 0, tier: 2 });
      healAll(s, 0.2);
      say(s, 'THE HUNT ENDS', SIDES.hunt.reward);
    }
  }
}
function updateFragment(s: GameState, dt: number) {
  const od = od$(s),
    f = od.fragment;
  if (!f || f.got) return;
  const fs = fighters(s);
  if (near(fs, f.x, f.y, TOUCH)) f.p = Math.min(1, f.p + dt / 2.2);
  else f.p = Math.max(0, f.p - dt * 0.6);
  if (f.p >= 1) {
    f.got = true;
    cur(od).fragment = true;
    const r = od.node.realm!;
    if (!od.fragments.includes(r)) od.fragments.push(r);
    od.discoveries.push(`fragment:${r}`);
    if (od.fragments.length >= 2 && !od.archive.offered) {
      od.archive.offered = true;
      od.discoveries.push('archive:found');
      say(s, 'THE SECOND FRAGMENT SINGS', 'A hidden path opens at the next sanctuary');
    } else say(s, 'RESONANCE FRAGMENT', `${od.fragments.length} of 2 attuned`);
    if (!od.rival.offered && od.fragments.length >= 1 && journeyOffersRival(od.root)) {
      od.rival.offered = true;
      od.discoveries.push('rival:found');
    }
  }
}

/* ------------------------------------------------------------------ the per-tick update (combat only) */
export function updateOdyssey(s: GameState, dt: number, rng: SeededRng) {
  const od = s.odyssey;
  if (!od || s.phase !== 'running') return;
  if (od.stage === 'combat') {
    od.combat += dt;
    od.totalCombat += dt;
    updateObjective(s, dt, rng);
    updateSide(s, rng);
    updateFragment(s, dt);
  } else if (od.stage === 'clear_pending') {
    const settled = s.bossReward === 0 && !(s.party && s.party.queue.length) && !s.b22.relicWanted && !s.b22.relicOffer;
    magnet(s, dt);
    if (settled && s.time >= od.exit!.since + 1.2) {
      od.exit!.open = true;
      od.stage = 'exit_open';
      say(s, 'THE PORTAL OPENS', 'Collect what remains, then step through');
    }
  } else if (od.stage === 'exit_open') {
    magnet(s, dt);
    const x = od.exit!,
      fs = fighters(s),
      inside = near(fs, x.x, x.y, 84);
    x.cd = Math.max(0, x.cd - dt);
    if (!inside) {
      x.inside = false;
      x.settleT = 0;
      return;
    }
    if (x.inside || x.cd > 0) return;
    if (castBusy(s)) {
      x.settleT += dt;
      if (x.settleT < 3) return;
    }
    x.inside = true;
    od.stage = 'exit_prompt';
    s.phase = 'odyssey';
  }
}
/** Drawn crystals are pulled to the fighter once the guardian has fallen: the one, explicit settlement of uncollected XP (nothing is forfeited, nothing is collected twice). */
function magnet(s: GameState, dt: number) {
  const f = fighters(s)[0];
  if (!f) return;
  for (const p of s.pickups) {
    const dx = f.p.x - p.x,
      dy = f.p.y - p.y,
      d = Math.hypot(dx, dy) || 1,
      v = Math.min(d, 760 * dt);
    p.x += (dx / d) * v;
    p.y += (dy / d) * v;
    p.age = Math.min(p.age, 30);
  }
}
function castBusy(s: GameState): boolean {
  let busy = false;
  const chk = () => {
    if (s.cast || s.hx.act || s.b22.ult.act || s.player.dashRemaining > 0) busy = true;
  };
  if (!s.party) chk();
  else for (let i = 0; i < s.party.slots.length; i++) inSlot(s, i, chk);
  return busy;
}

/* ------------------------------------------------------------------ guardian and finale */
export function odysseyGuardianDown(s: GameState, boss: Enemy) {
  const od = od$(s),
    n = od.node,
    def = BOSSES[boss.kind as keyof typeof BOSSES],
    risk = RISK[n.risk];
  if (od.stage !== 'combat' && od.stage !== 'clear_pending') return;
  od.guardians.includes(n.guardian) || od.guardians.push(n.guardian);
  cur(od).guardianDown = true;
  cur(od).seconds = Math.round(od.combat);
  if (n.kind === 'primary' && n.realm) {
    const tok = REALM[n.realm].token;
    if (!od.resonance.includes(tok)) od.resonance.push(tok);
  }
  if (n.kind === 'secret') {
    if (isRivalId(n.guardian)) {
      od.rival.done = true;
      od.discoveries.push(`rival:${n.guardian}`);
    } else {
      od.archive.done = true;
      od.discoveries.push('archive:guardian');
    }
    eachFighter(s, 'in', () => {
      s.b22.relicWanted = true;
    });
  }
  od.stage = 'clear_pending';
  od.obj.phase = 'done';
  // one payment per guardian: a rare pick (plus the contract's bonus), a heal only on the steady contract, and the guardian's reward crystals
  s.bossReward += 1 + risk.bonusPicks;
  s.rewardAt = s.time + def.deathT + 0.8;
  if (risk.clearHeal > 0) healAll(s, risk.clearHeal);
  for (let i = 0; i < def.rewardOrbs && s.pickups.length < RULES.maxPickups; i++) {
    const a = (i / def.rewardOrbs) * Math.PI * 2 + 0.4,
      r = 50 + (i % 3) * 22;
    addPickup(s, { x: boss.x + Math.cos(a) * r, y: boss.y + Math.sin(a) * r, xp: def.rewardXp, age: 0, tier: 3 });
  }
  for (const e of s.enemies)
    if (e.hp > 0 && !isBoss(e.kind) && e !== boss) {
      e.hp = 0;
      pushEnemyEvent(s, 'enemy_death', e, e.aimX, e.aimY);
    }
  s.enemies = s.enemies.filter(e => e === boss || e.part?.of === boss.id);
  s.hazards = [];
  s.enemyShots = [];
  s.arenaHazard.nextAt = 1e9;
  s.spawnTimer = 1e9;
  const at = openNear(
    Math.min(W - 260, Math.max(260, boss.x * 0.6 + 1100 * 0.4)),
    Math.min(H - 260, Math.max(260, boss.y * 0.6 + 800 * 0.4)),
    90,
  );
  od.exit = { x: at.x, y: at.y, open: false, inside: false, since: s.time, cd: 0, settleT: 0 };
  say(
    s,
    'GUARDIAN FALLEN',
    n.kind === 'secret'
      ? isRivalId(n.guardian)
        ? 'The rival yields'
        : 'The Archive falls silent'
      : `${REALM[n.realm!]?.tokenName ?? 'Resonance'} gained`,
  );
}
export function odysseyFinaleDown(s: GameState) {
  const od = od$(s);
  od.stage = 'summary';
  od.guardians.includes(od.node.guardian) || od.guardians.push(od.node.guardian);
  cur(od).guardianDown = true;
  cur(od).seconds = Math.round(od.combat);
  od.obj.phase = 'done';
  od.result = odysseyResult(s, true);
}
/** The journey's summary (also used for defeat and abandonment): pure read of the authoritative state. */
function odysseyResult(s: GameState, won = s.phase === 'victory'): OdyResult {
  const od = od$(s),
    primaries = od.nodes.filter(n => n.kind === 'primary');
  return {
    won,
    seconds: Math.round(s.time),
    combat: Math.round(od.totalCombat),
    stages: od.journal.filter(j => j.guardianDown).length + (won ? 0 : 0),
    guardians: [...od.guardians],
    resonance: [...od.resonance],
    discoveries: [...new Set(od.discoveries)],
    archive: od.archive.done,
    route: primaries.map(n => n.realm!),
    mod: od.mod,
    entry: od.entry,
  };
}

/* ------------------------------------------------------------------ commands */
export function odysseyStay(s: GameState): boolean {
  const od = s.odyssey;
  if (!od || od.stage !== 'exit_prompt' || s.phase !== 'odyssey') return false;
  od.stage = 'exit_open';
  od.exit!.cd = 3;
  od.exit!.inside = true;
  s.phase = 'running';
  return true;
}
export function odysseyDepart(s: GameState): boolean {
  const od = s.odyssey;
  if (!od || od.stage !== 'exit_prompt' || s.phase !== 'odyssey') return false;
  eachSlot(s, () => {
    if (castBusy(s)) {
      s.cast = null;
      s.hx.act = null;
      s.b22.ult.act = null;
      s.player.dashRemaining = 0;
    }
  }); // a bounded fallback: nothing committed can outlive the exit
  s.pickups = [];
  s.hazards = [];
  s.enemyShots = [];
  if (od.node.kind === 'secret') return openRoute(s);
  od.stage = 'sanctuary';
  od.decision = sanctuaryDecision(s);
  return true;
}
function sanctuaryDecision(s: GameState): Decision {
  const od = od$(s),
    rng = stageRng(od, 'sanctuary'),
    offers: string[][] = [];
  for (let i = 0; i < nSlots(s); i++) {
    const down = s.party ? !standing(s, i) : false;
    if (down) {
      offers.push(['revive']);
      continue;
    }
    const o: string[] = [];
    inSlot(s, i, () => {
      if (!s.run.noRegen) o.push('heal');
      o.push('drive');
      const pool = relicPool(s)
        .filter(r => !s.b22.relics.includes(r))
        .slice();
      for (let k = 0; k < 3 && pool.length; k++) o.push(`relic:${pool.splice(rng.int(pool.length), 1)[0]}`);
    });
    offers.push(o);
  }
  return {
    id: `${od.ix}:sanctuary`,
    kind: 'sanctuary',
    epoch: od.ix,
    offers,
    picks: offers.map(() => null),
    votes: offers.map(() => null),
    t: -1,
    limit: s.party?.mode === 'online' ? SANCTUARY.timeoutOnline : 0,
    resolved: '',
    note: '',
  };
}
export const healFraction = (s: GameState) => (od$(s).node.risk === 'steady' ? SANCTUARY.healSteady : SANCTUARY.heal);
/** Applies one sanctuary choice to one fighter, once per visit. Returns false for anything stale, duplicate, unauthorised or not on that fighter's offer. */
export function odysseyPick(s: GameState, slot: number, choice: string, epoch: number): boolean {
  const od = s.odyssey,
    d = od?.decision;
  if (!od || !d || d.kind !== 'sanctuary' || od.stage !== 'sanctuary' || s.phase !== 'odyssey' || epoch !== od.ix || d.epoch !== od.ix)
    return false;
  if (!Number.isInteger(slot) || slot < 0 || slot >= d.picks.length || d.picks[slot] !== null || !d.offers[slot].includes(choice))
    return false;
  const key = `${od.ix}:${slot}`;
  if (od.claimed.includes(key)) return false;
  applyChoice(s, slot, choice);
  od.claimed.push(key);
  d.picks[slot] = choice;
  if (d.picks.every(p => p !== null)) openRoute(s);
  return true;
}
function applyChoice(s: GameState, slot: number, choice: string) {
  const od = od$(s);
  inSlot(s, slot, () => {
    const p = s.player;
    if (choice === 'heal') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * healFraction(s));
    else if (choice === 'drive') p.drive = Math.min(100, p.drive + SANCTUARY.drive);
    else if (choice.startsWith('relic:')) {
      const id = choice.slice(6) as RelicId;
      if (RELIC_IDS.includes(id)) grantRelic(s, id);
    } else if (choice === 'revive' && s.party) {
      const dn = s.party.slots[slot].down;
      dn.downed = false;
      dn.out = false;
      dn.hold = 0;
      dn.t = 0;
      p.hp = Math.max(1, p.maxHp * 0.35);
      p.invulnerable = 2;
    }
  });
  od.discoveries.push(`pick:${choice.split(':')[0]}`);
}
const MOD_BY_TOKEN: Record<string, FinaleMod> = Object.fromEntries(
  (Object.keys(REALM) as Realm[]).map(r => [REALM[r].token, REALM[r].finale]),
);
function routeIds(s: GameState): string[] {
  const od = od$(s),
    prim = od.nodes.filter(n => n.kind === 'primary');
  let opts: string[];
  if (od.resume) return od.resume.slice();
  if (prim.length >= 3) opts = od.resonance.map(t => `seam:${MOD_BY_TOKEN[t]}`);
  else opts = optionsAfter(prim.map(n => n.realm!));
  if (od.archive.offered && !od.archive.entered && !od.archive.done) opts.push('archive');
  if (od.rival.offered && !od.rival.entered && !od.rival.done) opts.push(`rival:${od.rival.id}`);
  return opts;
}
function openRoute(s: GameState): boolean {
  const od = od$(s),
    ids = routeIds(s);
  od.stage = 'route_select';
  od.decision = {
    id: `${od.ix}:route`,
    kind: 'route',
    epoch: od.ix,
    offers: Array.from({ length: nSlots(s) }, () => ids),
    picks: ids.length ? Array.from({ length: nSlots(s) }, () => null) : [],
    votes: Array.from({ length: nSlots(s) }, () => null),
    t: -1,
    limit: nSlots(s) > 1 ? SANCTUARY.voteSeconds : 0,
    resolved: '',
    note: '',
  };
  return true;
}
export function odysseyVote(s: GameState, slot: number, option: string, epoch: number): boolean {
  const od = s.odyssey,
    d = od?.decision;
  if (!od || !d || d.kind !== 'route' || od.stage !== 'route_select' || s.phase !== 'odyssey' || epoch !== od.ix || d.epoch !== od.ix)
    return false;
  if (!Number.isInteger(slot) || slot < 0 || slot >= d.votes.length || !d.offers[slot].includes(option)) return false;
  d.votes[slot] = option;
  if (d.t < 0) d.t = 0;
  tryResolveRoute(s, false);
  return true;
}
export function odysseyAbstain(s: GameState, slot: number): boolean {
  const od = s.odyssey,
    d = od?.decision;
  if (!od || !d || d.kind !== 'route' || od.stage !== 'route_select' || slot < 0 || slot >= d.votes.length) return false;
  d.votes[slot] = 'abstain';
  if (d.t < 0) d.t = 0;
  tryResolveRoute(s, false);
  return true;
}
/** Everyone agreed: confirm now. Different votes wait for the visible timer, then the host's vote wins; an abstainer defers to the other; nobody voting picks the labelled default. */
function tryResolveRoute(s: GameState, timedOut: boolean) {
  const od = od$(s),
    d = od.decision!;
  if (!d || d.kind !== 'route' || od.stage !== 'route_select') return;
  const cast = d.votes.filter((v): v is string => !!v && v !== 'abstain'),
    all = d.votes.every(v => v !== null),
    distinct = [...new Set(cast)];
  let pick: string | null = null,
    how = '';
  if (all && distinct.length === 1) {
    pick = distinct[0];
    how = cast.length > 1 ? 'agreed' : 'chosen';
  } else if (all && distinct.length === 0) {
    pick = d.offers[0][0];
    how = 'no vote: default route';
  } else if (timedOut) {
    if (d.votes[0] && d.votes[0] !== 'abstain') {
      pick = d.votes[0];
      how = 'host vote';
    } else if (cast.length) {
      pick = cast[0];
      how = 'partner vote';
    } else {
      pick = d.offers[0][0];
      how = 'no vote: default route';
    }
  }
  if (!pick) return;
  d.resolved = pick;
  d.note = how;
  startNext(s, pick);
}
function startNext(s: GameState, id: string) {
  const od = od$(s),
    prim = od.nodes.filter(n => n.kind === 'primary');
  let node: StageNode;
  if (id === 'archive') {
    od.resume = routeIds(s).filter(x => x !== 'archive');
    od.archive.entered = true;
    node = makeNode(od.root, od.ix + 1, 'archive');
  } else if (id.startsWith('rival:') && od.rival.offered && !od.rival.entered && !od.rival.done) {
    od.resume = routeIds(s).filter(x => !x.startsWith('rival:'));
    od.rival.entered = true;
    node = makeRivalNode(od.root, od.ix + 1, od.rival.id as RivalId);
  } else if (id.startsWith('seam:')) {
    od.resume = null;
    node = makeNode(od.root, od.ix + 1, 'seam', { mod: id.slice(5) as FinaleMod });
  } else {
    const opts = (od.resume as Realm[] | null) ?? optionsAfter(prim.map(n => n.realm!));
    od.resume = null;
    node = makeNode(od.root, od.ix + 1, id as Realm, { options: opts });
  }
  beginStage(s, node);
}
export function odysseyReady(s: GameState, slot: number, epoch: number): boolean {
  const od = s.odyssey;
  if (
    !od ||
    od.stage !== 'transferring' ||
    s.phase !== 'odyssey' ||
    epoch !== od.ix ||
    slot < 0 ||
    slot >= od.ready.length ||
    od.ready[slot]
  )
    return false;
  od.ready[slot] = true;
  if (od.ready.every(Boolean)) beginCombat(s);
  return true;
}
function beginCombat(s: GameState) {
  const od = od$(s);
  od.stage = 'combat';
  s.phase = 'running';
  s.spawnTimer = Math.max(s.spawnTimer, od.grace);
  od.ready = od.ready.map(() => true);
  od.readyLeft = 0;
}
/** Frozen-world housekeeping (phase 'odyssey'): vote timers, the online sanctuary timeout and the bounded transfer handshake. */
export function stepOdysseyIdle(s: GameState, dt: number) {
  const od = s.odyssey;
  if (!od) return;
  const d = od.decision;
  if (od.stage === 'route_select' && d && d.t >= 0 && d.limit > 0) {
    d.t += dt;
    if (d.t >= d.limit) tryResolveRoute(s, true);
  } else if (od.stage === 'sanctuary' && d && d.limit > 0) {
    if (d.t < 0) d.t = 0;
    d.t += dt;
    if (d.t >= d.limit) {
      for (let i = 0; i < d.picks.length; i++)
        if (d.picks[i] === null) {
          const dflt = d.offers[i].includes('heal') ? 'heal' : d.offers[i][0];
          d.note = 'timed out: default recovery';
          odysseyPick(s, i, dflt, od.ix);
        }
    }
  } else if (od.stage === 'transferring') {
    od.readyLeft -= dt;
    if (od.readyLeft <= 0) beginCombat(s);
  }
}

/* ------------------------------------------------------------------ views for the HUD (pure) */
export interface ObjectiveView {
  text: string;
  progress: number;
  icon: number;
  target: { x: number; y: number } | null;
  family: ObjFamily;
  phase: Objective['phase'];
  interrupted: boolean;
}
export function objectiveView(s: GameState): ObjectiveView | null {
  const od = s.odyssey;
  if (!od) return null;
  const o = od.obj;
  let progress = 0,
    target: { x: number; y: number } | null = null;
  if (o.phase === 'explore') {
    if (o.family === 'relay') {
      progress = (o.active + (o.anchors[o.active]?.p ?? 0)) / Math.max(1, o.anchors.length);
      const a = o.anchors[o.active];
      target = a ? { x: a.x, y: a.y } : null;
    } else if (o.family === 'seal') {
      progress = o.next / Math.max(1, o.anchors.length);
      const a = o.anchors[o.order[o.next]];
      target = a ? { x: a.x, y: a.y } : null;
    } else if (o.family === 'escort') {
      progress = o.beacon ? (o.beacon.idx - 1) / Math.max(1, o.route.length - 1) : 0;
      target = o.beacon ? { x: o.beacon.x, y: o.beacon.y } : null;
    } else if (o.family === 'breach') {
      const live = s.enemies.filter(e => o.ids.includes(e.id) && e.hp > 0);
      progress = o.ids.length ? 1 - live.length / o.ids.length : 0;
      target = live[0] ? { x: live[0].x, y: live[0].y } : null;
    }
  } else if (o.phase === 'gate') {
    progress = o.gate?.p ?? 0;
    target = o.gate ? { x: o.gate.x, y: o.gate.y } : null;
  } else if (o.phase === 'guardian') {
    const b = s.enemies.find(e => e.id === o.guardianId);
    progress = b ? 1 - Math.max(0, b.hp) / Math.max(1, b.maxHp) : 1;
  } else progress = 1;
  if (od.stage === 'exit_open' && od.exit?.open)
    return {
      text: 'Step into the portal',
      progress: 1,
      icon: OBJ_ICON.hunt,
      target: { x: od.exit.x, y: od.exit.y },
      family: o.family,
      phase: 'done',
      interrupted: false,
    };
  if (od.stage === 'clear_pending')
    return {
      text: 'Guardian fallen: claim your reward',
      progress: 1,
      icon: OBJ_ICON.hunt,
      target: null,
      family: o.family,
      phase: 'done',
      interrupted: false,
    };
  return {
    text: o.note,
    progress,
    icon: OBJ_ICON[o.phase === 'explore' ? o.family : 'hunt'],
    target,
    family: o.family,
    phase: o.phase,
    interrupted: o.interrupted,
  };
}
