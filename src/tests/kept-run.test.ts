import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HeroId } from '../content/heroes';
import { planFor } from '../b22/plan';
import { NO_CONFIG } from '../sim/RunConfig';
import { SHAKE_POLICY, shakeDecision } from '../game/render/cameraKick';
import { canKeep, dropKeptRun, loadKeptRun, storeKeptRun } from '../sim/keptRun';
import type { InputState } from '../sim/GameState';
import { Simulation } from '../sim/Simulation';

const DT = 1 / 60;
const press = (i: number): InputState => ({
  x: Math.sin(i / 50),
  y: Math.cos(i / 37),
  dash: i % 140 === 0,
  q: i % 170 < 4,
  f: i % 900 === 899,
  beam: i % 210 < 5,
  sphere: i % 520 < 5,
  sigHeld: i % 400 < 40,
});
function play(sim: Simulation, from: number, n: number) {
  for (let i = from; i < from + n; i++) {
    sim.state.player.hp = sim.state.player.maxHp;
    if (sim.state.phase === 'upgrade') sim.autoPick();
    else sim.step(DT, press(i));
  }
}
const facts = (sim: Simulation) => {
  const { impacts: _i, abilityEvents: _a, enemyEvents: _e, b22, ...rest } = sim.state;
  return JSON.parse(JSON.stringify({ ...rest, b22: { ...b22, ev: [] }, rng: sim.rng.state }));
};
const ticket = { runId: 'r1', seed: 7, arena: 'gloam' as const, config: NO_CONFIG, endlessLeg: false, menu: { mode: { id: 'classic' } } };

describe('a run left half way', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  it.each<HeroId>(['kai', 'ren', 'sora', 'vex', 'astra'])('goes on for %s exactly as if it had never been left', hero => {
    const config = { ...NO_CONFIG, hero },
      a = new Simulation(7, 'gloam', true, true, config);
    play(a, 0, 60 * 75);
    if (a.state.phase === 'upgrade') a.autoPick();
    a.state.impacts = [];
    a.state.abilityEvents = [];
    a.state.enemyEvents = [];
    a.state.b22.ev = [];
    expect(storeKeptRun({ ...ticket, config }, a)).toBe(true);
    const kept = loadKeptRun()!,
      b = new Simulation(7, 'gloam', true, true, config);
    expect(kept.show.hero).toBe(hero);
    b.thaw(kept.sim);
    expect(b.state.phase).toBe('paused');
    b.togglePause();
    play(a, 4500, 60 * 25);
    play(b, 4500, 60 * 25);
    expect(facts(b)).toEqual(facts(a));
  });
  it('keeps the level-up choice that was open', () => {
    const a = new Simulation(9);
    play(a, 0, 400);
    a.debugLevelUp();
    storeKeptRun(ticket, a);
    const b = new Simulation(9);
    b.thaw(loadKeptRun()!.sim);
    expect(b.state.phase).toBe('upgrade');
    expect(b.state.upgradeOffers).toEqual(a.state.upgradeOffers);
  });
  it('is gone once dropped, and never comes from another build or a finished run', () => {
    const a = new Simulation(3);
    play(a, 0, 600);
    storeKeptRun(ticket, a);
    dropKeptRun();
    expect(loadKeptRun()).toBeNull();
    storeKeptRun(ticket, a);
    const key = [...store.keys()].find(k => k.includes('rush-run'))!;
    store.set(key, store.get(key)!.replace(/"shape":"[^"]+"/, '"shape":"old"'));
    expect(loadKeptRun()).toBeNull();
    a.state.phase = 'dead';
    expect(canKeep(a.state)).toBe(false);
    a.state.phase = 'running';
    a.joinPartner({ ...NO_CONFIG, hero: 'ren' });
    expect(canKeep(a.state)).toBe(false);
  });
  it('holds a boss rush with its plan', () => {
    const plan = planFor('boss_rush'),
      a = new Simulation(5, 'ashen', false, false, { ...NO_CONFIG, plan });
    play(a, 0, 1500);
    storeKeptRun({ ...ticket, arena: 'ashen' }, a);
    const b = new Simulation(5, 'ashen', false, false, { ...NO_CONFIG, plan });
    b.thaw(loadKeptRun()!.sim);
    expect(b.state.plan).toEqual(a.state.plan);
    expect(b.state.time).toBe(a.state.time);
  });
});
describe('effect strength', () => {
  const at = (strength: number) =>
    shakeDecision({ until: 0, k: 0, lightAt: -1e9 }, 1000, 200, 0.005, { reduced: false, shared: false, strength });
  it('scales every shake and stops them at zero', () => {
    expect(at(1)!.k).toBeCloseTo(0.005);
    expect(at(0.5)!.k).toBeCloseTo(0.0025);
    expect(at(0)).toBeNull();
    expect(SHAKE_POLICY.cap).toBeGreaterThan(0);
  });
});
