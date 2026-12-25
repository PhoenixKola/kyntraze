import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { simulate } from '../../convergence/core/battle';
import type { BattleSpec } from '../../convergence/core/battle/shared';
import { cellId, mirror } from '../../convergence/core/hex';
import { UNITS, UNIT } from '../../convergence/content/units';
import { activeTraits, TRAIT, traitsOf } from '../../convergence/content/synergy';
import { addMods, type Mods } from '../../convergence/content/mods';
import { NEUTRALS } from '../../convergence/content/neutrals';
import { fight, newMatch, resolve, neutralSpecs } from '../../convergence/core/match';
import { prepareBot } from '../../convergence/core/bot';
import { Rng, hash32 } from '../../convergence/core/rng';

const ROW: Record<string, number[]> = {
  Vanguard: [4],
  Warden: [4, 5],
  Duelist: [5, 4],
  Marksman: [7, 6],
  Arcanist: [7, 6],
  Weaver: [6, 7],
};
const COLS = [3, 2, 4, 1, 5, 0, 6];
/** a random but legal team: n distinct units, role-based rows, near half */
function team(rng: Rng, n: number, rank2: number): { def: string; rank: 1 | 2; cell: number }[] {
  const pool = [...UNITS],
    out: { def: string; rank: 1 | 2; cell: number }[] = [],
    used = new Set<number>();
  while (out.length < n) {
    const d = pool.splice(rng.int(pool.length), 1)[0];
    let cell = -1;
    for (const r of ROW[d.role]) for (const c of COLS) if (cell < 0 && !used.has(cellId(c, r))) cell = cellId(c, r);
    if (cell < 0) continue;
    used.add(cell);
    out.push({ def: d.id, rank: rng.next() < rank2 ? 2 : 1, cell });
  }
  return out;
}
const withTraits = (t: { def: string; rank: 1 | 2; cell: number }[], side: 0 | 1, base: number): BattleSpec[] => {
  const st = activeTraits(t.map(x => x.def));
  return t.map((x, i) => {
    let mods: Partial<Mods> = {};
    for (const s of st) if (s.tier >= 0 && traitsOf(x.def).includes(s.id)) mods = addMods(mods, TRAIT[s.id].tiers[s.tier].mods);
    return { uid: base + i, def: x.def, rank: x.rank, side, cell: side === 0 ? x.cell : mirror(x.cell), mods };
  });
};

describe('balance simulation', () => {
  it('runs 150 mixed battles plus rank and neutral studies and writes the report', () => {
    const rng = new Rng(hash32('b57', 'balance')),
      N = 150,
      per: Record<string, { n: number; w: number }> = {};
    let caps = 0,
      draws = 0,
      stalls = 0,
      s0 = 0,
      ticks = 0,
      swapSplit = 0,
      maxTick = 0;
    const lens: number[] = [];
    for (let i = 0; i < N; i++) {
      const n = 3 + rng.int(5),
        a = team(rng, n, 0.25),
        b = team(rng, n, 0.25),
        seed = hash32('b57', 'bat', i);
      const r1 = simulate([...withTraits(a, 0, 1), ...withTraits(b, 1, 101)], seed),
        r2 = simulate([...withTraits(b, 0, 1), ...withTraits(a, 1, 101)], seed);
      for (const r of [r1, r2]) {
        if (r.reason === 'cap') caps++;
        if (r.winner === null) draws++;
        stalls += r.stalls;
        ticks += r.ticks;
        lens.push(r.ticks);
        maxTick = Math.max(maxTick, r.ticks);
        if (r.winner === 0) s0++;
      }
      const winA1 = r1.winner === 0 ? 1 : r1.winner === 1 ? -1 : 0,
        winA2 = r2.winner === 1 ? 1 : r2.winner === 0 ? -1 : 0;
      if (winA1 !== winA2) swapSplit++;
      const credit = (t: typeof a, v: number) => {
        for (const x of t) {
          const e = (per[x.def] ??= { n: 0, w: 0 });
          e.n++;
          if (v > 0) e.w++;
          else if (v === 0) e.w += 0.5;
        }
      };
      const sa = winA1 + winA2,
        sc = sa > 0 ? 1 : sa < 0 ? -1 : 0;
      credit(a, sc);
      credit(b, -sc);
    }
    const total = N * 2,
      rates = Object.fromEntries(Object.entries(per).map(([k, v]) => [k, +(v.w / v.n).toFixed(2)]));
    // rank study: the same random team at rank 2 against rank 1
    let rankWins = 0,
      rankN = 60;
    for (let i = 0; i < rankN; i++) {
      const t = team(rng, 4, 0),
        seed = hash32('b57', 'rank', i),
        hi = t.map(x => ({ ...x, rank: 2 as const }));
      const r = simulate([...withTraits(hi, 0, 1), ...withTraits(t, 1, 101)], seed);
      if (r.winner === 0) rankWins++;
    }
    // neutral study: full bot matches, how often does the bot beat each encounter
    const nWin: Record<string, { n: number; w: number }> = {},
      matchLen: number[] = [];
    for (let i = 0; i < 24; i++) {
      const m = newMatch(hash32('b57', 'match', i));
      let guard = 0;
      while (m.phase !== 'over' && guard++ < 20) {
        prepareBot(m, 0);
        prepareBot(m, 1);
        fight(m);
        const L = m.last!;
        resolve(m);
        if (L.kind === 'neutral' && L.neutral) {
          const e = (nWin[L.neutral] ??= { n: 0, w: 0 });
          e.n++;
          if (L.winner === 0) e.w++;
        }
      }
      matchLen.push(m.history.length);
    }
    const report = {
      battles: total,
      capRate: +(caps / total).toFixed(3),
      drawRate: +(draws / total).toFixed(3),
      stalls,
      avgSeconds: +(ticks / total / 20).toFixed(1),
      maxSeconds: +(maxTick / 20).toFixed(1),
      side0WinRate: +(s0 / total).toFixed(3),
      sideSwapDisagree: +(swapSplit / N).toFixed(2),
      unitWinShare: rates,
      rank2Beats1: +(rankWins / rankN).toFixed(2),
      neutralBotWinRate: Object.fromEntries(Object.entries(nWin).map(([k, v]) => [k, `${v.w}/${v.n}`])),
      avgRounds: +(matchLen.reduce((a, b) => a + b, 0) / matchLen.length).toFixed(1),
      neutrals: NEUTRALS.map(n => ({ id: n.id, units: neutralSpecs(n).length })),
      roster: UNITS.length,
    };
    mkdirSync('test-results/convergence/b57', { recursive: true });
    writeFileSync('test-results/convergence/b57/balance.json', JSON.stringify(report, null, 1));
    console.log(JSON.stringify(report));
    expect(report.stalls / report.battles).toBeLessThan(6);
    expect(report.capRate).toBeLessThan(0.08);
    expect(report.side0WinRate).toBeGreaterThan(0.4);
    expect(report.side0WinRate).toBeLessThan(0.6);
    expect(report.rank2Beats1).toBeGreaterThan(0.85);
    void UNIT;
  }, 240000);
});
