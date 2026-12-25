/** B69 M01: a deterministic scripted Standard run per hero, reduced to a short fingerprint. The expected values were recorded on the pre-B69 code (e872bdb). */
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { CLASSIC_PLAN, type RunPlan } from '../../b22/plan';
import type { InputState } from '../../sim/GameState';
import type { HeroId } from '../../content/heroes';
import { DT, resolvePick } from '../b22util';

export function scripted(i: number): InputState {
  const a = i / 70;
  return {
    x: Math.round(Math.cos(a) * 100) / 100,
    y: Math.round(Math.sin(a) * 100) / 100,
    dash: i % 131 === 0,
    q: i % 97 < 2,
    f: false,
    beam: i % 157 < 2,
    sphere: i % 311 < 2,
    beamHeld: i % 157 < 20,
  };
}
export function trace(hero: HeroId, seed = 4242, ticks = 2400, plan: RunPlan = CLASSIC_PLAN) {
  const sim = new Simulation(seed, 'gloam', false, false, { ...NO_CONFIG, hero, plan });
  const s = sim.state;
  for (let i = 0; i < ticks; i++) {
    if (s.phase === 'upgrade') resolvePick(sim);
    if (s.phase !== 'running') break;
    sim.step(DT, scripted(i));
  }
  const hp = s.enemies.reduce((n, e) => n + Math.round(e.hp), 0);
  return `${hero}|t${Math.round(s.time * 60)}|k${s.kills}|hp${Math.round(s.player.hp)}|x${Math.round(s.player.x)}|y${Math.round(s.player.y)}|e${s.enemies.length}|eh${hp}|id${s.nextId}|lv${s.player.level}`;
}
