import { describe, expect, it } from 'vitest';
import type { HeroId } from '../content/heroes';
import { ENEMIES } from '../content/enemies';
import { damagePlayer } from '../sim/CombatSystem';
import { inSlot, slotPlayer } from '../sim/CoopSystem';
import { addEnemy } from '../sim/EntityRegistry';
import { heldSlot } from '../sim/RiftEnemies';
import { NO_CONFIG } from '../sim/RunConfig';
import { DT, idle, quiet } from './b22util';

const duo = (b: HeroId = 'ren') => {
  const q = quiet({ arena: 'gloam', seed: 8 });
  q.sim.joinPartner({ ...NO_CONFIG, hero: b });
  const p = [slotPlayer(q.s, 0), slotPlayer(q.s, 1)];
  for (const f of p) {
    f.hp = f.maxHp = 1e6;
    f.attackClock = f.nextXp = 1e9;
    f.y = 800;
  }
  const d = ENEMIES.chain_warden;
  const warden = addEnemy(q.s, {
    kind: 'chain_warden',
    x: 1350,
    y: 800,
    hp: 1e7,
    maxHp: 1e7,
    radius: d.radius,
    speed: d.moveSpeed,
    damage: d.damage,
    touchCooldown: 0,
    attackCd: 0,
    aimX: -1,
    aimY: 0,
  });
  return { ...q, p, warden };
};
const hook = (near: 0 | 1) => {
  const q = duo();
  q.p[near].x = 1100;
  q.p[1 - near].x = 500;
  for (let i = 0; i < 600 && !((q.warden.ex?.teth ?? 0) > 0); i++) q.sim.step(DT, idle, idle);
  expect(q.warden.ex!.teth).toBeGreaterThan(0);
  return q;
};

describe('Chain Warden with two fighters', () => {
  it.each([0, 1] as const)('chains the fighter its hook reached (slot %i), even when the other comes closer', near => {
    const { sim, s, p, warden } = hook(near);
    expect(heldSlot(warden)).toBe(near);
    const held = p[near],
      free = p[1 - near];
    free.x = warden.x - 90;
    free.y = warden.y + 60;
    const at = { x: free.x, far: Math.abs(held.x - warden.x) };
    for (let i = 0; i < 20; i++) sim.step(DT, idle, idle);
    expect(heldSlot(warden)).toBe(near);
    expect(Math.abs(held.x - warden.x)).toBeLessThan(at.far - 20);
    expect(Math.abs(free.x - at.x)).toBeLessThan(20);
    expect(s.enemies).toContain(warden);
  });
  it('lets go and fights on when the chained fighter falls', () => {
    const { sim, s, warden } = hook(1);
    inSlot(s, 1, () => {
      s.player.invulnerable = 0;
      s.player.hp = 1;
      damagePlayer(s, 1e9, 'x');
    });
    let snapped = false;
    for (let i = 0; i < 30; i++) {
      sim.step(DT, idle, idle);
      snapped ||= s.enemyEvents.some(v => v.tag === 'chain_snap');
    }
    expect(snapped).toBe(true);
    expect(warden.ex!.teth).toBe(0);
    const x = warden.x;
    slotPlayer(s, 0).x = 300;
    for (let i = 0; i < 300; i++) sim.step(DT, idle, idle);
    expect(Math.abs(warden.x - x)).toBeGreaterThan(20);
  });
});
