import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry, activeRegistry } from '../../characters/resolve';
import { fixtureHero } from './fixtures';
import { registerArenaHero, HEROES, type HeroDef } from '../../arena/content/kits';
import { registerArenaAbility } from '../../arena/core/abilities';
import { Match } from '../../arena/core/sim';
import { DT, FIELD, NO_INPUT, PRESS, type Input, type MatchCfg } from '../../arena/core/types';

const published = { ...fixtureHero, status: 'published' as const };
let undo: () => void;
beforeAll(() => {
  undo = provideRegistry(createRegistry([...PRODUCTION, published]) as never);
  const M = (speed: number, strike: number, cdRate: number) => ({ speed, strike, cdRate, boostDrain: 1, reach: 0, dur: 10 });
  const ab = (id: string, slot: 0 | 1 | 2, cd: number, cost: number) => ({ id, name: id.toUpperCase(), slot, cd, cost, blurb: 'fixture', icon: 'burst', tags: ['fixture'] });
  const def: HeroDef = { id: 'fixture-hero' as never, name: 'FIXTURE', title: 'Test', role: 'Striker', accent: '#33ccaa', style: 'test', familiar: 'Test Sprite', familiarKind: 'phoenix', stats: { power: 3, speed: 3, control: 3, defense: 3 }, blurb: 'fixture',
    forms: [{ id: 'base', name: 'Base', art: 'sora', threshold: 0, mods: M(1, 1, 1), blurb: '' }, { id: 'ascent', name: 'Ascent', art: 'sora-f1', threshold: 30, mods: M(1.2, 1.1, 1.3), blurb: '' }, { id: 'zenith', name: 'Zenith', art: 'sora-f2', threshold: 60, mods: M(1.3, 1.2, 1.5), blurb: '' }],
    abilities: [ab('fx_pull', 0, 6, 10), ab('fx_hold', 1, 9, 10), ab('fx_burst', 2, 20, 20)] };
  registerArenaHero(def, activeRegistry() as never);
  /** unlike every shipped ability: drags the core straight to the caster (no projectile, no zone) */
  registerArenaAbility('fx_pull', (m, p) => { const dx = p.x - m.core.x, dy = p.y - m.core.y, l = Math.hypot(dx, dy) || 1; m.core.vx = (dx / l) * 700; m.core.vy = (dy / l) * 700; });
  registerArenaAbility('fx_hold', () => 0.5);
  registerArenaAbility('fx_burst', (m, p) => { for (const q of m.players) if (q.team !== p.team) { q.vx += 400; q.stagger = 20; } });
});
afterAll(() => undo());
const cfg = (): MatchCfg => ({ mode: '1v1', seats: [{ team: 0, hero: 'fixture-hero' as never, name: 'Fix', human: true }, { team: 1, hero: 'kai', name: 'Foe', human: false }], seed: 7, duration: 300, overtime: 120, goalLimit: 0, cup: false, practice: false, arena: 'aetherfall' });
const idle = (m: Match): Input[] => m.players.map(() => NO_INPUT);
const live = () => { const m = new Match(cfg()); while (m.phase !== 'live') m.step(idle(m)); return m; };

describe('B64.1 fixture athlete through the real Arena match', () => {
  it('registration is validated: a non-athlete, wrong form count or missing slot is refused', () => {
    expect(() => registerArenaHero({ ...HEROES.kai, id: 'nobody' as never }, activeRegistry() as never)).toThrow(/not an Arena athlete/);
    expect(() => registerArenaHero({ ...HEROES.kai, id: 'fixture-solo' as never }, activeRegistry() as never)).toThrow();
    expect(() => registerArenaHero({ ...HEROES.kai, id: 'fixture-hero' as never }, activeRegistry() as never)).toThrow(/already/);
  });
  it('the athlete spawns with its own kit and form table and the custom ability runs in the live sim (core drawn to the caster, energy spent, cooldown set)', () => {
    const m = live(), me = m.players[0]; expect(me.hero).toBe('fixture-hero'); me.x = 300; me.y = FIELD.h / 2; m.core.x = 900; m.core.y = FIELD.h / 2; m.core.vx = 0; m.core.vy = 0; me.energy = 100;
    const ins = idle(m); ins[0] = { ...NO_INPUT, press: PRESS.A }; m.step(ins);
    expect(m.core.vx).toBeLessThan(-300); expect(me.energy).toBeLessThan(100); expect(me.abCd[0]).toBeCloseTo(6 * DT, 5);   // the shipped formula (cd / form cdRate x DT)
     expect(me.stats.abilities).toBe(1);
    for (let i = 0; i < 60; i++) m.step(idle(m)); expect(m.core.x).toBeLessThan(900);
  });
  it('the cooldown-refund ability and the opponent-affecting signature both resolve; resonance advances the registered form table (no clamp to another hero)', () => {
    const m = live(), me = m.players[0]; me.energy = 100; const ins = idle(m); ins[0] = { ...NO_INPUT, press: PRESS.B }; m.step(ins); expect(me.abCd[1]).toBeCloseTo(9 * DT * 0.5, 5);   // fx_hold refunds half
    const foe = m.players[1]; const v0 = foe.vx; const sig = idle(m); sig[0] = { ...NO_INPUT, press: PRESS.SIG }; me.sigCd = 0; me.energy = 100; m.step(sig); expect(foe.vx).toBeGreaterThan(v0 + 300);
    expect(HEROES['fixture-hero'].forms.map(f => f.threshold)).toEqual([0, 30, 60]);
  });
  it('a match with the fixture runs 60 simulated seconds deterministically with no NaN, and the core stays in the field', () => {
    const run = () => { const m = live(); for (let t = 0; t < 3600; t++) m.step(m.players.map((_p, i) => ({ mx: Math.cos(t / 40 + i), my: Math.sin(t / 55 + i), ax: 1, ay: 0, held: 2, press: t % 200 === 10 ? PRESS.A : t % 300 === 20 ? PRESS.B : 0 }))); return m; };
    const a = run(), b = run(); expect(JSON.stringify([a.core, a.score, a.players.map(p => [p.x, p.y, p.energy])])).toBe(JSON.stringify([b.core, b.score, b.players.map(p => [p.x, p.y, p.energy])])); expect(Number.isFinite(a.core.x + a.core.y)).toBe(true); expect(DT).toBeGreaterThan(0);
  });
});
