/** B31B Living Fractures: the deterministic event director and the six authoritative event state machines (Rift Portal, Corrupted Shrine, Fracture Cache,
 * Roaming Elite, Containment, Celestial Echo). Pure sim: reads and writes GameState, uses simulation time only, draws every random number from its own
 * stream (`streamSeed(seed, 'living-fractures')`) so combat and cosmetic RNG are never consumed, and with the rule off nothing here runs. Rewards,
 * curses, participation and cleanup are all decided here; clients only ever receive the resulting state. */
import { partyK, STEP } from './livingEvents';
import {
  protectedFrom,
  findSite,
  mk,
  fighters,
  nearest,
  TAU,
  dist2,
  mob,
  isPlaced,
  placedAt,
  reachable,
  compass,
  say,
  settle,
  near,
  dissolve,
  alive,
  pl,
} from './livingShared';
import { Rng } from '../core/random';
import { RULES } from '../core/Rules';
import { ENEMIES } from '../content/enemies';
import type { HeroId } from '../content/heroes';
import { streamSeed } from '../b22/plan';
import {
  ARENA_LF,
  BLESSINGS,
  ELITE_COPY,
  ELITE_MODS,
  LF_COPY,
  LF_KINDS,
  LF_RULES as F,
  LF_TERMINAL,
  LF_VERSION,
  blankLfStats,
  type LfEvent,
  type LfKind,
  type LfState,
} from '../b31/fractures';
import type { GameState } from './GameState';
import { blocked } from './CollisionSystem';
import { bossAlive } from './BossAiSystem';
import { b22Emit } from '../b22/state';
import { slotHero } from './CoopCombos';
import { lfCdr, lfRegen } from './lfHooks';
const COOLDOWNS = [
  'qCooldown',
  'beamCooldown',
  'sphereCooldown',
  'sigCd',
  'dragonCooldown',
  'cometCooldown',
  'riftCooldown',
  'reversalCooldown',
] as const;

/* ------------------------------------------------------------------ setup */
const modeKey = (s: GameState): 'classic' | 'expedition' | 'endless' =>
  s.b22.endless || s.plan.cycle > 0 ? 'endless' : s.plan.mode === 'fracture_expedition' ? 'expedition' : 'classic';
/** Creates the director for a run that opted into Living Fractures (a no-op otherwise). */
export function startLiving(s: GameState) {
  if (!s.plan.living) {
    s.lf = undefined;
    return;
  }
  const rng = new Rng(streamSeed(s.seed, 'living-fractures')),
    [a, b] = F.first[modeKey(s)];
  s.lf = {
    v: LF_VERSION,
    rng,
    nextAt: rng.range(a, b),
    waitSince: -1,
    spawned: 0,
    seq: 1,
    lastKind: '',
    events: [],
    fx: [],
    log: [],
    hist: [],
    stats: blankLfStats(),
    ended: false,
  };
}
/** Endless after a Classic win keeps the same director; its next opportunity is re-timed to the Endless cadence. */
export function livingEndlessLeg(s: GameState) {
  const lf = s.lf;
  if (!lf) return;
  lf.nextAt = Math.max(lf.nextAt, s.time + F.first.endless[0]);
  lf.waitSince = -1;
}
const nameOf = (ev: LfEvent) =>
  ev.kind === 'rift'
    ? ARENA_LF[ev.variant].rift.name
    : ev.kind === 'shrine'
      ? ARENA_LF[ev.variant].shrine.name
      : ev.kind === 'cache'
        ? ARENA_LF[ev.variant].cache.name
        : ev.kind === 'relay'
          ? ARENA_LF[ev.variant].relay.name
          : ev.kind === 'echo'
            ? ARENA_LF[ev.variant].echoName
            : LF_COPY.elite.name;

/* ------------------------------------------------------------------ spawners */
type Spawner = (s: GameState, lf: LfState, reach: Set<number>) => LfEvent | null;
const heroesIn = (s: GameState): HeroId[] => (s.party ? s.party.slots.map((_, i) => slotHero(s, i)) : [s.hero]);
const SPAWN: Record<LfKind, Spawner> = {
  rift(s, lf, reach) {
    const p = findSite(s, lf, F.rift.clear, reach);
    return p ? mk(s, 'rift', p.x, p.y, F.rift.zoneR, F.life.rift) : null;
  },
  shrine(s, lf, reach) {
    const p = findSite(s, lf, F.shrine.clear, reach);
    if (!p) return null;
    const pairs = ARENA_LF[s.arenaId].shrine.pairs;
    return mk(s, 'shrine', p.x, p.y, F.shrine.spread + F.shrine.altarR, F.life.shrine, {
      pair: pairs[lf.rng!.int(pairs.length)],
      took: null,
    });
  },
  cache(s, lf, reach) {
    const p = findSite(s, lf, F.cache.clear, reach);
    return p
      ? mk(s, 'cache', p.x, p.y, F.cache.r, F.life.cache, {
          aux: [lf.rng!.next() < F.cache.guarded ? 1 : 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        })
      : null;
  },
  elite(s, lf) {
    const fs = fighters(s),
      me = nearest(fs, s.player.x, s.player.y);
    if (!me) return null;
    const rng = lf.rng!,
      kinds = ARENA_LF[s.arenaId].elite.kinds,
      kind = kinds[rng.int(kinds.length)],
      mod = ELITE_MODS[rng.int(ELITE_MODS.length)],
      def = ENEMIES[kind];
    for (let i = 0; i < 40; i++) {
      const th = rng.range(0, TAU),
        d = rng.range(F.elite.spawnMin, F.elite.spawnMax),
        x = me.x + Math.cos(th) * d,
        y = me.y + Math.sin(th) * d;
      if (
        blocked(x, y, def.radius + 8) ||
        x < 120 ||
        y < 120 ||
        x > RULES.worldWidth - 120 ||
        y > RULES.worldHeight - 120 ||
        fs.some(f => dist2(f.x, f.y, x, y) < 560 ** 2)
      )
        continue;
      const e = mob(s, kind, x, y, F.elite.hpMul[mod] * (s.party ? 1.45 : 1), { lfMod: ELITE_MODS.indexOf(mod) + 1 });
      if (mod === 'swift') e.speed *= F.elite.swiftMul;
      e.damage *= 1.15;
      return mk(s, 'elite', x, y, e.radius + 14, F.life.elite, {
        mod,
        ids: [e.id],
        hp: e.hp,
        hpMax: e.maxHp,
        tag: `${ELITE_COPY[mod].name} ${def.name}`,
        aux: [e.speed, x, y, 0, 0, 0, x, y, 0, 0, 0, 0, 0, 0],
      });
    }
    return null;
  },
  relay(s, lf, reach) {
    const p = findSite(s, lf, F.relay.clear, reach);
    if (!p) return null;
    const cfg = ARENA_LF[s.arenaId].relay,
      hp = F.relay.hp * partyK(s);
    const ev = mk(s, 'relay', p.x, p.y, F.relay.near, F.life.relay, { type: cfg.type, hp, hpMax: hp });
    if (cfg.type === 'escort') {
      for (let i = 0; i < 16; i++) {
        const q = isPlaced()
          ? { x: p.x + Math.cos(i * 0.7) * 800, y: p.y + Math.sin(i * 0.7) * 800 }
          : findSite(s, lf, F.relay.clear, reach);
        if (!q) continue;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < F.relay.routeMin || d > F.relay.routeMax) continue;
        let ok = true;
        for (let t = 0; t <= 1 && ok; t += 24 / d) if (blocked(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, 22)) ok = false;
        if (ok) {
          ev.aux[0] = q.x;
          ev.aux[1] = q.y;
          ev.aux[4] = d;
          return ev;
        }
      }
      return null; // no clear route: no escort rather than an impossible one
    }
    return ev;
  },
  echo(s, lf, reach) {
    const hs = heroesIn(s).filter(h => Object.hasOwn(BLESSINGS, h));
    if (!hs.length) return null;
    const p = findSite(s, lf, F.echo.clear, reach);
    if (!p) return null;
    const hero = hs[lf.rng!.int(hs.length)];
    return mk(s, 'echo', p.x, p.y, F.echo.zoneR, F.life.echo, { hero, tag: BLESSINGS[hero].name });
  },
};

/** QA / tests: put one event of `kind` into the world now (optionally at a chosen point), exactly as the director would, without touching the schedule. */
export function spawnEvent(s: GameState, kind: LfKind, at?: { x: number; y: number }): LfEvent | null {
  const lf = s.lf;
  if (!lf) return null;
  return placedAt(at ?? null, () => {
    const ev = SPAWN[kind](s, lf, new Set());
    if (!ev) return null;
    ev.ex = Math.max(ev.ex, s.time + 120);
    lf.events.push(ev);
    lf.spawned++;
    lf.lastKind = kind;
    return ev;
  });
}
/* ------------------------------------------------------------------ the director */
function eligibleNow(s: GameState, lf: LfState): boolean {
  if (s.phase !== 'running' || s.cinema || s.selector.open || bossAlive(s)) return false;
  if (s.lastBossDefeatAt >= 0 && s.time - s.lastBossDefeatAt < F.bossAfter) return false;
  if (lf.events.filter(e => !LF_TERMINAL.includes(e.st)).length >= F.maxActive) return false;
  for (const st of s.plan.steps) if (s.encounter.spawned[st.id] && s.encounter.doneAt[st.id] === undefined) return false; // a scripted wave / boss step is running
  if (s.b22.relicOffer || s.b22.branchOffer) return false;
  return protectedFrom(s) - s.time >= 55;
}
function direct(s: GameState, lf: LfState) {
  if (s.time < lf.nextAt || !eligibleNow(s, lf)) return;
  if (lf.waitSince < 0) lf.waitSince = s.time;
  const gap = F.gap[modeKey(s)],
    fs = fighters(s);
  if (!fs.length) return;
  const w = ARENA_LF[s.arenaId].weights,
    rng = lf.rng!,
    order: LfKind[] = [];
  const pool = LF_KINDS.filter(k => k !== lf.lastKind),
    weights = pool.map(k => w[k] * (lf.hist.some(h => h.kind === k) || lf.events.some(e => e.kind === k) ? 1 : 1.6));
  for (let n = pool.length; n > 0; n--) {
    const tot = weights.reduce((a, b) => a + b, 0);
    let r = rng.next() * tot,
      i = 0;
    for (; i < weights.length - 1; i++) {
      r -= weights[i];
      if (r < 0) break;
    }
    order.push(pool[i]);
    pool.splice(i, 1);
    weights.splice(i, 1);
  }
  const reach = reachable(nearest(fs, s.player.x, s.player.y)!);
  for (const kind of order.slice(0, 4)) {
    const ev = SPAWN[kind](s, lf, reach);
    if (!ev || ev.ex - s.time < 50) continue;
    lf.events.push(ev);
    lf.spawned++;
    lf.lastKind = kind;
    lf.waitSince = -1;
    lf.nextAt = s.time + rng.range(gap[0], gap[1]);
    const me = nearest(fs, ev.x, ev.y)!,
      dir = compass(ev.x - me.x, ev.y - me.y),
      n = nameOf(ev);
    b22Emit(s.b22, 'lf_found', ev.x, ev.y);
    if (kind === 'cache') say(s, kind, 'SOMETHING HUMS NEARBY', `A sealed cache · ${dir}`);
    else if (kind === 'elite') say(s, kind, 'AN ELITE STALKS THE ARENA', `${ev.tag} · ${dir}`);
    else say(s, kind, n.toUpperCase(), `${LF_COPY[kind].verb} · ${dir}`);
    return;
  }
  lf.nextAt = s.time + F.retry;
  if (s.time - lf.waitSince > F.window) {
    lf.nextAt = s.time + rng.range(gap[0], gap[1]);
    lf.waitSince = -1;
  } // no safe site in the window: skip this opportunity
}
export function updateLiving(s: GameState, dt: number) {
  const lf = s.lf;
  if (!lf || lf.ended) return;
  lf.fx = lf.fx.filter(f => f.until > s.time);
  const slots = s.party ? s.party.slots.length : 1;
  for (let i = 0; i < slots; i++) {
    // per-fighter timed effects that act each tick: regeneration and faster recharge
    if (!alive(s, i)) continue;
    const q = pl(s, i),
      r = lfRegen(lf.fx, i, s.time);
    if (r) q.hp = Math.min(q.maxHp, q.hp + r * dt);
    const k = lfCdr(s, i);
    if (k > 1) for (const key of COOLDOWNS) if (q[key] > 0) q[key] = Math.max(0, q[key] - dt * (k - 1));
    const kd = lfCdr(s, i, true);
    if (kd > 1 && q.dashCooldown > 0) q.dashCooldown = Math.max(0, q.dashCooldown - dt * (kd - 1));
  }
  const fs = fighters(s);
  for (const ev of lf.events) {
    if (LF_TERMINAL.includes(ev.st)) continue;
    if (!ev.seen && ev.kind !== 'cache' && ev.kind !== 'elite' && ev.kind !== 'echo' && near(fs, ev.x, ev.y, F.notice).length) {
      ev.seen = true;
      lf.stats.discovered++;
    }
    STEP[ev.kind](s, ev, fs, dt);
  }
  lf.events = lf.events.filter(
    ev => !LF_TERMINAL.includes(ev.st) || s.time - ev.ta < (ev.kind === 'elite' && ev.mod === 'volatile' ? 4 : 3.5),
  );
  direct(s, lf);
}
/** The run ended (victory, defeat, extraction): everything still in flight is wound up, so no entity, hazard or marker outlives the run. Safe to call twice. */
export function endLiving(s: GameState) {
  const lf = s.lf;
  if (!lf || lf.ended) return;
  lf.ended = true;
  for (const ev of lf.events)
    if (!LF_TERMINAL.includes(ev.st)) {
      dissolve(s, ev.ids);
      const was = ev.st;
      settle(s, ev, 'ended', was === 'idle' ? 'Left behind when the run ended' : 'Unfinished when the run ended');
    }
  s.hazards = s.hazards.filter(h => h.owner > -1000);
  lf.fx = [];
}
