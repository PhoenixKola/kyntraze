import { describe, expect, it } from 'vitest';
import { techView } from '../bridge/techView';
import { TECH } from '../content/techniques';
import { UPGRADES, type UpgradeId } from '../content/upgrades';
import { damageEnemy, damagePlayer } from '../sim/CombatSystem';
import type { Enemy, EnemyShot, InputState } from '../sim/GameState';
import { NO_CONFIG, type RunConfig } from '../sim/RunConfig';
import { Simulation } from '../sim/Simulation';
import { createOffer } from '../sim/UpgradeSystem';

const DT = 1 / 60;
const idle = (o: Partial<InputState> = {}): InputState => ({
  x: 0,
  y: 0,
  dash: false,
  q: false,
  f: false,
  beam: false,
  sphere: false,
  ...o,
});
const HEROES = ['kai', 'ren', 'sora', 'vex', 'astra'] as const;
type Hero = (typeof HEROES)[number];
const foe = (id: number, x: number, y: number, hp = 9000): Enemy => ({
  id,
  x,
  y,
  kind: 'pursuer',
  hp,
  maxHp: hp,
  radius: 17,
  speed: 0,
  damage: 0,
  touchCooldown: 0,
  mode: 'move',
  modeT: 0,
  attackCd: 99,
  aimX: 1,
  aimY: 0,
  stagger: 0,
  spawnedAt: 0,
});
function setup(cards: Partial<Record<UpgradeId, number>>, hero: Hero = 'kai') {
  const sim = new Simulation(5, 'gloam', false, false, { ...NO_CONFIG, hero } as RunConfig),
    s = sim.state;
  s.spawnTimer = s.nextFlanker = 1e9;
  s.encounter.forced = true;
  Object.assign(s.player, { x: 1100, y: 800, attackClock: 1e9, aimX: 1, aimY: 0, nextXp: 1e9 });
  s.enemies = [];
  for (const u of UPGRADES)
    for (let i = 0; i < (cards[u.id] ?? 0); i++) {
      u.apply(s);
      s.upgradeStacks[u.id] = i + 1;
    }
  return { sim, s, run: (sec: number, i = idle()) => Array.from({ length: Math.round(sec / DT) }, () => sim.step(DT, i)) };
}
const lost = (e: Enemy) => e.maxHp - e.hp;
const said = (s: Simulation['state'], kind: string) => s.abilityEvents.filter(e => e.kind === kind);

describe('technique cards', () => {
  it('SLIPCUT: the dash cuts each foe on its line once, for every hero, and nobody beside it', () => {
    for (const hero of HEROES) {
      const { sim, s, run } = setup({ slipcut: 1 }, hero),
        on = foe(1, 1180, 800),
        off = foe(2, 1180, 980);
      s.enemies = [on, off];
      sim.step(DT, idle({ x: 1, dash: true }));
      run(0.3, idle({ x: 1 }));
      expect(lost(on), hero).toBeCloseTo(s.player.attackDamage * 0.8, 3);
      expect(lost(off), hero).toBe(0);
    }
  });
  it('FOLLOW THROUGH: the first swing after a dash is stronger, the next is not', () => {
    const { sim, s, run } = setup({ followup: 2 }),
      a = foe(1, 1100, 700);
    sim.step(DT, idle({ x: 1, dash: true }));
    run(0.3);
    damageEnemy(s, a, 10, { kill: 'auto' });
    expect(lost(a)).toBeCloseTo(24, 5);
    run(0.3);
    const before = a.hp;
    damageEnemy(s, a, 10, { kill: 'auto' });
    expect(before - a.hp).toBeCloseTo(10, 5);
  });
  it('READ THE BLOW: dashing through an attack returns the dash and speeds up the abilities; body contact does not count', () => {
    const { sim, s } = setup({ readblow: 1 }),
      p = s.player;
    sim.step(DT, idle({ x: 1, dash: true }));
    p.qCooldown = p.beamCooldown = 5;
    damagePlayer(s, 10, 'contact');
    expect(p.dashUsed).toBe(1);
    damagePlayer(s, 10, 'slam');
    expect(p.dashUsed).toBe(0);
    expect(p.dashCooldown).toBe(0);
    expect(p.qCooldown).toBe(4);
    expect(p.beamCooldown).toBe(4);
    damagePlayer(s, 10, 'slam');
    expect(p.qCooldown).toBe(4);
  });
  it('LAST WORD: finishes a weakened foe, never a boss', () => {
    const { sim, s } = setup({ lastword: 1 }),
      weak = foe(1, 1300, 800, 100),
      boss = { ...foe(2, 1500, 800, 1000), kind: 'warden' as const };
    s.enemies = [weak, boss];
    damageEnemy(s, weak, 80);
    expect(weak.hp).toBeCloseTo(20, 5);
    damageEnemy(s, weak, 9);
    expect(weak.hp).toBe(0);
    boss.hp = 60;
    damageEnemy(s, boss, 1);
    expect(boss.hp).toBeGreaterThan(0);
    sim.step(DT, idle());
    expect(said(s, 'tech:finish')).toHaveLength(1);
  });
  it('CHAIN OF STARS: a burst sets off the next, three times at most', () => {
    const { s, run } = setup({ starchain: 3 });
    s.enemies = [0, 1, 2, 3, 4, 5].map(i => foe(i + 1, 1300 + i * 100, 800, 5));
    damageEnemy(s, s.enemies[0], 50);
    const all = [...s.enemies];
    run(1.2);
    expect(all.map(e => e.hp > 0)).toEqual([false, false, false, false, true, true]);
    expect(s.dealtBy?.tech).toBeGreaterThan(0);
  });
  it('CADENCE: different abilities build links, the same one starts over, and time ends it', () => {
    const { sim, s, run } = setup({ cadence: 1 }),
      p = s.player,
      ready = () => {
        p.qCooldown = p.beamCooldown = p.sphereCooldown = 0;
        s.cast = null;
      };
    sim.step(DT, idle({ q: true }));
    expect(s.hx.tc?.links).toBe(1);
    run(1);
    ready();
    sim.step(DT, idle({ beam: true }));
    expect(s.hx.tc?.links).toBe(2);
    const e = foe(1, 1900, 800);
    damageEnemy(s, e, 100);
    expect(lost(e)).toBeCloseTo(112, 4);
    run(2);
    ready();
    sim.step(DT, idle({ beam: true }));
    expect(s.hx.tc?.links).toBe(1);
    run(TECH.cadence.secs + 0.2);
    expect(s.hx.tc?.links).toBe(0);
  });
  it('CLOSE CALL: a shot that nearly hits pays once; a far one and a hit pay nothing', () => {
    const shot = (y: number): EnemyShot => ({ id: 1, x: 1000, y, vx: 400, vy: 0, ttl: 2, damage: 4, radius: 8 });
    const fly = (y: number) => {
      const { s, run } = setup({ closecall: 1 });
      s.enemyShots = [shot(y)];
      run(0.8);
      return { drive: s.player.drive, n: said(s, 'tech:graze').length, hurt: s.player.hp < s.player.maxHp };
    };
    const reach = 800 + new Simulation(1).state.player.radius + 8;
    expect(fly(reach + 10)).toMatchObject({ drive: 4, n: 1, hurt: false });
    expect(fly(reach + 80)).toMatchObject({ drive: 0, n: 0, hurt: false });
    expect(fly(800)).toMatchObject({ n: 0, hurt: true });
  });
  it('OPENING: more against a foe that winds up or recovers', () => {
    const { s } = setup({ opening: 2 }),
      e = foe(1, 1300, 800);
    damageEnemy(s, e, 100);
    expect(lost(e)).toBeCloseTo(100, 5);
    e.mode = 'recover';
    damageEnemy(s, e, 100);
    expect(lost(e)).toBeCloseTo(230, 5);
  });
  it('HELD BREATH: standing still arms a shockwave, walking lets it go', () => {
    const { s, run } = setup({ heldbreath: 1 }),
      a = foe(1, 1300, 800),
      b = foe(2, 1380, 800);
    s.enemies = [a, b];
    run(0.5);
    run(0.4, idle({ x: 0.01, y: 0 }));
    damageEnemy(s, a, 1, { kill: 'auto' });
    expect(lost(b)).toBe(0);
    run(TECH.breath.secs + 0.1);
    expect(techView(s).find(c => c.id === 'heldbreath')).toMatchObject({ on: true, say: 'Ready' });
    damageEnemy(s, a, 1, { kill: 'auto' });
    expect(lost(b)).toBeCloseTo(s.player.attackDamage * 1.6, 3);
  });
  it('UNTOUCHED: grows while nothing hurts the fighter and is lost on a hit', () => {
    const { s, run } = setup({ untouched: 1 });
    run(TECH.clean.secs * 2 + 0.2);
    const e = foe(1, 1900, 800);
    damageEnemy(s, e, 100);
    expect(lost(e)).toBeCloseTo(112, 4);
    s.player.invulnerable = 0;
    damagePlayer(s, 5, 'slam');
    damageEnemy(s, e, 100);
    expect(lost(e)).toBeCloseTo(212, 4);
    expect(said(s, 'tech:broken')).toHaveLength(1);
  });
  it('HARVEST PULSE: the fifteenth crystal releases the wave', () => {
    const { s, run } = setup({ harvest: 1 }),
      e = foe(1, 1180, 800);
    s.enemies = [e];
    const drop = (n: number) => {
      s.pickups = Array.from({ length: n }, (_, i) => ({ id: 100 + i, x: 1100, y: 800, xp: 0.01, age: 0, tier: 0 as const }));
      run(0.05);
    };
    drop(14);
    expect(lost(e)).toBe(0);
    drop(1);
    expect(lost(e)).toBeCloseTo(s.player.attackDamage * 1.8, 3);
    expect(e.x).toBeGreaterThan(1180);
  });
  it('LAST LIGHT: stronger and healed by kills only while badly hurt', () => {
    const { s } = setup({ lastlight: 1 }),
      e = foe(1, 1300, 800);
    damageEnemy(s, e, 100);
    expect(lost(e)).toBeCloseTo(100, 5);
    s.player.hp = s.player.maxHp * 0.3;
    damageEnemy(s, e, 100);
    expect(lost(e)).toBeCloseTo(230, 5);
    const hp = s.player.hp;
    damageEnemy(s, foe(2, 1300, 900, 5), 50);
    expect(s.player.hp).toBeCloseTo(hp + TECH.light.heal, 5);
  });
  it('a run without the cards keeps no technique state, and the group reaches the offers', () => {
    const { sim, s, run } = setup({});
    sim.step(DT, idle({ x: 1, dash: true, q: true }));
    run(1);
    expect(s.hx.tc).toBeUndefined();
    expect(techView(s)).toEqual([]);
    s.player.level = 10;
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) for (const id of createOffer(s, sim.rng)) seen.add(id);
    for (const u of UPGRADES) if (u.category === 'technique' && !u.needs) expect(seen.has(u.id), u.id).toBe(true);
  });
});
