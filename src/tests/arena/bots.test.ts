import { describe, expect, it } from 'vitest';
import { Match } from '../../arena/core/sim';
import { Bot } from '../../arena/core/bot';
import type { Difficulty, MatchCfg, SeatCfg } from '../../arena/core/types';
const H = ['kai', 'ren', 'sora', 'vex'] as const;
const mk = (n: number, d: [Difficulty, Difficulty], seed: number, duration = 120): { m: Match; bots: Bot[] } => {
  const seats: SeatCfg[] = [];
  for (let i = 0; i < n; i++) {
    seats.push(
      { team: 0, hero: H[i % 4], name: `A${i}`, human: false, bot: d[0] },
      { team: 1, hero: H[(i + 2) % 4], name: `B${i}`, human: false, bot: d[1] },
    );
  }
  const cfg: MatchCfg = {
    mode: n === 1 ? '1v1' : n === 2 ? '2v2' : '3v3',
    seats,
    seed,
    duration,
    overtime: 30,
    goalLimit: 0,
    cup: false,
    practice: false,
    arena: 'gloam',
  };
  const m = new Match(cfg);
  return { m, bots: m.players.map(p => new Bot(p.idx, seats[p.idx].bot!, seed)) };
};
const play = (m: Match, bots: Bot[]) => {
  while (m.phase !== 'ended' && m.tick < 60 * 400) m.step(bots.map(b => b.think(m)));
  return m;
};
describe('Arena bots', () => {
  it('3v3 bots finish a match with legal state and strike the core', () => {
    const { m, bots } = mk(3, ['adept', 'adept'], 3);
    play(m, bots);
    expect(m.phase).toBe('ended');
    const touches = m.players.reduce((n, p) => n + p.stats.strikes, 0);
    expect(touches).toBeGreaterThan(8);
    for (const p of m.players) expect(Number.isFinite(p.x + p.y)).toBe(true);
  });
  it('let a kickoff open before anybody shoots, and keep scoring to a pace one can follow', { timeout: 240000 }, () => {
    let goals = 0,
      early = 0,
      since = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { m, bots } = mk(3, ['ascendant', 'ascendant'], seed, 120);
      let had = 0;
      while (m.phase !== 'ended' && m.tick < 60 * 400) {
        m.step(bots.map(b => b.think(m)));
        const now = m.score[0] + m.score[1];
        if (now > had && since < 60 * 4) early++;
        had = now;
        since = m.phase === 'live' ? since + 1 : 0;
      }
      goals += had;
    }
    expect(goals / 8).toBeLessThan(11);
    expect(goals / 8).toBeGreaterThan(3);
    expect(early / goals).toBeLessThan(0.15);
  });
  it('a stronger setting wins more than it loses', { timeout: 240000 }, () => {
    for (const [hard, easy] of [
      ['ascendant', 'adept'],
      ['adept', 'initiate'],
    ] as const) {
      let diff = 0;
      for (let seed = 1; seed <= 8; seed++) {
        const flip = seed % 2 === 0,
          { m, bots } = mk(3, flip ? [easy, hard] : [hard, easy], seed, 120);
        play(m, bots);
        diff += (m.score[0] - m.score[1]) * (flip ? -1 : 1);
      }
      expect(diff, `${hard} against ${easy}`).toBeGreaterThan(0);
    }
  });
  it('is deterministic with identical seeds', () => {
    const a = play(...(Object.values(mk(2, ['adept', 'initiate'], 11, 60)) as [Match, Bot[]])),
      b = play(...(Object.values(mk(2, ['adept', 'initiate'], 11, 60)) as [Match, Bot[]]));
    expect(a.hash()).toBe(b.hash());
    expect(a.score).toEqual(b.score);
  });
  it('goals per match across modes (reported)', { timeout: 120000 }, () => {
    const rows: string[] = [];
    let total = 0;
    for (const n of [1, 2, 3])
      for (const d of ['initiate', 'adept', 'ascendant'] as Difficulty[]) {
        const { m, bots } = mk(n, [d, d], 5 + n, 120);
        play(m, bots);
        total += m.score[0] + m.score[1];
        rows.push(
          `${n}v${n} ${d}: ${m.score[0]}-${m.score[1]} (${m.endReason}) strikes ${m.players.reduce((s, p) => s + p.stats.strikes, 0)}`,
        );
      }
    console.log(rows.join('\n'));
    expect(total).toBeGreaterThan(3);
  });
});
