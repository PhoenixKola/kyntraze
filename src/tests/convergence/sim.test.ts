import { describe, it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { simMatch, summarize, pickPers, type MatchRow } from '../../convergence/core/sim';
import type { Difficulty } from '../../convergence/core/ai';

/** balance data for B59: `CV_SIM=1 npx vitest run src/tests/convergence/sim.test.ts` writes test-results/b59-sim.json */
const on = !!process.env.CV_SIM,
  N = Number(process.env.CV_SIM_N ?? 54),
  M = Number(process.env.CV_SIM_M ?? 24);
describe.skipIf(!on)('B59 balance simulation', () => {
  it('runs uniform and mixed-difficulty tournaments', () => {
    const D: Difficulty[] = ['initiate', 'adept', 'ascendant'],
      uniform: MatchRow[] = [],
      mixed: MatchRow[] = [];
    for (let i = 0; i < N; i++) {
      const d = D[i % 3],
        seed = 1000 + i * 7919;
      uniform.push(simMatch(seed, [d], pickPers(seed)));
    }
    for (let i = 0; i < M; i++) {
      const seed = 90000 + i * 104729,
        rot = i % 3,
        diffs = [0, 1, 2, 0, 1, 2, 0, 1].map(k => D[(k + rot) % 3]);
      mixed.push(simMatch(seed, diffs, pickPers(seed)));
    }
    mkdirSync('test-results', { recursive: true });
    writeFileSync('test-results/b59-sim.json', JSON.stringify({ uniform: summarize(uniform), mixed: summarize(mixed) }, null, 2));
  }, 900000);
});
