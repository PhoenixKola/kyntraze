import { describe, expect, it } from 'vitest';
import { allRoutes, validateGraph } from '../odyssey/data';
import type { GameState } from '../sim/GameState';
import { resolvePick } from './b22util';
import { leave, mk, playStage, tick } from './b55util';

describe('B55 route graph', () => {
  it('has 8 legal routes and validates', () => {
    expect(allRoutes().length).toBe(8);
    expect(validateGraph()).toEqual([]);
  });
});
describe('B55 odyssey headless journey', () => {
  it('plays gloam -> realm -> realm -> seam finale to one victory', () => {
    const { sim, s } = mk();
    for (let stage = 0; stage < 3; stage++) {
      playStage(sim, s); // reaches exit_prompt via the exit portal
      while ((s.phase as string) === 'upgrade') resolvePick(sim);
      if ((s.odyssey!.stage as string) !== 'exit_prompt') {
        for (let i = 0; i < 600 && (s.odyssey!.stage as string) !== 'exit_prompt'; i++) {
          (s.phase as string) === 'upgrade' ? resolvePick(sim) : tick(sim);
          if (s.odyssey!.stage === 'exit_open') {
            s.player.x = s.odyssey!.exit!.x;
            s.player.y = s.odyssey!.exit!.y;
          }
        }
      }
      leave(sim, s);
    }
    expect(s.odyssey!.node.kind).toBe('finale');
    expect(s.odyssey!.mod).not.toBeNull();
    playStage(sim, s, 200);
    for (let i = 0; i < 400 && (s.phase as string) !== 'victory'; i++) (s.phase as string) === 'upgrade' ? resolvePick(sim) : tick(sim);
    expect(s.phase).toBe('victory');
    expect(s.odyssey!.result?.won).toBe(true);
  });
  it('is deterministic for a seed', () => {
    const a = mk(5),
      b = mk(5);
    const sig = (s: GameState) =>
      JSON.stringify(s.odyssey!.nodes.map(n => [n.arena, n.objective, n.seed])) + JSON.stringify(s.odyssey!.obj.anchors);
    expect(sig(a.s)).toBe(sig(b.s));
    expect(sig(mk(6).s)).not.toBe(sig(a.s));
  });
});
