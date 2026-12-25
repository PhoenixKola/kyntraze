import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { ARENAS, ARENA_IDS, ODYSSEY_ARENAS, obstaclesOf, type ArenaId, type Obstacle } from '../../content/arenas';
import { ENEMIES, RANGED_BAND, type MobKind } from '../../content/enemies';
import { blocked, setActiveArena, slideMove } from '../../sim/CollisionSystem';
import { moveEnemies } from '../../sim/EnemyAiSystem';
import { steerAround } from '../../sim/Navigation';
import { addEnemy } from '../../sim/EntityRegistry';
import { newKit } from '../../sim/KaiKit';
import { NO_CONFIG } from '../../sim/RunConfig';
import { slotPlayer } from '../../sim/CoopSystem';
import type { Enemy, GameState, InputState } from '../../sim/GameState';

/* Target Pass A6: ordinary foes walk around solid props instead of pinning on them. Reproduced first (seeded probe: 631 of 909 prop/side/kind
   placements never reached the target), fixed by a cached clearance grid + cost field used only while a foe's own heading is walled off. */
const DT = 1 / 60;
const idle: InputState = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
const ARENAS_ALL: ArenaId[] = [...ARENA_IDS, ...ODYSSEY_ARENAS];
const SIDES = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [0.3, 1],
  [1, 0.3],
] as const;
const lineClear = (x: number, y: number, tx: number, ty: number) => {
  for (let k = 1; k < 60; k++) if (blocked(x + ((tx - x) * k) / 60, y + ((ty - y) * k) / 60, 3)) return false;
  return true;
};

function world(arena: ArenaId, seed = 3) {
  const sim = new Simulation(seed, arena, true),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  s.player.attackClock = 1e9;
  s.player.hp = s.player.maxHp = 1e9;
  s.player.nextXp = 1e9;
  s.enemies.length = 0;
  return { sim, s };
}
const foe = (s: GameState, kind: MobKind, x: number, y: number, attackCd = 1e9): Enemy => {
  const d = ENEMIES[kind];
  return addEnemy(s, {
    kind,
    x,
    y,
    hp: 1e7,
    maxHp: 1e7,
    radius: d.radius,
    speed: d.moveSpeed,
    damage: 0,
    touchCooldown: 0,
    attackCd,
    aimX: 1,
    aimY: 0,
  });
};
/** Steps with the player pinned at (px,py); checks every tick that each live foe stands legally and never moves faster than its own walk. */
function drive(sim: Simulation, s: GameState, ticks: number, px: number, py: number, each?: (t: number) => void, speedCheck = true) {
  for (let t = 0; t < ticks; t++) {
    const before = s.enemies.map(e => ({ e, x: e.x, y: e.y }));
    s.player.x = px;
    s.player.y = py;
    sim.step(DT, idle);
    for (const b of before) {
      if (b.e.hp <= 0) continue;
      expect(blocked(b.e.x, b.e.y, b.e.radius), `${b.e.kind} inside a prop at t${t}`).toBe(false);
      // a flanker's authored weave is longer than its walk (up to |1 + 0.8i|); routing itself only ever uses a unit heading
      if (speedCheck && b.e.mode === 'move')
        expect(Math.hypot(b.e.x - b.x, b.e.y - b.y)).toBeLessThanOrEqual(
          b.e.speed * DT * (b.e.kind === 'flanker' ? 1.29 : 1) * 1.0001 + 1e-6,
        );
    }
    each?.(t);
  }
}
const across = (o: Obstacle, sx: number, sy: number, r: number) => {
  const cx = o.x + o.w / 2,
    cy = o.y + o.h / 2;
  return {
    ex: cx - sx * (o.w / 2 + r + 30),
    ey: cy - sy * (o.h / 2 + r + 30),
    px: cx + sx * (o.w / 2 + 140),
    py: cy + sy * (o.h / 2 + 140),
  };
};

describe('Target A6: ordinary foes route around solid props', () => {
  it('reproduction: a pursuer directly behind the Gloam generator reaches the player instead of pinning on the prop face', () => {
    const { sim, s } = world('gloam'),
      g = obstaclesOf(ARENAS.gloam.solids)[0],
      { ex, ey, px, py } = across(g, 0, 1, ENEMIES.pursuer.radius);
    const e = foe(s, 'pursuer', ex, ey);
    let reached = -1;
    drive(sim, s, 600, px, py, t => {
      if (reached < 0 && Math.hypot(e.x - px, e.y - py) < 90) reached = t;
    });
    expect(reached).toBeGreaterThan(0);
    expect(reached).toBeLessThan(360);
  });

  // one case per arena: a single 40 s synchronous test starved the worker's progress RPC under a loaded parallel run
  let cases = 0;
  it.each(ARENAS_ALL)(
    'every melee/shield foe reaches its target around every prop of %s, from every side',
    arena => {
      for (const kind of ['pursuer', 'bruiser', 'flanker', 'aegis', 'citadel_bulwark', 'phase_harrier'] as MobKind[])
        obstaclesOf(ARENAS[arena].solids).forEach(o => {
          for (const [sx, sy] of SIDES) {
            const { sim, s } = world(arena),
              r = ENEMIES[kind].radius,
              { ex, ey, px, py } = across(o, sx, sy, r);
            if (blocked(ex, ey, r) || blocked(px, py, 20)) continue;
            const e = foe(s, kind, ex, ey);
            let best = 1e9;
            cases++;
            drive(sim, s, 600, px, py, () => {
              best = Math.min(best, Math.hypot(e.x - px, e.y - py));
            });
            expect(best, `${arena} ${kind} around ${o.x},${o.y} from ${sx},${sy}`).toBeLessThan(kind === 'phase_harrier' ? 250 : 120); // the harrier slows to a creep inside 240 px by design
          }
        });
    },
    60000,
  );
  it('the melee routing sweep covered every shipped placement', () => expect(cases).toBeGreaterThan(800));

  it.each(ARENAS_ALL)(
    'bolt casters walk to a clear line of fire inside their range on %s; ranged realm foes reach their range',
    arena => {
      for (const kind of ['ranged', 'cantor', 'sky_lancer', 'halo_scribe', 'singularity_husk', 'rift_mimic'] as MobKind[])
        obstaclesOf(ARENAS[arena].solids).forEach(o => {
          for (const [sx, sy] of SIDES) {
            const { sim, s } = world(arena),
              d = ENEMIES[kind],
              { ex, ey, px, py } = across(o, sx, sy, d.radius);
            if (blocked(ex, ey, d.radius) || blocked(px, py, 20)) continue;
            const e = foe(s, kind, ex, ey);
            let ok = false;
            drive(sim, s, 600, px, py, () => {
              const dist = Math.hypot(e.x - px, e.y - py);
              if (dist <= d.attack.range && (d.attack.kind !== 'shot' || lineClear(e.x, e.y, px, py))) ok = true;
            });
            expect(ok, `${arena} ${kind} around ${o.x},${o.y} from ${sx},${sy}`).toBe(true);
          }
        });
    },
    60000,
  );

  it('a long wall (the Gloam freight pod, 180 px) is walked around by the shorter end', () => {
    const { sim, s } = world('gloam'),
      pod = obstaclesOf(ARENAS.gloam.solids)[1],
      cy = pod.y + pod.h / 2;
    const e = foe(s, 'pursuer', pod.x - 40, cy - 30),
      px = pod.x + pod.w + 140,
      py = cy - 30;
    let reached = -1,
      maxY = 0;
    drive(sim, s, 900, px, py, t => {
      maxY = Math.max(maxY, e.y);
      if (reached < 0 && Math.hypot(e.x - px, e.y - py) < 90) reached = t;
    });
    expect(reached).toBeGreaterThan(0);
    expect(maxY).toBeLessThan(cy + 20); // it took the top end, which is shorter from above the middle
  });

  it('an unreachable target (hovering over a prop) draws a foe to the nearest open ground, where it waits without jitter', () => {
    setActiveArena('ashen');
    const col = obstaclesOf(ARENAS.ashen.solids)[4],
      tp = { x: col.x + col.w / 2, y: col.y + col.h / 2 },
      r = ENEMIES.pursuer.radius,
      speed = ENEMIES.pursuer.moveSpeed;
    const e = { id: 4, x: tp.x + 30, y: col.y - 220, radius: r } as Enemy;
    const tail: number[] = [];
    for (let t = 0; t < 600; t++) {
      const d = Math.hypot(tp.x - e.x, tp.y - e.y),
        v = { x: (tp.x - e.x) / d, y: (tp.y - e.y) / d },
        h = steerAround(e, tp, v.x, v.y, v, speed * DT, DT) ?? v;
      slideMove(e, h.x * speed, h.y * speed, DT);
      expect(blocked(e.x, e.y, r)).toBe(false);
      if (t >= 480) tail.push(e.x, e.y);
    }
    expect(Math.hypot(e.x - tp.x, e.y - tp.y)).toBeLessThan(110);
    let path = 0;
    for (let i = 2; i < tail.length; i += 2) path += Math.hypot(tail[i] - tail[i - 2], tail[i + 1] - tail[i - 1]);
    expect(path).toBeLessThan(6);
  });

  it('a caster backed against the arena edge slides along it instead of freezing, and keeps its band', () => {
    const { sim, s } = world('gloam'),
      r = ENEMIES.ranged.radius,
      inset = ARENAS.gloam.inset,
      ey = 900,
      ex = inset + r + 1;
    const e = foe(s, 'ranged', ex, ey);
    let path = 0,
      lx = e.x,
      ly = e.y;
    drive(sim, s, 240, ex + 120, ey, () => {
      path += Math.hypot(e.x - lx, e.y - ly);
      lx = e.x;
      ly = e.y;
    });
    expect(path).toBeGreaterThan(60);
    expect(Math.hypot(e.x - (ex + 120), e.y - ey)).toBeGreaterThan(RANGED_BAND.near - 100);
  });

  it('a co-op target switch re-routes to the new nearest fighter', () => {
    const sim = new Simulation(8, 'gloam', false, false, { ...NO_CONFIG, hero: 'kai' }),
      s = sim.state;
    s.spawnTimer = 1e9;
    s.nextFlanker = 1e9;
    s.player.attackClock = 1e9;
    s.player.hp = s.player.maxHp = 1e9;
    s.player.nextXp = 1e9;
    s.encounter.forced = true;
    s.enemies.length = 0;
    sim.joinPartner({ ...NO_CONFIG, hero: 'ren' });
    const g = obstaclesOf(ARENAS.gloam.solids)[0],
      p0 = s.player,
      p1 = slotPlayer(s, 1);
    p1.hp = p1.maxHp = 1e9;
    p1.attackClock = 1e9;
    p1.nextXp = 1e9;
    const e = foe(s, 'pursuer', g.x + g.w / 2, g.y - 40);
    let near0 = false,
      near1 = false;
    for (let t = 0; t < 1200; t++) {
      if (t < 600) {
        p0.x = g.x + g.w / 2;
        p0.y = g.y + g.h + 120;
        p1.x = 300;
        p1.y = 300;
      } else {
        p0.x = 1900;
        p0.y = 1300;
        p1.x = g.x + g.w + 140;
        p1.y = g.y - 160;
      }
      sim.step(DT, idle, idle);
      expect(blocked(e.x, e.y, e.radius)).toBe(false);
      if (t < 600 && Math.hypot(e.x - p0.x, e.y - p0.y) < 90) near0 = true;
      if (t >= 600 && Math.hypot(e.x - p1.x, e.y - p1.y) < 90) near1 = true;
    }
    expect(near0).toBe(true);
    expect(near1).toBe(true);
  });

  it("Kai's Silver Echo, held behind a prop, is chased around it like the player (decoy targeting through moveEnemies)", () => {
    const { s } = world('gloam'),
      g = obstaclesOf(ARENAS.gloam.solids)[0],
      cx = g.x + g.w / 2;
    const e = foe(s, 'pursuer', cx, g.y - 40),
      clone = {
        id: 7,
        x: cx,
        y: g.y + g.h + 60,
        hp: 1e9,
        maxHp: 1e9,
        life: 1e9,
        maxLife: 1e9,
        atk: 1e9,
        dmg: 0,
        face: 'right',
        moving: false,
        hitCd: {},
        flash: 0,
        swing: 0,
        radius: 18,
      };
    s.hx.kk = { ...newKit(), clone: clone as never };
    s.player.x = 1900;
    s.player.y = 1300;
    setActiveArena('gloam');
    let reached = false;
    for (let t = 0; t < 600 && !reached; t++) {
      moveEnemies(s, DT);
      expect(blocked(e.x, e.y, e.radius)).toBe(false);
      if (Math.hypot(e.x - clone.x, e.y - clone.y) < 80) reached = true;
    }
    expect(reached).toBe(true);
  });

  it('a crowd behind a prop stays legal and most of it arrives; separation never pushes a foe into the prop', () => {
    const { sim, s } = world('gloam'),
      g = obstaclesOf(ARENAS.gloam.solids)[0],
      cx = g.x + g.w / 2,
      px = cx,
      py = g.y + g.h + 160;
    for (let i = 0; i < 16; i++) foe(s, i % 3 === 0 ? 'bruiser' : 'pursuer', cx - 120 + (i % 8) * 34, g.y - 40 - Math.floor(i / 8) * 40);
    drive(sim, s, 900, px, py, undefined, false);
    expect(s.enemies.filter(e => Math.hypot(e.x - px, e.y - py) < 200).length).toBeGreaterThanOrEqual(13);
  });

  it('is deterministic: the same seed gives the same paths, also when two rooms in different arenas step interleaved', () => {
    const trace = (arena: ArenaId) => {
      const { sim, s } = world(arena),
        o = obstaclesOf(ARENAS[arena].solids)[2],
        { ex, ey, px, py } = across(o, 0, 1, 20),
        out: number[] = [];
      foe(s, 'pursuer', ex, ey);
      foe(s, 'flanker', ex + 40, ey - 10);
      foe(s, 'ranged', ex - 60, ey - 30, 2);
      return () => {
        s.player.x = px;
        s.player.y = py;
        sim.step(DT, idle);
        for (const e of s.enemies) out.push(e.x, e.y);
        return out;
      };
    };
    const alone = (a: ArenaId) => {
      const st = trace(a);
      let r: number[] = [];
      for (let t = 0; t < 600; t++) r = st();
      return r;
    };
    const g1 = alone('gloam'),
      a1 = alone('ashen');
    expect(alone('gloam')).toEqual(g1);
    const sg = trace('gloam'),
      sa = trace('ashen');
    let rg: number[] = [],
      ra: number[] = [];
    for (let t = 0; t < 600; t++) {
      rg = sg();
      ra = sa();
    }
    expect(rg).toEqual(g1);
    expect(ra).toEqual(a1);
  });

  it('bosses and the realm sigil keep their authored movement (no routing state is ever attached)', () => {
    const { sim, s } = world('gloam');
    const e = foe(s, 'halo_sigil', 900, 900);
    drive(sim, s, 120, 1100, 900);
    expect(e.navT).toBeUndefined();
  });
});
