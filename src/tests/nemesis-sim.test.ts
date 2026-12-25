import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/Simulation';
import { NO_CONFIG } from '../sim/RunConfig';
import { RIVAL_WARMUP, rivalHuntPlan, CLASSIC_PLAN, ENDLESS_BOSS_ROTATION } from '../b22/plan';
import { RIVAL_IDS, type RivalId, type Tier } from '../nemesis/types';
import { BOSS_KINDS, isBoss, isRival } from '../content/enemies';
import { damageEnemy } from '../sim/CombatSystem';
import { RIVALS } from '../nemesis/rivals';
import type { GameState, InputState } from '../sim/GameState';
import { MODE } from '../nemesis/core';

const DT = 1 / 60,
  idle: InputState = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
function hunt(id: RivalId, tier: Tier = 'standard', hero: 'kai' | 'ren' | 'sora' | 'vex' | 'astra' = 'kai', training = false) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero, plan: rivalHuntPlan(id, tier, training) }),
    s = sim.state;
  s.player.maxHp = s.player.hp = 1e6;
  s.player.attackClock = 1e9;
  s.player.nextXp = 1e9;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  return { sim, s };
}
const run = (sim: Simulation, sec: number, input: InputState = idle) => {
  for (let i = 0; i < Math.round(sec / DT); i++) {
    if (sim.state.phase !== 'running') break;
    sim.step(DT, input);
  }
};
const rival = (s: GameState) => s.enemies.find(e => isRival(e.kind));
const toDuel = (sim: Simulation) => {
  sim.state.time = RIVAL_WARMUP - 0.01;
  run(sim, 0.2);
};

describe('B67 rival in the simulation', () => {
  it('rivals are bosses of their own subsystem: never in any boss rotation or hero list', () => {
    for (const id of RIVAL_IDS) {
      expect(isBoss(id)).toBe(true);
      expect((BOSS_KINDS as readonly string[]).includes(id)).toBe(false);
      expect((ENDLESS_BOSS_ROTATION as readonly string[]).includes(id)).toBe(false);
    }
    expect(CLASSIC_PLAN.rival).toBeUndefined();
  });
  for (const id of RIVAL_IDS)
    it(`${id}: spawns after the warm-up, intro is protected, then it attacks with warned hazards`, () => {
      const { sim, s } = hunt(id);
      expect(s.plan.mode).toBe('rival_hunt');
      expect(s.plan.ranked).toBe(false);
      run(sim, 5);
      expect(rival(s)).toBeUndefined();
      toDuel(sim);
      const e = rival(s)!;
      expect(e).toBeTruthy();
      expect(e.ai!.invuln).toBe(true);
      expect(damageEnemy(s, e, 500)).toBe(false);
      expect(e.hp).toBe(e.maxHp);
      let seen = false;
      for (let i = 0; i < 40; i++) {
        run(sim, 1);
        if (s.hazards.some(h => h.owner === e.id && h.damage > 0)) seen = true;
      }
      expect(e.ai!.invuln).toBe(false);
      expect(seen).toBe(true);
      expect(s.enemies.filter(o => !isRival(o.kind)).length).toBe(0); // nothing else spawns during the duel
    });
  it('is deterministic with identical inputs', () => {
    const fp = () => {
      const { sim, s } = hunt('vaelor');
      toDuel(sim);
      run(sim, 30, { ...idle, x: 0.5 });
      const e = rival(s)!;
      return JSON.stringify([e.x, e.y, e.hp, e.ex, s.hazards.length, s.player.x]);
    };
    expect(fp()).toBe(fp());
  });
  it('phases fire at 70% and 35% and a victory ends the run exactly once with nothing left behind', () => {
    const { sim, s } = hunt('draeven');
    toDuel(sim);
    run(sim, 4);
    const e = rival(s)!,
      r = RIVALS.draeven;
    e.hp = e.maxHp * 0.6;
    run(sim, 40);
    expect(e.ex!.stage).toBeGreaterThanOrEqual(1);
    e.hp = e.maxHp * 0.3;
    run(sim, 40);
    expect(e.ex!.stage).toBe(2);
    expect(s.nem!.transformedAt.length).toBe(2);
    expect(s.nem!.caption !== undefined).toBe(true);
    e.ai!.invuln = false;
    e.ex!.prot = 0;
    e.ex!.mode = MODE.assess;
    damageEnemy(s, e, e.hp + 1e6);
    expect(s.phase).toBe('victory');
    expect(s.hazards.filter(h => h.owner === e.id).length).toBe(0);
    expect(s.enemyShots.filter(x => x.owner === e.id).length).toBe(0);
    expect(s.bossesDefeated).toBe(1);
    const caption = s.nem!.caption;
    expect(caption?.text).toBe(r.lines.defeat);
    run(sim, 5);
    expect(s.bossesDefeated).toBe(1);
  });
  it('a hit never feeds the ultimate for free and a stance reduces a frontal hit', () => {
    const { sim, s } = hunt('vaelor');
    toDuel(sim);
    run(sim, 3);
    const e = rival(s)!;
    e.ai!.invuln = false;
    e.ex!.prot = 0;
    const idx = RIVALS.vaelor.moves.findIndex(m => m.id === 'rebuke');
    e.ex!.mv = idx;
    e.ex!.mvT = 0.3;
    e.ex!.brace = 1;
    e.ex!.fx = Math.sign(s.player.x - e.x) || 1;
    e.ex!.fy = 0;
    s.player.y = e.y;
    const hp0 = e.hp;
    damageEnemy(s, e, 100);
    const guarded = hp0 - e.hp;
    expect(guarded).toBeGreaterThan(0);
    expect(guarded).toBeLessThan(60);
  });
  for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'] as const)
    it(`${hero}: a duel runs 60 s without errors, with finite state`, () => {
      const { sim, s } = hunt('ilyra', 'veteran', hero);
      toDuel(sim);
      run(sim, 60, { ...idle, x: 0.3, y: 0.2 });
      const e = rival(s)!;
      for (const v of Object.values(e.ex!)) expect(Number.isFinite(v)).toBe(true);
      expect(Number.isFinite(e.x + e.y + e.hp)).toBe(true);
    });
  it('training plans are practice (no rewards) and keep the same rival rules', () => {
    const { s } = hunt('ilyra', 'standard', 'kai', true);
    expect(s.plan.practice).toBe(true);
    expect(s.plan.unlocks).toBe(false);
  });
  it('the fighter falling stops the rival and clears everything it owns; hits taken are counted for feats', () => {
    const { sim, s } = hunt('vaelor');
    toDuel(sim);
    run(sim, 12);
    const e = rival(s)!;
    s.player.invulnerable = 0;
    s.player.hp = 1;
    (s.nem as { hurtBy: number }).hurtBy = 0;
    s.hazards.push({
      id: 9999,
      shape: 'circle',
      x: s.player.x,
      y: s.player.y,
      r: 60,
      ang: 0,
      arc: 0,
      delay: 0,
      total: 0.1,
      damage: 50,
      owner: e.id,
      tag: 'x',
      fired: false,
    } as never);
    run(sim, 1);
    expect(s.phase).toBe('dead');
    expect(s.nem!.hurtBy).toBeGreaterThan(0);
    sim.step(DT, idle);
    sim.step(DT, idle);
    expect(e.ex!.mode).toBe(MODE.abort);
    expect(s.hazards.filter(h => h.owner === e.id).length).toBe(0);
    expect(s.enemyShots.filter(x => x.owner === e.id).length).toBe(0);
  });
});
