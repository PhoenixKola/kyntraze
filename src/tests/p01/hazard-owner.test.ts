import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../content/enemies';
import { addEnemy } from '../../sim/EntityRegistry';
import { damagePlayer } from '../../sim/CombatSystem';
import type { GameState, Hazard } from '../../sim/GameState';
import { quiet, DT, idle } from '../b22util';

const hazard = (s: GameState, owner: number, damage = 20): Hazard => {
  const h: Hazard = {
    id: s.nextId++,
    x: s.player.x,
    y: s.player.y + 24,
    shape: 'circle',
    r: 80,
    ang: 0,
    arc: 0,
    delay: DT / 2,
    total: DT / 2,
    damage,
    owner,
    tag: 'test',
    fired: false,
    ttl: 1,
  };
  s.hazards.push(h);
  return h;
};
const vex = () => {
  const q = quiet({ hero: 'vex', arena: 'gloam', hp: 100, seed: 9 });
  q.s.player.x = 1100;
  q.s.player.y = 800;
  q.s.player.hp = 100;
  return q;
};

describe('P01 closeout A10: hazard ownership ends with the strike', () => {
  it('an arena hazard (owner 0) hits, and a later ownerless hit in the parry window is still parryable', () => {
    const { sim, s } = vex();
    hazard(s, 0);
    sim.step(DT, idle);
    expect(s.player.hp).toBe(80);
    expect(s.lastHazardOwner).toBeUndefined();
    s.player.invulnerable = 0;
    s.hazards.length = 0;
    sim.step(DT, { ...idle, q: true });
    expect(s.hx.act?.act).toBe('parry_halo');
    expect(damagePlayer(s, 30, 'bolt', { x: s.player.x + 20, y: s.player.y })).toBe(false);
    expect(s.player.hp).toBe(80);
  });
  it('a boss hazard does not make the boss the owner of a later minion hit (no riposte credit to the wrong enemy)', () => {
    const { sim, s } = vex();
    const d = ENEMIES.pursuer;
    const boss = addEnemy(s, {
      kind: 'pursuer',
      x: s.player.x + 400,
      y: s.player.y,
      hp: 1e6,
      maxHp: 1e6,
      radius: d.radius,
      speed: 0,
      damage: 0,
      touchCooldown: 99,
      attackCd: 1e9,
      aimX: 1,
      aimY: 0,
    });
    hazard(s, boss.id);
    sim.step(DT, idle);
    expect(s.player.hp).toBe(80);
    expect(s.lastHazardOwner).toBeUndefined();
    s.player.invulnerable = 0;
    s.hazards.length = 0;
    sim.step(DT, { ...idle, q: true });
    expect(damagePlayer(s, 30, 'bolt', { x: s.player.x + 20, y: s.player.y })).toBe(false);
    expect(boss.stagger ?? 0).toBe(0);
  });
  it('two owned hazards resolving in one step leave no owner behind', () => {
    const { sim, s } = vex();
    hazard(s, 7, 10);
    hazard(s, 9, 10);
    sim.step(DT, idle);
    expect(s.player.hp).toBe(90);
    expect(s.lastHazardOwner).toBeUndefined(); // contact invulnerability after the first hit refuses the second
  });
  it('co-op: a hazard that strikes both fighters leaves no owner behind for either slot', () => {
    const q = quiet({ hero: 'kai', hp: 100 });
    q.sim.joinPartner({ hero: 'vex' } as never, 'local', ['A', 'B']);
    const s = q.s;
    const p2 = s.party!.slots[1].bag.player;
    p2.x = s.player.x;
    p2.y = s.player.y;
    hazard(s, 0);
    q.sim.step(DT, idle, idle);
    expect(s.lastHazardOwner).toBeUndefined();
  });
});
