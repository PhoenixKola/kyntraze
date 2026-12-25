import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { CLASSIC_PLAN, withMastery, type RunPlan } from '../../b22/plan';
import { DT, resolvePick } from '../b22util';
import { scripted } from './parityTrace';
import type { HeroId } from '../../content/heroes';

/** B69 balance probe: the same scripted bot (no deliberate Mastery play) over three minutes, several seeds, Standard vs Mastery. Mastery's bonuses are bounded sidegrades, so an untrained bot must stay close to Standard. */
function run(hero: HeroId, seed: number, plan: RunPlan) {
  const sim = new Simulation(seed, 'gloam', false, false, { ...NO_CONFIG, hero, plan });
  const s = sim.state;
  for (let i = 0; i < 180 * 60; i++) {
    if (s.phase === 'upgrade') resolvePick(sim);
    if (s.phase !== 'running') break;
    sim.step(DT, scripted(i));
  }
  return { kills: s.kills, alive: s.phase === 'running' ? 1 : 0, st: s.mastery?.stats };
}
describe('B69 balance: an untrained bot gains little from Mastery Rules', () => {
  it('kills within a bounded band of Standard for every hero', () => {
    const rows: string[] = [];
    for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'] as const) {
      let a = 0,
        b = 0;
      const st: Record<string, number> = {};
      for (const seed of [11, 22, 33, 44]) {
        const x = run(hero, seed, CLASSIC_PLAN),
          y = run(hero, seed, withMastery(CLASSIC_PLAN));
        a += x.kills;
        b += y.kills;
        for (const [k, v] of Object.entries(y.st ?? {})) st[k] = (st[k] ?? 0) + v;
      }
      const ratio = b / Math.max(1, a);
      rows.push(`${hero}: standard ${a} mastery ${b} ratio ${ratio.toFixed(3)} ${JSON.stringify(st)}`);
      expect(ratio).toBeGreaterThan(0.85);
      expect(ratio).toBeLessThan(1.2);
    }
    if (process.env.B69_BALANCE) console.log(rows.join('\n'));
  }, 240000);
});
