import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import type { Enemy, InputState } from '../../sim/GameState';
import { FLY } from '../../content/kaiCombat';
import { airMode, hasAirPolicy } from '../../sim/flightPolicy';
import { arenaCollision, blocked } from '../../sim/CollisionSystem';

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
const foe = (id: number, x: number, y: number): Enemy => ({
  id,
  x,
  y,
  kind: 'pursuer',
  hp: 1e6,
  maxHp: 1e6,
  radius: 17,
  speed: 0,
  damage: 0,
  touchCooldown: 99,
  mode: 'move',
  modeT: 0,
  attackCd: 999,
  aimX: 1,
  aimY: 0,
  stagger: 0,
  spawnedAt: 0,
});
function airborne(form: 1 | 2 | 3) {
  const sim = new Simulation(7, 'gloam', true, true),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  const p = s.player;
  p.x = 1100;
  p.y = 800;
  p.hp = p.maxHp = 1e6;
  p.form = form;
  p.drive = 100;
  p.attackClock = 1e9;
  s.enemies = [foe(100, 1250, 800)];
  for (let k = 0; k < 40; k++) {
    p.drive = 100;
    sim.step(DT, idle({ flyHeld: true }));
  }
  expect(p.flyT).toBeGreaterThan(0);
  return { sim, s };
}
const held = (o: Partial<InputState> = {}) => idle({ flyHeld: true, aimX: 1, aimY: 0, aimSrc: 'pointer', ...o });
const slams = (s: Simulation['state']) => s.abilityEvents.filter(e => e.kind === 'fly_land' && (e.n ?? 0) & 1).length;

describe('Pass D2 flight action policy', () => {
  it('is Kai-only and per form; other heroes keep the old rule', () => {
    expect(hasAirPolicy('kai')).toBe(true);
    for (const h of ['ren', 'sora', 'vex', 'astra']) expect(hasAirPolicy(h)).toBe(false);
    expect(airMode('kai', 1, 'q')).toBe('air');
    expect(airMode('kai', 2, 'q')).toBe('ground');
    expect(airMode('kai', 2, 'r')).toBe('air');
    expect(airMode('kai', 3, 'e')).toBe('air');
    expect(airMode('kai', 3, 'r')).toBe('ground');
    for (const f of [1, 2, 3]) {
      expect(airMode('kai', f, 'v')).toBe('ground');
      expect(airMode('kai', f, 'ult')).toBe('ground');
    }
  });
  it('Flarebound casts Scatter Burst and Rising Flare without landing; the budget keeps running', () => {
    const { sim, s } = airborne(1);
    const t0 = s.player.flyT;
    sim.step(DT, held({ q: true }));
    expect(s.cast?.kind).toBe('scatter');
    for (let k = 0; k < 20; k++) {
      s.player.drive = 100;
      sim.step(DT, held());
    }
    expect(s.player.flyT).toBeGreaterThan(t0);
    expect(s.cast?.kind).toBe('scatter');
  });
  it('Cometbreaker Cannon fires braced in the air; Meteor Drive comes down first with no slam', () => {
    const a = airborne(2);
    a.sim.step(DT, held({ sphere: true }));
    expect(a.s.cast?.kind).toBe('comet');
    for (let k = 0; k < 10; k++) a.sim.step(DT, held());
    expect(a.s.player.flyT).toBeGreaterThan(0);
    const b = airborne(2);
    for (let k = 0; k < 30; k++) b.sim.step(DT, held()); // airborne past the slam threshold
    b.sim.step(DT, held({ q: true }));
    expect(b.s.cast?.kind).toBe('meteor');
    expect(b.s.player.flyT).toBe(0);
    expect(slams(b.s)).toBe(0);
  });
  it('Stillfire keeps the flight through Silver Rift; Instinct Reversal lands first', () => {
    const a = airborne(3);
    a.sim.step(DT, held({ beam: true, beamHeld: true }));
    expect(a.s.cast?.kind).toBe('rift');
    for (let k = 0; k < 10; k++) a.sim.step(DT, held({ beamHeld: true }));
    expect(a.s.player.flyT).toBeGreaterThan(0);
    const b = airborne(3);
    b.sim.step(DT, held({ sphere: true }));
    expect(b.s.cast?.kind).toBe('reversal');
    expect(b.s.player.flyT).toBe(0);
    expect(slams(b.s)).toBe(0);
  });
  it('a ground-mode action over a prop is refused (no spend), the flight carries on', () => {
    const { sim, s } = airborne(2);
    const o = arenaCollision('gloam').obstacles.find(b => b.w > 60 && b.h > 60)!;
    expect(o).toBeTruthy();
    s.player.x = o.x + o.w / 2;
    s.player.y = o.y + o.h / 2;
    const cd = s.player.qCooldown;
    sim.step(DT, held({ q: true }));
    expect(s.cast).toBeNull();
    expect(s.player.qCooldown).toBe(cd);
    expect(s.player.flyT).toBeGreaterThan(0);
  });
  it('a voluntary landing with nothing cast slams exactly once; landing during an air cast never slams and comes down on open ground', () => {
    const a = airborne(1);
    for (let k = 0; k < 30; k++) {
      a.s.player.drive = 100;
      a.sim.step(DT, held());
    }
    a.sim.step(DT, idle());
    for (let k = 0; k < 30; k++) a.sim.step(DT, idle());
    expect(slams(a.s)).toBe(1);
    const b = airborne(1);
    for (let k = 0; k < 30; k++) {
      b.s.player.drive = 100;
      b.sim.step(DT, held());
    }
    b.sim.step(DT, held({ q: true }));
    b.sim.step(DT, idle({ aimX: 1, aimY: 0, aimSrc: 'pointer' }));
    expect(b.s.player.flyT).toBe(0);
    expect(slams(b.s)).toBe(0);
    expect(blocked(b.s.player.x, b.s.player.y, b.s.player.radius)).toBe(false);
  });
  it('flight still ends at maxT even while an air cast runs', () => {
    const { sim, s } = airborne(3);
    for (let k = 0; k < Math.round((FLY.maxT + 0.5) / DT); k++) {
      s.player.drive = 100;
      s.player.riftCooldown = 0;
      sim.step(DT, held({ beam: k % 120 === 0, beamHeld: true }));
    }
    expect(s.player.flyT).toBe(0);
  });
});
