import { describe, expect, it } from 'vitest';
import { roomPlan } from '../b22/plan';
import { branchesFor } from '../b22/branches';
import { legendariesFor } from '../b22/legendary';
import { HERO_BY_ID, type HeroId } from '../content/heroes';
import { UPGRADES } from '../content/upgrades';
import { canKeep } from '../sim/keptRun';
import { averageOf, type RoomCmd, roomCommand } from '../sim/practiceRoom';
import { NO_CONFIG } from '../sim/RunConfig';
import { Simulation } from '../sim/Simulation';
import { UNLOCK_ALL_PROGRESS } from '../sim/heroProgress';
import { roomView } from '../bridge/roomView';
import { DT, idle } from './b22util';

const HEROES: HeroId[] = ['kai', 'ren', 'sora', 'vex', 'astra'];
const open = (hero: HeroId) => new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, ...UNLOCK_ALL_PROGRESS, hero, plan: roomPlan() });
const play = (sim: Simulation, seconds: number, input = {}) => {
  for (let i = 0; i < seconds * 60; i++) sim.step(DT, { ...idle, ...input });
};
const numbers = (sim: Simulation) => {
  const { maxHp, attackDamage, attackPeriod, attackRange, targets, qDamage, qRadius, speed } = sim.state.player;
  return { maxHp, attackDamage, attackPeriod, attackRange, targets, qDamage, qRadius, speed, mods: { ...sim.state.mods } };
};

describe('the practice room', () => {
  it.each(HEROES)('measures %s against targets that never fall, and nothing ends the run', hero => {
    const sim = open(hero),
      s = sim.state;
    for (let i = 0; i < 20 * 60; i++) sim.step(DT, { ...idle, q: i % 60 === 0, beam: i % 60 === 20, sphere: i % 60 === 40 });
    expect(s.phase).toBe('running');
    expect(s.enemies).toHaveLength(1);
    expect(s.kills).toBe(0);
    expect(s.room!.total).toBeGreaterThan(0);
    expect(averageOf(s.room!)).toBeGreaterThan(1);
    expect(canKeep(s)).toBe(false);
  });
  it.each(HEROES)('takes %s through every form and back', hero => {
    const sim = open(hero),
      s = sim.state;
    for (const form of [...HERO_BY_ID[hero].forms.keys(), 0]) {
      roomCommand(s, { do: 'form', form });
      play(sim, 6);
      expect(s.player.form).toBe(form);
    }
  });
  it.each(HEROES)('gives %s back the bare numbers once the build is cleared', hero => {
    const sim = open(hero),
      s = sim.state,
      bare = numbers(sim);
    for (const u of UPGRADES) roomCommand(s, { do: 'card', id: u.id, stacks: 99 });
    for (const slot of ['q', 'e', 'r'] as const) roomCommand(s, { do: 'branch', id: branchesFor(hero, slot)[0].id });
    for (const l of legendariesFor(hero)) roomCommand(s, { do: 'legend', id: l.id });
    for (const u of UPGRADES) expect(s.upgradeStacks[u.id]).toBe(u.maxStacks);
    expect(s.b22.branches).toHaveLength(3);
    expect(numbers(sim)).not.toEqual(bare);
    play(sim, 3, { q: true });
    roomCommand(s, { do: 'clear' });
    expect(numbers(sim)).toEqual(bare);
    expect(s.b22.legendary).toEqual([]);
  });
  it('keeps one path per ability and takes it off again', () => {
    const s = open('kai').state,
      [a, b] = branchesFor('kai', 'e');
    roomCommand(s, { do: 'branch', id: a.id });
    roomCommand(s, { do: 'branch', id: b.id });
    expect(s.b22.branches).toEqual([b.id]);
    roomCommand(s, { do: 'branch', id: b.id });
    expect(s.b22.branches).toEqual([]);
  });
  it('brings the cards a legend needs, and drops the legend with them', () => {
    const s = open('kai').state,
      [l] = legendariesFor('kai'),
      need = l.needs[0];
    roomCommand(s, { do: 'legend', id: l.id });
    for (const n of l.needs) expect(s.upgradeStacks[n.id]).toBe(n.stacks);
    expect(s.b22.legendary).toEqual([l.id]);
    roomCommand(s, { do: 'card', id: need.id, stacks: need.stacks - 1 });
    expect(s.b22.legendary).toEqual([]);
  });
  it('brings and drops the card another one builds on', () => {
    const s = open('kai').state;
    roomCommand(s, { do: 'card', id: 'twinbloom', stacks: 1 });
    expect(s.upgradeStacks.afterglow).toBe(1);
    roomCommand(s, { do: 'card', id: 'afterglow', stacks: 0 });
    expect(s.upgradeStacks.twinbloom).toBe(0);
  });
  it('measures a new build afresh and remembers the old average', () => {
    const sim = open('kai'),
      s = sim.state;
    play(sim, 10);
    const was = averageOf(s.room!);
    roomCommand(s, { do: 'card', id: 'impact', stacks: 5 });
    expect(s.room!.before).toBeCloseTo(was);
    expect(s.room!.total).toBe(0);
    play(sim, 10);
    expect(averageOf(s.room!)).toBeGreaterThan(was);
  });
  it('clears cooldowns only where the player asked for it', () => {
    const used = (free: boolean) => {
      const sim = open('kai');
      if (free) roomCommand(sim.state, { do: 'free', on: true });
      play(sim, 0.1, { q: true });
      play(sim, 1.5);
      return sim.state.player.qCooldown;
    };
    expect(used(false)).toBeGreaterThan(0);
    expect(used(true)).toBe(0);
  });
  it.each([
    ['one', 1],
    ['group', 6],
    ['walkers', 3],
  ] as const)('sets up the targets: %s', (targets, n) => {
    const sim = open('ren');
    roomCommand(sim.state, { do: 'targets', targets } satisfies RoomCmd);
    play(sim, 15);
    expect(sim.state.enemies).toHaveLength(n);
    expect(sim.state.player.hp).toBeGreaterThan(0);
  });
  it('shows the setup only while the room is paused', () => {
    const sim = open('vex'),
      card = (_: unknown, id: string) => ({ id, name: id }) as never;
    expect(roomView(sim.state, card)!.setup).toBeNull();
    sim.togglePause();
    const v = roomView(sim.state, card)!;
    expect(v.setup!.cards).toHaveLength(UPGRADES.length);
    expect(v.setup!.paths.every(p => p.picks.length === 2)).toBe(true);
    expect(v.forms).toEqual(HERO_BY_ID.vex.forms);
  });
});
