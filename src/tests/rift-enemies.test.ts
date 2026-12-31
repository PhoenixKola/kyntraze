import { describe, expect, it } from 'vitest';
import { ENEMIES, groundDy, type MobKind } from '../content/enemies';
import { RIFT_ENEMIES, RIFT_KINDS, RIFT_RULES, riftCast } from '../content/riftEnemies';
import { REALM_TABLE, endlessKinds } from '../b22/realms';
import { REALM } from '../odyssey/data';
import { ARENA_LF } from '../b31/fractures';
import { addEnemy } from '../sim/EntityRegistry';
import { damageEnemy } from '../sim/CombatSystem';
import type { Enemy, GameState } from '../sim/GameState';
import { quiet, run, DT, idle } from './b22util';

const mob = (s: GameState, kind: MobKind, x: number, y: number, hp = ENEMIES[kind].hp): Enemy => {
  const d = ENEMIES[kind];
  return addEnemy(s, {
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    radius: d.radius,
    speed: d.moveSpeed,
    damage: d.damage,
    touchCooldown: 0,
    attackCd: 0,
    aimX: -1,
    aimY: 0,
  });
};
const setup = () => {
  const q = quiet({ arena: 'aetherfall', hp: 1000 });
  q.s.player.x = 1100;
  q.s.player.y = 800;
  return q;
};
const until = (sim: { step(dt: number, i: typeof idle): void }, seconds: number, ok: () => boolean) => {
  for (let i = 0; i < seconds * 60; i++) {
    if (ok()) return true;
    sim.step(DT, idle);
  }
  return ok();
};

describe('Rift host: where it lives', () => {
  it('three of the six join a Classic run, always the same three for the same seed, and every kind gets its turn', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      const cast = riftCast(seed);
      expect(new Set(cast).size).toBe(3);
      expect(riftCast(seed)).toEqual(cast);
      expect(cast).not.toContain('shardling');
      cast.forEach(k => seen.add(k));
    }
    expect(seen.size).toBe(6);
  });
  it('every kind also waits in the realms, in Endless and in the breaches or living events', () => {
    const grown = RIFT_KINDS.filter(k => k !== 'shardling'),
      realms = new Set(Object.values(REALM_TABLE).flatMap(t => t!.map(r => r.kind))),
      endless = new Set(endlessKinds(9).map(r => r.kind)),
      events = new Set([
        ...Object.values(REALM).flatMap(r => r.breach.map(b => b.kind)),
        ...Object.values(ARENA_LF).flatMap(a => [...a.rift.group, ...a.cache.ambush].map(g => g.kind)),
      ]);
    for (const k of grown) for (const place of [realms, endless, events]) expect(place.has(k), k).toBe(true);
    for (const k of RIFT_KINDS) expect(ENEMIES[k]).toBe(RIFT_ENEMIES[k]);
  });
});

describe('Cinder Mortar', () => {
  it('shows every landing circle before it hurts, leaves fire, and cannot fire at someone beside it', () => {
    const { sim, s } = setup();
    mob(s, 'cinder_mortar', 1450, 800);
    expect(until(sim, 6, () => s.hazards.some(h => h.tag === 'mortar_shell'))).toBe(true);
    const h = s.hazards.find(q => q.tag === 'mortar_shell')!;
    expect(h.delay).toBeGreaterThan(0.7);
    expect(s.player.hp).toBe(1000);
    expect(until(sim, 3, () => s.hazards.some(q => q.tag === 'mortar_fire' && q.fired))).toBe(true);
    const close = setup();
    mob(close.s, 'cinder_mortar', 1100 + 60, 800);
    close.s.enemies[0].speed = 0;
    for (let i = 0; i < 240; i++) {
      close.sim.step(DT, idle);
      expect(close.s.hazards.some(q => q.tag === 'mortar_shell')).toBe(false);
    }
  });
});

describe('Chain Warden', () => {
  const hooked = () => {
    const q = setup(),
      e = mob(q.s, 'chain_warden', 1350, 800, 4000);
    expect(until(q.sim, 5, () => (e.ex?.teth ?? 0) > 0)).toBe(true);
    return { ...q, e };
  };
  it('reels a caught hero in and then swings', () => {
    const { sim, s, e } = hooked(),
      x0 = s.player.x;
    run(sim, 0.6);
    expect(s.player.x).toBeGreaterThan(x0 + 40);
    expect(until(sim, 4, () => s.hazards.some(h => h.tag === 'chain_slam'))).toBe(true);
    expect(e.ex!.teth).toBe(0);
  });
  it('a hard hit breaks the chain and leaves the warden open', () => {
    const { sim, s, e } = hooked();
    damageEnemy(s, e, 4000 * 0.17);
    run(sim, 0.1);
    expect(e.ex!.teth).toBe(0);
    expect(e.mode).toBe('recover');
    expect(s.enemyEvents.some(v => v.tag === 'chain_snap')).toBe(true);
  });
});

describe('Shard Brood', () => {
  it('breaks into three young that cannot be hit in the moment they hatch, and they do not hatch again', () => {
    const { sim, s } = setup();
    damageEnemy(s, mob(s, 'shard_brood', 1400, 800), 1e6);
    const young = s.enemies.filter(e => e.kind === 'shardling');
    expect(young).toHaveLength(RIFT_RULES.brood.young);
    damageEnemy(s, young[0], 1e6);
    expect(young[0].hp).toBeGreaterThan(0);
    run(sim, RIFT_RULES.brood.safe + 0.1);
    damageEnemy(s, young[0], 1e6);
    expect(young[0].hp).toBe(0);
    expect(s.enemies.filter(e => e.kind === 'shardling' && e.hp > 0)).toHaveLength(2);
  });
});

describe('Rift Burrower', () => {
  it('cannot be reached underground, marks the spot before it bursts out, and takes more on its back', () => {
    const { sim, s } = setup(),
      e = mob(s, 'rift_burrower', 1400, 800, 1000);
    expect(until(sim, 4, () => !!e.ex?.under)).toBe(true);
    expect(damageEnemy(s, e, 500)).toBe(false);
    expect(e.hp).toBe(1000);
    expect(until(sim, 4, () => s.hazards.some(h => h.tag === 'burrow_erupt'))).toBe(true);
    expect(s.hazards.find(h => h.tag === 'burrow_erupt')!.delay).toBeGreaterThan(0.5);
    expect(until(sim, 3, () => e.mode === 'recover')).toBe(true);
    const before = e.hp;
    damageEnemy(s, e, 100);
    expect(before - e.hp).toBeCloseTo(100 * RIFT_RULES.burrow.stunned, 3);
  });
});

describe('Pulse Mender', () => {
  it('heals a wounded ally and stops at the first hit', () => {
    const { sim, s } = setup(),
      hurt = mob(s, 'bruiser', 1500, 900, 400),
      e = mob(s, 'pulse_mender', 1500, 760, 400);
    hurt.hp = 100;
    hurt.speed = 0;
    hurt.attackCd = 99;
    expect(until(sim, 4, () => e.mode === 'strike')).toBe(true);
    const h0 = hurt.hp;
    run(sim, 0.5);
    expect(hurt.hp).toBeGreaterThan(h0 + 4);
    damageEnemy(s, e, 5);
    run(sim, 0.05);
    expect(e.mode).toBe('recover');
    const h1 = hurt.hp;
    run(sim, 0.5);
    expect(hurt.hp).toBeLessThanOrEqual(h1);
  });
});

describe('Null Herald', () => {
  it('its dome blunts hits from outside and not from inside, and the mark wears off with it', () => {
    const { sim, s } = setup(),
      e = mob(s, 'null_herald', 1400, 800, 5000);
    expect(until(sim, 5, () => (e.ex?.dome ?? 0) > 0)).toBe(true);
    run(sim, 0.1);
    let before = e.hp;
    damageEnemy(s, e, 100);
    expect(before - e.hp).toBeCloseTo(100 * RIFT_RULES.dome.outside, 3);
    s.player.x = e.x + 60;
    s.player.y = e.y + groundDy(e.radius);
    before = e.hp;
    damageEnemy(s, e, 100);
    expect(before - e.hp).toBeCloseTo(100, 3);
    s.player.x = 1000;
    expect(until(sim, 8, () => !((e.ex?.dome ?? 0) > 0))).toBe(true);
    run(sim, 0.3);
    before = e.hp;
    damageEnemy(s, e, 100);
    expect(before - e.hp).toBeCloseTo(100, 3);
  });
});
