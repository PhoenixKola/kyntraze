/** One step of each living event, by kind. */
import type { GameState } from './GameState';
import { LF_RULES as F, type LfEvent, ARENA_LF, BARGAINS, ELITE_COPY, type LfState, BLESSINGS, type LfKind } from '../b31/fractures';
import { RULES } from '../core/Rules';
import {
  protectedFrom,
  type Fx,
  settle,
  near,
  ringPoints,
  mob,
  say,
  dissolve,
  payRift,
  nearest,
  addFx,
  energy,
  payCache,
  haz,
  crystals,
  TAU,
  dist2,
  heal,
  payEcho,
} from './livingShared';
import { type MobKind, groundDy } from '../content/enemies';
import { blocked, slideMove } from './CollisionSystem';

export const partyK = (s: GameState) => (s.party ? F.party : 1);
export const room = (s: GameState, n: number) => s.enemies.length + n < RULES.maxEnemies - 6;
export const live = (s: GameState, ids: number[]) => ids.filter(id => s.enemies.some(e => e.id === id && e.hp > 0));
/** Active-challenge deadline: a limit from now, clamped so it can never run into a protected window. */
export const deadline = (s: GameState, limit: number) => Math.min(s.time + limit, protectedFrom(s) - 1);
/* ------------------------------------------------------------------ per-kind state machines */
export function stepRift(s: GameState, ev: LfEvent, fs: Fx[], dt: number) {
  const lf = s.lf!,
    a = ev.aux;
  if (ev.st === 'idle') {
    if (s.time >= ev.ex) return settle(s, ev, 'expired', 'The rift closed unopened');
    a[0] = near(fs, ev.x, ev.y, F.rift.enterR).length ? a[0] + dt : Math.max(0, a[0] - dt * 2);
    ev.p = Math.min(1, a[0] / F.rift.enterT);
    if (a[0] >= F.rift.enterT) {
      ev.st = 'active';
      ev.ta = s.time;
      ev.ex = deadline(s, 110);
      lf.stats.started++;
      ev.who = near(fs, ev.x, ev.y, F.rift.enterR)[0]?.slot ?? 0;
      const g = ARENA_LF[s.arenaId].rift.group,
        list: MobKind[] = [];
      for (const e of g) for (let i = 0; i < Math.round(e.n * (e.n > 1 ? partyK(s) : 1)); i++) list.push(e.kind);
      const pts = ringPoints(s, lf, ev.x, ev.y, 250, list.length);
      list.forEach((k, i) => {
        const p = pts[i % Math.max(1, pts.length)];
        if (p && room(s, 1)) ev.ids.push(mob(s, k, p.x, p.y, F.rift.hpMul, { lfRift: 1 }).id);
      });
      ev.hpMax = ev.ids.length;
      ev.hp = ev.hpMax;
      say(s, 'rift', 'THE RIFT OPENS', 'Break the guard inside the ring. Leave it for long and it collapses.');
    }
  } else if (ev.st === 'active') {
    for (const f of near(fs, ev.x, ev.y, ev.r)) a[3 + f.slot] += dt;
    const inside = near(fs, ev.x, ev.y, ev.r).length > 0;
    a[1] = inside ? 0 : a[1] + dt;
    const left = live(s, ev.ids).length;
    ev.hp = left;
    ev.p = ev.hpMax ? 1 - left / ev.hpMax : 1;
    if (!left) {
      ev.st = 'reward';
      ev.ta = s.time;
      a[2] = s.time + F.rift.claimT;
      ev.ex = Math.min(a[2], protectedFrom(s) - 1);
      say(s, 'rift', 'RIFT CLEARED', 'Touch the shard to claim it');
    } else if (a[1] >= F.rift.leave) {
      dissolve(s, ev.ids);
      settle(s, ev, 'failed', 'The rift collapsed: nobody stayed');
      say(s, 'rift', 'THE RIFT COLLAPSES', 'You left the ring');
    } else if (s.time >= ev.ex) {
      dissolve(s, ev.ids);
      settle(s, ev, 'expired', 'The rift ran out of time');
      say(s, 'rift', 'THE RIFT SEALS', 'Out of time');
    }
  } else if (ev.st === 'reward') {
    const c = near(fs, ev.x, ev.y, F.rift.claimR)[0];
    if (c) {
      ev.who = c.slot;
      const note = payRift(s, ev);
      settle(s, ev, 'won', note);
      say(s, 'rift', 'RIFT SHARD CLAIMED', note);
    } else if (s.time >= ev.ex) {
      settle(s, ev, 'expired', 'The shard faded unclaimed');
      say(s, 'rift', 'THE SHARD FADES', 'Unclaimed');
    }
  }
}
export function stepShrine(s: GameState, ev: LfEvent, fs: Fx[], dt: number) {
  const a = ev.aux,
    ax = [ev.x - F.shrine.spread, ev.x + F.shrine.spread];
  if (ev.st === 'idle') {
    if (s.time >= ev.ex) {
      settle(s, ev, 'declined', 'Declined: nobody accepted');
      return say(s, 'shrine', 'THE SHRINE GOES DARK', 'You declined');
    }
    let took = -1,
      by = -1;
    for (let i = 0; i < 2; i++) {
      const on = near(fs, ax[i], ev.y, F.shrine.altarR);
      a[i] = on.length ? a[i] + dt : Math.max(0, a[i] - dt * F.shrine.decay);
      if (a[i] >= F.shrine.channel && took < 0) {
        took = i;
        by = on.length ? on[0].slot : (nearest(fs, ax[i], ev.y)?.slot ?? 0);
      }
    }
    ev.p = Math.max(a[0], a[1]) / F.shrine.channel;
    if (took >= 0) {
      const b = BARGAINS[ev.pair![took]];
      ev.took = b.id;
      ev.who = by;
      ev.st = 'active';
      ev.ta = s.time;
      ev.ex = s.time + b.dur;
      s.lf!.stats.started++;
      for (const f of b.fx) addFx(s, by, ev.id, 'boon', b.name, 'shrine', b.dur, f);
      for (const f of b.curseFx) addFx(s, b.scope === 'party' ? -1 : by, ev.id, 'curse', `${b.name} (curse)`, 'shrine', b.dur, f);
      if (b.drive || b.od) energy(s, by, b.drive ?? 0, b.od ?? 0);
      say(s, 'shrine', `${b.name.toUpperCase()} STRUCK`, `${b.boon}. ${b.curse}. ${b.dur} s.`);
    }
  } else if (ev.st === 'active' && s.time >= ev.ex) {
    settle(s, ev, 'won', `${BARGAINS[ev.took!].name} ran its course`);
  }
}
export function stepCache(s: GameState, ev: LfEvent, fs: Fx[], dt: number) {
  const lf = s.lf!,
    a = ev.aux,
    guarded = a[0] > 0;
  const open = () => {
    const note = payCache(s, ev);
    settle(s, ev, 'won', note);
    say(s, 'cache', 'CACHE OPENED', note);
  };
  if (ev.st === 'idle') {
    if (s.time >= ev.ex) return settle(s, ev, 'expired', 'The cache faded unfound');
    if (!ev.seen && near(fs, ev.x, ev.y, F.cache.reveal).length) {
      ev.seen = true;
      lf.stats.discovered++;
      say(s, 'cache', 'FRACTURE CACHE FOUND', guarded ? 'Sealed and guarded. Something waits.' : 'Stay close to attune it.');
    }
    const on = near(fs, ev.x, ev.y, F.cache.r);
    ev.p = on.length ? Math.min(1, ev.p + dt / F.cache.attune) : Math.max(0, ev.p - dt * 0.6);
    if (ev.p >= 1) {
      ev.who = on[0]?.slot ?? 0;
      ev.seen = true;
      if (!guarded) return open();
      ev.st = 'active';
      ev.ta = s.time;
      ev.ex = deadline(s, 80);
      lf.stats.started++;
      a[1] = s.time + F.cache.ambushDelay;
      const kinds = ARENA_LF[s.arenaId].cache.ambush,
        list: MobKind[] = [];
      for (const k of kinds) for (let i = 0; i < Math.round(k.n * (k.n > 1 ? partyK(s) : 1)); i++) list.push(k.kind);
      const pts = ringPoints(s, lf, ev.x, ev.y, F.cache.ambushR, Math.min(5, list.length), 22);
      a[2] = pts.length;
      pts.forEach((p, i) => {
        a[3 + i * 2] = p.x;
        a[4 + i * 2] = p.y;
        haz(s, ev, { shape: 'sigil', x: p.x, y: p.y, r: 46, delay: F.cache.ambushDelay, damage: 0, tag: 'lf_ambush' });
      });
      ev.tag = list.join(',');
      ev.hpMax = list.length;
      say(s, 'cache', 'AMBUSH', 'The cache cracks. Marked ground: they are coming.');
    }
  } else if (ev.st === 'active') {
    if (a[1] > 0 && s.time >= a[1]) {
      a[1] = -1;
      const list = ev.tag.split(',') as MobKind[],
        n = Math.max(1, a[2]);
      for (let i = 0; i < list.length; i++) {
        const k = i % n;
        if (room(s, 1)) ev.ids.push(mob(s, list[i], a[3 + k * 2] + (i >= n ? 14 : 0), a[4 + k * 2], 1, { lfCache: 1 }).id);
      }
      ev.hpMax = ev.ids.length;
    }
    if (a[1] < 0) {
      const left = live(s, ev.ids).length;
      ev.hp = left;
      ev.p = ev.hpMax ? 1 - left / ev.hpMax : 1;
      if (!left) open();
    }
    if (ev.st === 'active' && s.time >= ev.ex) {
      dissolve(s, ev.ids);
      settle(s, ev, 'expired', 'The ambush overran the cache');
      say(s, 'cache', 'THE CACHE COLLAPSES', 'Out of time');
    }
  }
}
export function eliteEnemy(s: GameState, ev: LfEvent) {
  return s.enemies.find(e => e.id === ev.ids[0]);
}
export function stepElite(s: GameState, ev: LfEvent, fs: Fx[], dt: number) {
  const lf = s.lf!,
    a = ev.aux,
    e = eliteEnemy(s, ev),
    mod = ev.mod!;
  if (!e || e.hp <= 0) {
    // killed (we only ever remove it ourselves through settle)
    const x = e?.x ?? ev.x,
      y = e?.y ?? ev.y;
    if (mod === 'volatile')
      haz(s, ev, {
        shape: 'circle',
        x,
        y: y + 18,
        r: F.elite.blastR,
        delay: F.elite.blastDelay,
        damage: F.elite.blastDmg,
        tag: 'lf_blast',
      });
    const who = near(fs, x, y, 900).map(f => f.slot);
    crystals(s, x, y, F.elite.crystals);
    for (const i of who) {
      addFx(s, i, ev.id, 'boon', 'Elite Trophy', 'elite', F.elite.boon.dur, { dmg: F.elite.boon.dmg });
      energy(s, i, 0, F.elite.od);
    }
    ev.parts = who;
    ev.who = who[0] ?? -1;
    const note = `${ev.tag} slain: 3 crystals, +14% damage, Overdrive`;
    ev.st = 'won';
    ev.ta = s.time;
    lf.stats.won++;
    lf.hist.push({ kind: 'elite', variant: ev.variant, outcome: 'won', t: Math.round(s.time), note });
    say(s, 'elite', 'ELITE SLAIN', note);
    return;
  }
  ev.x = e.x;
  ev.y = e.y + groundDy(e.radius);
  ev.hp = e.hp;
  ev.hpMax = e.maxHp;
  if (!ev.seen && near(fs, e.x, e.y, F.notice).length) {
    ev.seen = true;
    lf.stats.discovered++;
  }
  if (s.time >= ev.ex && (!near(fs, e.x, e.y, 360).length || s.time >= ev.ex + 20)) {
    dissolve(s, ev.ids);
    settle(s, ev, 'expired', 'The elite slipped away');
    return say(s, 'elite', 'THE ELITE SLIPS AWAY', 'You let it go');
  }
  const me = nearest(fs, e.x, e.y),
    d = me ? Math.hypot(me.x - e.x, me.y - e.y) : 9999;
  if (ev.st === 'idle' && (d < F.elite.aggro || e.hp < e.maxHp)) {
    ev.st = 'active';
    ev.ta = s.time;
    a[3] = 0;
    a[4] = s.time + 2;
    e.speed = a[0];
    lf.stats.started++;
    say(s, 'elite', 'IT HAS SEEN YOU', `${ELITE_COPY[mod].name}: ${ELITE_COPY[mod].cue}.`);
  }
  if (ev.st === 'active') {
    a[3] = d > F.elite.leash ? a[3] + dt : 0;
    if (a[3] >= F.elite.leashT) {
      ev.st = 'idle';
      a[1] = e.x;
      a[2] = e.y;
      a[3] = 0;
      e.speed = 0;
    } else if (me && s.time >= a[4]) {
      if (mod === 'swift') {
        a[4] = s.time + F.elite.pounceEvery;
        haz(s, ev, {
          shape: 'circle',
          x: me.x,
          y: me.y,
          r: F.elite.pounceR,
          delay: F.elite.pounceDelay,
          damage: F.elite.pounceDmg,
          tag: 'lf_pounce',
        });
      } else if (mod === 'warded') {
        a[4] = s.time + F.elite.wardEvery;
        haz(s, ev, {
          shape: 'circle',
          x: e.x,
          y: e.y + groundDy(e.radius),
          r: F.elite.wardR,
          delay: F.elite.wardDelay,
          damage: F.elite.wardDmg,
          tag: 'lf_ward',
        });
      } else a[4] = s.time + 3;
    }
  } else {
    // roaming: it wanders between clear waypoints at its own pace and ignores nobody who walks into it
    e.speed = 0;
    const tx = a[1] - e.x,
      ty = a[2] - e.y,
      td = Math.hypot(tx, ty),
      sp = F.elite.roam * (mod === 'swift' ? 1.5 : 1);
    if (td < 24 || a[5] > 1.4) {
      a[5] = 0;
      for (let i = 0; i < 10; i++) {
        const th = lf.rng!.range(0, TAU),
          L = lf.rng!.range(220, 520),
          x = e.x + Math.cos(th) * L,
          y = e.y + Math.sin(th) * L;
        let ok = x > 160 && y > 160 && x < RULES.worldWidth - 160 && y < RULES.worldHeight - 160;
        for (let t = 0; t <= 1 && ok; t += 0.12) if (blocked(e.x + (x - e.x) * t, e.y + (y - e.y) * t, e.radius + 6)) ok = false;
        if (ok) {
          a[1] = x;
          a[2] = y;
          break;
        }
      }
    } else {
      const bx = e.x,
        by = e.y;
      slideMove(e, (tx / td) * sp, (ty / td) * sp, dt);
      a[5] = Math.hypot(e.x - bx, e.y - by) < sp * dt * 0.3 ? a[5] + dt : 0;
      if (Math.abs(tx) > 1) e.aimX = tx > 0 ? 1 : -1;
    }
  }
}
export const FOE_BASE = 'bs';
export function stepRelay(s: GameState, ev: LfEvent, fs: Fx[], dt: number) {
  const lf = s.lf!,
    a = ev.aux,
    escort = ev.type === 'escort',
    raiders = s.enemies.filter(e => e.hp > 0 && ev.ids.includes(e.id));
  const release = () => {
    for (const e of raiders) if (e.ex?.[FOE_BASE]) e.speed = e.ex[FOE_BASE];
  };
  if (ev.st === 'idle') {
    if (s.time >= ev.ex) return settle(s, ev, 'expired', 'Nobody answered the relay');
    a[7] = near(fs, ev.x, ev.y, 130).length ? a[7] + dt : Math.max(0, a[7] - dt);
    ev.p = 0;
    if (a[7] >= 0.8) {
      ev.st = 'active';
      ev.ta = s.time;
      ev.ex = deadline(s, escort ? 150 : 130);
      a[2] = s.time + 4;
      lf.stats.started++;
      say(
        s,
        'relay',
        escort ? 'ESCORT THE BEACON' : 'DEFEND THE RELAY',
        escort
          ? 'It moves only while you stay close. Guard it to the far marker.'
          : `Hold ${F.relay.defendT} seconds inside the ring while it charges.`,
      );
    }
    return;
  }
  if (ev.st !== 'active') return;
  const close = near(fs, ev.x, ev.y, escort ? F.relay.escortNear : F.relay.near);
  if (escort) {
    // the beacon travels only with a guard beside it
    if (close.length) {
      const dx = a[0] - ev.x,
        dy = a[1] - ev.y,
        d = Math.hypot(dx, dy),
        step = Math.min(d, F.relay.escortSpeed * dt);
      if (d > 6 && !blocked(ev.x + (dx / d) * step, ev.y + (dy / d) * step, 18)) {
        ev.x += (dx / d) * step;
        ev.y += (dy / d) * step;
        a[5] += step;
      }
    }
    const left = Math.hypot(a[0] - ev.x, a[1] - ev.y);
    ev.p = left <= 12 ? 1 : Math.max(0, Math.min(1, 1 - left / Math.max(1, a[4])));
  } else if (close.length) ev.p = Math.min(1, ev.p + dt / F.relay.defendT);
  for (const f of close) if (!ev.parts.includes(f.slot)) ev.parts.push(f.slot);
  a[3] = near(fs, ev.x, ev.y, 430).length ? 0 : a[3] + dt;
  if (a[3] > F.relay.abandon) ev.hp -= F.relay.abandonDps * dt;
  if (s.time >= a[2] && room(s, F.relay.raidN)) {
    // an assault wave from the outside in
    a[2] = s.time + F.relay.raidEvery;
    const cfg = ARENA_LF[s.arenaId].relay,
      n = F.relay.raidN + (s.party ? 1 : 0) + (a[6] >= 3 ? 1 : 0),
      pts = ringPoints(s, lf, ev.x, ev.y, F.relay.raidR, n);
    pts.forEach((p, i) => {
      const e = mob(s, cfg.raid[(a[6] + i) % cfg.raid.length], p.x, p.y, 0.9, { lfRaid: 1 });
      e.ex![FOE_BASE] = e.speed;
      ev.ids.push(e.id);
    });
    a[6]++;
  }
  for (const e of raiders) {
    // raiders go for the relay until a fighter gets close, then fight normally
    const me = nearest(fs, e.x, e.y),
      freed = !!e.ex?.free;
    if (!freed && me && dist2(me.x, me.y, e.x, e.y) < F.relay.aggroP ** 2) {
      e.ex!.free = 1;
      e.speed = e.ex![FOE_BASE];
      continue;
    }
    if (freed) continue;
    e.speed = 0;
    const dx = ev.x - e.x,
      dy = ev.y - e.y,
      d = Math.hypot(dx, dy) || 1;
    if (d > F.relay.contact * 0.8) slideMove(e, (dx / d) * e.ex![FOE_BASE] * 0.9, (dy / d) * e.ex![FOE_BASE] * 0.9, dt);
    if (d < F.relay.contact + e.radius) ev.hp -= e.damage * F.relay.dpsMul * dt;
  }
  if (ev.hp <= 0) {
    ev.hp = 0;
    release();
    settle(s, ev, 'failed', escort ? 'The beacon was destroyed' : 'The relay was destroyed');
    return say(s, 'relay', escort ? 'BEACON LOST' : 'RELAY LOST', 'It was overrun');
  }
  if (ev.p >= 1) {
    release();
    const sf = F.relay.surge,
      who = ev.parts.length ? ev.parts : near(fs, ev.x, ev.y, 600).map(f => f.slot);
    for (const i of who) {
      addFx(s, i, ev.id, 'boon', 'Relay Surge', 'relay', sf.dur, { speed: sf.speed, cdr: sf.cdr, dmg: sf.dmg });
      heal(s, i, F.relay.heal);
    }
    crystals(s, ev.x, ev.y, F.relay.crystals);
    settle(s, ev, 'won', 'Relay Surge: speed, recharge, damage');
    say(s, 'relay', escort ? 'BEACON DELIVERED' : 'RELAY CHARGED', 'Relay Surge for the party');
  } else if (s.time >= ev.ex) {
    release();
    settle(s, ev, 'expired', 'The relay ran out of time');
    say(s, 'relay', 'RELAY LOST', 'Out of time');
  }
}
export function echoPoint(
  _s: GameState,
  lf: LfState,
  ev: LfEvent,
  minFrom?: { x: number; y: number },
  rim = 0.75,
): { x: number; y: number } {
  for (let i = 0; i < 24; i++) {
    const th = lf.rng!.range(0, TAU),
      d = Math.sqrt(lf.rng!.next()) * ev.r * rim,
      x = ev.x + Math.cos(th) * d,
      y = ev.y + Math.sin(th) * d;
    if (!blocked(x, y, 24) && (!minFrom || dist2(x, y, minFrom.x, minFrom.y) > 110 ** 2)) return { x, y };
  }
  return { x: ev.x, y: ev.y };
}
export function stepEcho(s: GameState, ev: LfEvent, fs: Fx[], dt: number) {
  const lf = s.lf!,
    a = ev.aux,
    hero = ev.hero!,
    E = F.echo,
    fail = (why: string) => {
      dissolve(s, ev.ids);
      settle(s, ev, 'failed', why);
      say(s, 'echo', 'THE ECHO FADES', why);
    };
  if (ev.st === 'idle') {
    if (s.time >= ev.ex) return settle(s, ev, 'expired', 'The echo faded unanswered');
    if (!ev.seen && near(fs, ev.x, ev.y, F.notice).length) {
      ev.seen = true;
      lf.stats.discovered++;
    }
    a[0] = near(fs, ev.x, ev.y, E.enterR).length ? a[0] + dt : Math.max(0, a[0] - dt * 2);
    ev.p = Math.min(1, a[0] / E.enterT);
    if (a[0] >= E.enterT) {
      ev.st = 'active';
      ev.ta = s.time;
      a[2] = s.time;
      a[4] = s.time + 1.2;
      lf.stats.started++;
      ev.who = near(fs, ev.x, ev.y, E.enterR)[0]?.slot ?? 0;
      const limit =
        hero === 'kai'
          ? E.kai.dur + 14
          : hero === 'ren'
            ? E.ren.orbs * (E.ren.orbT + 2) + 14
            : hero === 'sora'
              ? 46
              : hero === 'astra'
                ? E.astra.nodes * (E.astra.nodeT + 2) + 14
                : E.vex.limit + 14;
      ev.ex = deadline(s, limit);
      const add = (k: MobKind, n: number) => {
        const pts = ringPoints(s, lf, ev.x, ev.y, ev.r + 40, n);
        for (const p of pts) if (room(s, 1)) ev.ids.push(mob(s, k, p.x, p.y, 1, { lfEcho: 1 }).id);
      };
      const base = ARENA_LF[s.arenaId].cache.ambush[0].kind;
      if (hero === 'kai') add(base, Math.round(3 * partyK(s)));
      else if (hero === 'ren' || hero === 'astra') add(base, 2);
      else if (hero === 'sora') add(base, Math.round(3 * partyK(s)));
      else if (hero === 'vex') {
        const k = ARENA_LF[s.arenaId].elite.kinds[0],
          p = { x: ev.x, y: ev.y };
        if (room(s, 1)) {
          const e = mob(s, k, p.x, p.y, 1.7 * (s.party ? 1.4 : 1), { lfEcho: 1, lfWard: 1 });
          ev.ids.unshift(e.id);
          ev.hpMax = e.maxHp;
          ev.hp = e.hp;
          a[3] = 0;
          a[4] = s.time + E.vex.every;
        }
      } else {
        a[3] = 0;
        a[7] = 0;
        a[4] = s.time + 1;
      } // a hero registered later: its own trial below (Astra: anchor three gravity nodes)
      say(s, 'echo', `${BLESSINGS[hero].place.toUpperCase()}`, BLESSINGS[hero].trial);
    }
    return;
  }
  if (ev.st !== 'active') return;
  const inside = near(fs, ev.x, ev.y, ev.r + 40);
  for (const f of inside) a[10 + f.slot] += dt;
  a[1] = inside.length ? 0 : a[1] + dt;
  if (a[1] >= E.leave) return fail('You left the sigil');
  if (s.time >= ev.ex) return fail('The trial ran out of time');
  const t = s.time - a[2],
    win = () => {
      const note = payEcho(s, ev);
      settle(s, ev, 'won', note);
      say(s, 'echo', `${BLESSINGS[hero].name.toUpperCase()}`, `${BLESSINGS[hero].boon} · ${BLESSINGS[hero].dur} s`);
    };
  if (hero === 'kai') {
    ev.p = Math.min(1, t / E.kai.dur);
    if (s.time >= a[4] && a[3] < E.kai.waves) {
      a[3]++;
      a[4] = s.time + E.kai.every;
      for (let i = 0; i < E.kai.per; i++) {
        const p = echoPoint(s, lf, ev, undefined, 0.8);
        haz(s, ev, { shape: 'circle', x: p.x, y: p.y, r: E.kai.r, delay: E.kai.delay, damage: E.kai.dmg, tag: 'lf_ember' });
      }
    }
    if (t >= E.kai.dur && inside.length) win();
  } else if (hero === 'ren') {
    if (a[7] <= 0 && a[8] < E.ren.orbs && s.time >= a[4]) {
      const p = echoPoint(s, lf, ev, a[8] > 0 ? { x: a[5], y: a[6] } : undefined, 0.78);
      a[5] = p.x;
      a[6] = p.y;
      a[7] = s.time + E.ren.orbT;
      for (let i = 0; i < E.ren.trap; i++) {
        const th = (i / E.ren.trap) * TAU + 0.9;
        haz(s, ev, {
          shape: 'circle',
          x: p.x + Math.cos(th) * 78,
          y: p.y + Math.sin(th) * 78,
          r: E.ren.r,
          delay: E.ren.delay + i * 0.5,
          damage: E.ren.dmg,
          tag: 'lf_trap',
        });
      }
    }
    if (a[7] > 0) {
      ev.p = a[8] / E.ren.orbs;
      if (near(fs, a[5], a[6], E.ren.touch).length) {
        a[8]++;
        a[7] = 0;
        a[4] = s.time + 0.8;
        ev.p = a[8] / E.ren.orbs;
        if (a[8] >= E.ren.orbs) return win();
      } else if (s.time >= a[7]) return fail('The spirit light faded');
    }
  } else if (hero === 'sora') {
    const S = E.sora,
      per = S.lanes * S.stagger + S.delay + 0.7;
    if (a[3] < S.cycles && s.time >= a[4]) {
      a[3]++;
      a[4] = s.time + per;
      for (let i = 0; i < S.lanes; i++) {
        const h = i % 2 === 0,
          off = (i < 2 ? -1 : 1) * (60 + 55 * (i % 3)) * (a[3] % 2 ? 1 : -1);
        haz(s, ev, {
          shape: 'rect',
          x: h ? ev.x : ev.x + off,
          y: h ? ev.y + off : ev.y,
          r: 0,
          w: h ? ev.r * 2 : S.w,
          h: h ? S.w : ev.r * 2,
          delay: S.delay + i * S.stagger,
          damage: S.dmg,
          tag: 'lf_lane',
          active: 0.5,
        });
      }
    }
    ev.p = Math.min(1, t / (S.cycles * per + S.apexT));
    if (a[3] >= S.cycles && a[9] === 0 && s.time >= a[4] - 0.2) {
      const p = echoPoint(s, lf, ev, undefined, 0.85);
      a[5] = p.x;
      a[6] = p.y;
      a[7] = s.time + S.apexT;
      a[9] = 1;
      say(s, 'echo', 'THE APEX OPENS', 'Reach the marker');
    }
    if (a[9] === 1) {
      if (near(fs, a[5], a[6], S.touch).length) return win();
      if (s.time >= a[7]) return fail('The updraft closed');
    }
  } else if (hero === 'astra') {
    const G = E.astra; // Anchor the Seam: three gravity nodes appear one at a time; stand in each long enough to anchor it while mass rings close in around it
    if (a[7] <= 0 && a[3] < G.nodes && s.time >= a[4]) {
      const p = echoPoint(s, lf, ev, a[3] > 0 ? { x: a[5], y: a[6] } : undefined, 0.78);
      a[5] = p.x;
      a[6] = p.y;
      a[7] = s.time + G.nodeT;
      a[8] = 0;
      for (let i = 0; i < G.ring; i++) {
        const th = (i / G.ring) * TAU + 0.6;
        haz(s, ev, {
          shape: 'circle',
          x: p.x + Math.cos(th) * 84,
          y: p.y + Math.sin(th) * 84,
          r: G.r,
          delay: G.delay + i * 0.5,
          damage: G.dmg,
          tag: 'lf_ember',
        });
      }
    }
    if (a[7] > 0) {
      ev.p = (a[3] + Math.min(1, a[8] / G.hold)) / G.nodes;
      if (near(fs, a[5], a[6], G.touch).length) {
        a[8] += dt;
        if (a[8] >= G.hold) {
          a[3]++;
          a[7] = 0;
          a[4] = s.time + 0.8;
          ev.p = a[3] / G.nodes;
          if (a[3] >= G.nodes) return win();
        }
      } else a[8] = Math.max(0, a[8] - dt * 2);
      if (a[7] > 0 && s.time >= a[7]) return fail('The gravity node collapsed');
    }
  } else {
    const W = eliteEnemy(s, ev);
    ev.p = W ? 1 - W.hp / W.maxHp : 1;
    if (W) {
      ev.hp = W.hp;
      ev.hpMax = W.maxHp;
    }
    if (!W || W.hp <= 0) return win();
    if (s.time >= a[4]) {
      a[4] = s.time + E.vex.every;
      haz(s, ev, {
        shape: 'circle',
        x: W.x,
        y: W.y + groundDy(W.radius),
        r: E.vex.r,
        delay: E.vex.delay,
        damage: E.vex.dmg,
        tag: 'lf_oath',
      });
    }
  }
}
/* ------------------------------------------------------------------ tick */
export const STEP: Record<LfKind, (s: GameState, ev: LfEvent, fs: Fx[], dt: number) => void> = {
  rift: stepRift,
  shrine: stepShrine,
  cache: stepCache,
  elite: stepElite,
  relay: stepRelay,
  echo: stepEcho,
};
