import { describe, expect, it } from 'vitest';
import { journeyOffersRival, makeRivalNode, rivalOfRun } from '../odyssey/data';
import { RIVALS } from '../nemesis/rivals';
import { RIVAL_IDS } from '../nemesis/types';
import { isRival } from '../content/enemies';
import { finish, mk, playStage, tick } from './b55util';

describe('B67 Odyssey rival detour', () => {
  it('is a pure function of the run seed: about two journeys in three offer one rival, never more than one', () => {
    let n = 0;
    for (let seed = 1; seed <= 300; seed++) {
      expect(rivalOfRun(seed)).toBe(rivalOfRun(seed));
      expect(RIVAL_IDS).toContain(rivalOfRun(seed));
      if (journeyOffersRival(seed)) n++;
    }
    expect(n / 300).toBeGreaterThan(0.55);
    expect(n / 300).toBeLessThan(0.78);
  });
  it("the detour node is a hidden duel in one of the rival's own arenas", () => {
    for (const id of RIVAL_IDS) {
      const node = makeRivalNode(41, 2, id);
      expect(node.kind).toBe('secret');
      expect(node.guardian).toBe(id);
      expect(RIVALS[id].arenaHome).toContain(node.arena);
      expect(node.objective).toBe('hunt');
    }
  });
  it('offered once, voted like any road, the rival appears, falls once, rewards once and the road resumes', () => {
    const { sim, s } = mk(37);
    finish(sim, s);
    sim.odyDepart();
    sim.odyPick(0, s.odyssey!.decision!.offers[0][0], s.odyssey!.ix);
    expect(s.odyssey!.decision!.offers[0].some(o => o.startsWith('rival:'))).toBe(false);
    sim.odyVote(0, s.odyssey!.decision!.offers[0][0], s.odyssey!.ix);
    sim.odyReady(0, s.odyssey!.ix);
    s.odyssey!.rival.offered = true;
    finish(sim, s);
    sim.odyDepart();
    sim.odyPick(0, s.odyssey!.decision!.offers[0][0], s.odyssey!.ix);
    const opts = s.odyssey!.decision!.offers[0],
      rid = `rival:${s.odyssey!.rival.id}`;
    expect(opts).toContain(rid);
    const rest = opts.filter(x => x !== rid);
    expect(sim.odyVote(0, rid, s.odyssey!.ix)).toBe(true);
    sim.odyReady(0, s.odyssey!.ix);
    expect(s.odyssey!.node.kind).toBe('secret');
    expect(isRival(s.odyssey!.node.guardian)).toBe(true);
    expect(s.odyssey!.rival.entered).toBe(true);
    playStage(sim, s, 400);
    expect(s.odyssey!.rival.done).toBe(true);
    expect(s.nem!.defeatedAt).toBeGreaterThanOrEqual(0);
    expect(s.odyssey!.guardians).toContain(s.odyssey!.rival.id);
    const picks = s.bossReward;
    sim.odyDepart();
    expect(s.odyssey!.stage).toBe('route_select');
    expect(s.odyssey!.decision!.offers[0].sort()).toEqual([...rest].sort());
    expect(s.odyssey!.decision!.offers[0].some(o => o.startsWith('rival:'))).toBe(false);
    expect(picks).toBeGreaterThanOrEqual(0);
    tick(sim, 3);
  });
});
