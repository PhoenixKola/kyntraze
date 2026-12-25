import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { CLASSIC_PLAN } from '../../b22/plan';
import { canon } from './traces';

/* P01 closeout: the cast counter (b22.castId, read by Sora's Prism, Nova Constellation and Mastery riposte) lived in a module variable, so a run's state depended on every run the process had simulated before it (the server hosts many rooms in one process). */
const input = (t: number) => ({
  x: Math.cos(t / 70),
  y: Math.sin(t / 90),
  dash: false,
  q: t % 97 < 2,
  f: false,
  beam: t % 157 < 2,
  sphere: t % 311 < 2,
  beamHeld: false,
  sig: false,
  sigHeld: false,
  od: false,
  aimX: 1,
  aimY: 0,
  aimSrc: 'stick' as const,
});
function sim(seed: number) {
  return new Simulation(seed, 'gloam', true, true, { ...NO_CONFIG, hero: 'sora', plan: CLASSIC_PLAN });
}
function advance(s: Simulation, from: number, to: number) {
  for (let t = from; t < to; t++) {
    const g = s.state;
    if (g.phase === 'upgrade' && g.upgradeOffers.length) s.chooseUpgrade(g.upgradeOffers[0]);
    if (g.phase === 'running') s.step(1 / 60, input(t));
  }
}
describe('P01: cast counter belongs to the run', () => {
  it('a run is identical whether or not other runs were simulated before or interleaved with it', () => {
    const alone = sim(77);
    advance(alone, 0, 1800);
    const noise = sim(5);
    advance(noise, 0, 900);
    const a = sim(77),
      b = sim(91);
    for (let k = 0; k < 1800; k += 300) {
      advance(a, k, k + 300);
      advance(b, k, k + 300);
    }
    expect(alone.state.b22.castId).toBeGreaterThan(3);
    expect(canon(a.state)).toBe(canon(alone.state));
  });
});
