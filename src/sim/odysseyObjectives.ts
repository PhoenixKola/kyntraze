/** What a stage asks of the party while it is being played. */
import type { Fighter, GameState, Enemy } from './GameState';
import { type MobKind, ENEMIES } from '../content/enemies';
import { od$, fighters, open, pickPoints, say, TOUCH, stageRng, openNear, grantPick, healAll, cur, inSlot } from './odysseyStage';
import type { Rng } from '../core/random';
import { addEnemy, addPickup } from './EntityRegistry';
import { spawnEnemy } from './EnemyDirector';
import { REALM, SIDES, journeyOffersRival } from '../odyssey/data';
import { bossAlive, spawnBoss } from './BossAiSystem';

export const near = (fs: { p: Fighter }[], x: number, y: number, r: number) => fs.some(f => (f.p.x - x) ** 2 + (f.p.y - y) ** 2 <= r * r);
/* ------------------------------------------------------------------ objectives */
export const hpFor = (s: GameState, kind: MobKind) => {
  const d = ENEMIES[kind],
    od = od$(s),
    pt = s.time - od.stageStart + od.bias;
  return (d.hp + Math.floor(pt / 60) * d.hpPerMinute) * s.run.enemyHpMult * od.node.foeHpMul * od.pact;
};
export function spawnNamed(s: GameState, rng: Rng, kind: string, stepId: string, hpMul = 1): Enemy | null {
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
    const th = rng.range(0, Math.PI * 2),
      r = rng.range(470, 640),
      e = tryAt(c.x + Math.cos(th) * r, c.y + Math.sin(th) * r);
    if (e) return e;
  }
  const alt = pickPoints(rng, 1, { sep: 100, clear: def.radius + 8, avoid: [{ x: c.x, y: c.y, r: 360 }], margin: 140 })[0];
  return alt ? tryAt(alt.x, alt.y) : null;
}
export const stillAlive = (s: GameState, ids: number[]) => s.enemies.some(e => ids.includes(e.id) && e.hp > 0);
export function pulse(s: GameState, rng: Rng, n: number) {
  for (let i = 0; i < n; i++) if (s.enemies.length < 90) spawnEnemy(s, rng);
}
export function updateObjective(s: GameState, dt: number, rng: Rng) {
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
export function placeGate(s: GameState) {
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
export function callBreach(s: GameState, rng: Rng, refill = false) {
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
export function updateSide(s: GameState, rng: Rng) {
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
export function updateFragment(s: GameState, dt: number) {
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
export function updateOdyssey(s: GameState, dt: number, rng: Rng) {
  const od = s.odyssey;
  if (!od || s.phase !== 'running') return;
  if (od.stage === 'combat') {
    od.combat += dt;
    od.totalCombat += dt;
    updateObjective(s, dt, rng);
    updateSide(s, rng);
    updateFragment(s, dt);
  } else if (od.stage === 'clear_pending') {
    const settled = s.bossReward === 0 && !s.party?.queue.length && !s.b22.relicWanted && !s.b22.relicOffer;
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
export function magnet(s: GameState, dt: number) {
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
export function castBusy(s: GameState): boolean {
  let busy = false;
  const chk = () => {
    if (s.cast || s.hx.act || s.b22.ult.act || s.player.dashRemaining > 0) busy = true;
  };
  if (!s.party) chk();
  else for (let i = 0; i < s.party.slots.length; i++) inSlot(s, i, chk);
  return busy;
}
