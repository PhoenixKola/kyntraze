import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { CLASSIC_PLAN, withMastery } from '../../b22/plan';
import { DT, idle } from '../b22util';
import { addEnemy } from '../../sim/EntityRegistry';
import { ENEMIES } from '../../content/enemies';
import type { HeroId } from '../../content/heroes';

const MA = withMastery(CLASSIC_PLAN);
/** One real cast at a dummy in front; the cast's own payload, during the act or after it (spheres, fields, seals, orbit blades, wells), must register as that slot's chain step. */
function castCounts(hero: HeroId, form: number, k: 'q' | 'e' | 'r') {
  const sim = new Simulation(7, 'gloam', true, true, { ...NO_CONFIG, hero, heroForm: true, plan: MA });
  const s = sim.state;
  s.spawnTimer = 1e9;
  s.player.attackClock = 1e9;
  s.player.hp = s.player.maxHp = 1e6;
  s.player.nextXp = 1e9;
  s.encounter.forced = true;
  s.player.x = 900;
  s.player.y = 900;
  s.player.aimX = 1;
  s.player.aimY = 0;
  s.player.form = form;
  s.player.drive = 100;
  s.run.noFamiliar = true;
  s.fam = undefined;
  addEnemy(s, {
    kind: 'bruiser',
    x: 1000,
    y: 900,
    hp: 1e6,
    maxHp: 1e6,
    radius: ENEMIES.bruiser.radius,
    speed: 0,
    damage: 0,
    touchCooldown: 0,
    attackCd: 99,
    aimX: -1,
    aimY: 0,
  } as never);
  sim.step(DT, { ...idle, q: k === 'q', beam: k === 'e', sphere: k === 'r', beamHeld: k === 'e' });
  for (let i = 0; i < 300 && (s.cast || s.hx.act); i++) {
    sim.step(DT, { ...idle, beamHeld: k === 'e' && i < 20 });
    s.player.drive = 100;
  }
  for (let j = 0; j < 240; j++) sim.step(DT, idle);
  const m = s.mastery!;
  return m.castOf[k] !== undefined && m.counted[k] === m.castOf[k];
}
describe('B69 M04: every hero, form and slot can feed a chain', () => {
  it('all 45 Q / E / R casts register their own payload (no auto strike, companion or effect needed)', () => {
    const miss: string[] = [];
    for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'] as const)
      for (const f of [0, 1, 2]) for (const k of ['q', 'e', 'r'] as const) if (!castCounts(hero, f, k)) miss.push(`${hero} f${f} ${k}`);
    expect(miss).toEqual([]);
  }, 120000);
});
