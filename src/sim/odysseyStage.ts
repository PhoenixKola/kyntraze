/** Building a stage of the journey and putting the party into it. */
import { RULES } from '../core/Rules';
import type { GameState, Fighter } from './GameState';
import { inSlot as partySlot, standing as partyStanding, slotPlayer } from './CoopSystem';
import type { OdyState, Anchor, Objective, JourneyEntry, SideState } from '../odyssey/types';
import { Rng } from '../core/random';
import { streamSeed } from '../b22/plan';
import { blocked, setActiveArena } from './CollisionSystem';
import {
  type ObjFamily,
  type Realm,
  makeNode,
  optionsAfter,
  rivalOfRun,
  stagePlan,
  type StageNode,
  FINALE_MODS,
  SANCTUARY,
} from '../odyssey/data';
import type { ArenaId } from '../content/arenas';
import { isRivalId } from '../nemesis/rivals';
import { clearMasteryTransient } from './mastery/transient';

export const W = RULES.worldWidth,
  H = RULES.worldHeight,
  GRACE = 7,
  TOUCH = 78;
export const inSlot = (s: GameState, i: number, fn: () => void) => {
  if (s.party) partySlot(s, i, fn);
  else fn();
};
export const standing = (s: GameState, i: number) => (s.party ? partyStanding(s, i) : s.player.hp > 0);
export const od$ = (s: GameState) => s.odyssey!;
export const nSlots = (s: GameState) => (s.party ? s.party.slots.length : 1);
/* ------------------------------------------------------------------ small world helpers */
export function fighters(s: GameState): { p: Fighter; i: number }[] {
  if (!s.party) return s.player.hp > 0 ? [{ p: s.player, i: 0 }] : [];
  const out: { p: Fighter; i: number }[] = [];
  for (let i = 0; i < s.party.slots.length; i++) if (standing(s, i)) out.push({ p: slotPlayer(s, i), i });
  return out;
}
export const eachSlot = (s: GameState, fn: (i: number) => void) => {
  for (let i = 0; i < nSlots(s); i++) inSlot(s, i, () => fn(i));
};
export const stageRng = (od: OdyState, tag: string) => new Rng(streamSeed(od.root, `${tag}:${od.ix}`));
export const open = (x: number, y: number, r: number) => !blocked(x, y, r) && x > 120 && y > 120 && x < W - 120 && y < H - 120;
/** The nearest open point to (x, y): a deterministic spiral, never a random position. */
export function openNear(x: number, y: number, r: number): { x: number; y: number } {
  if (open(x, y, r)) return { x, y };
  for (let d = 16; d <= 700; d += 16)
    for (let a = 0; a < 24; a++) {
      const px = x + Math.cos((a / 24) * Math.PI * 2) * d,
        py = y + Math.sin((a / 24) * Math.PI * 2) * d;
      if (open(px, py, r)) return { x: px, y: py };
    }
  return { x: W / 2, y: H / 2 };
}
export interface PickOpts {
  sep: number;
  clear: number;
  avoid?: { x: number; y: number; r: number }[];
  margin?: number;
}
/** Validated random-looking points: collision checked, separated, kept away from the avoid circles. Relaxes the separation, then scans a grid, so a placement can never fail silently. */
export function pickPoints(rng: Rng, n: number, o: PickOpts): { x: number; y: number }[] {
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
      const x = rng.range(m, W - m),
        y = rng.range(m, H - m);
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
export const segClear = (a: { x: number; y: number }, b: { x: number; y: number }, r: number) => {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  for (let t = 0; t <= d; t += 24) if (blocked(a.x + ((b.x - a.x) * t) / d, a.y + ((b.y - a.y) * t) / d, r)) return false;
  return true;
};
export const anchor = (id: string, p: { x: number; y: number }, sym = 0): Anchor => ({ id, x: p.x, y: p.y, p: 0, done: false, sym });
export const blankObj = (family: ObjFamily): Objective => ({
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
export const say = (s: GameState, text: string, sub = '') => {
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
export function journalStart(s: GameState) {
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
export const cur = (od: OdyState) => od.journal[od.journal.length - 1];
/** Builds the stage's objective, side encounter and fragment from validated anchors. */
export function layoutStage(s: GameState, node: StageNode) {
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
export function resetFighter(s: GameState, place: { x: number; y: number }) {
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
export function beginStage(s: GameState, node: StageNode) {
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
export function settleLiving(s: GameState) {
  const lf = s.lf!,
    od = od$(s);
  for (const ev of lf.events)
    if (ev.st !== 'won' && ev.st !== 'failed' && ev.st !== 'expired') {
      ev.st = 'expired';
      lf.stats.expired++;
    }
  lf.events = [];
  lf.rng = new Rng(streamSeed(od.root, `lf:${od.ix}`));
  lf.nextAt = s.time + lf.rng.range(95, 140);
  lf.waitSince = -1;
}
/* ------------------------------------------------------------------ side encounters and fragments */
export function grantPick(s: GameState) {
  s.bossReward++;
  s.rewardAt = Math.max(s.rewardAt, s.time + 0.5);
}
export function healAll(s: GameState, frac: number) {
  eachSlot(s, i => {
    if (standing(s, i) || !s.party) s.player.hp = Math.min(s.player.maxHp, s.player.hp + s.player.maxHp * frac);
  });
}
