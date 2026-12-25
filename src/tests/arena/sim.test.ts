import { describe, expect, it } from 'vitest';
import { Match } from '../../arena/core/sim';
import { DT, FIELD, GOAL_TOP, HELD, NO_INPUT, PRESS, type Input, type MatchCfg, type SeatCfg } from '../../arena/core/types';

const seats = (n: number): SeatCfg[] =>
  [...Array(n)].flatMap((_, i) => [
    { team: 0 as const, hero: (['kai', 'ren', 'sora', 'vex'] as const)[i % 4], name: `A${i}`, human: false },
    { team: 1 as const, hero: (['vex', 'sora', 'ren', 'kai'] as const)[i % 4], name: `B${i}`, human: false },
  ]);
const cfg = (n = 1, o: Partial<MatchCfg> = {}): MatchCfg => ({
  mode: n === 1 ? '1v1' : n === 2 ? '2v2' : '3v3',
  seats: seats(n),
  seed: 7,
  duration: 300,
  overtime: 120,
  goalLimit: 0,
  cup: false,
  practice: false,
  arena: 'aetherfall',
  ...o,
});
const idle = (m: Match) => m.players.map(() => NO_INPUT);
const toLive = (m: Match) => {
  while (m.phase !== 'live') m.step(idle(m));
};

describe('Arena physics', () => {
  it('starts in a countdown and goes live after 3 s', () => {
    const m = new Match(cfg());
    expect(m.phase).toBe('countdown');
    for (let i = 0; i < 180; i++) m.step(idle(m));
    expect(m.phase).toBe('live');
  });
  it('is deterministic for identical inputs', () => {
    const run = () => {
      const m = new Match(cfg(3));
      toLive(m);
      for (let t = 0; t < 900; t++) {
        const ins: Input[] = m.players.map((_p, i) => ({
          mx: Math.cos(t / 40 + i),
          my: Math.sin(t / 55 + i),
          ax: 1,
          ay: 0,
          held: HELD.BOOST | (t % 90 < 30 ? HELD.STRIKE : 0),
          press:
            (t % 90 === 0 ? PRESS.STRIKE : 0) |
            (t % 90 === 30 ? PRESS.STRIKE_UP : 0) |
            (t % 140 === 0 ? PRESS.A : 0) |
            (t % 300 === 5 ? PRESS.SIG : 0),
        }));
        m.step(ins);
      }
      return m.hash();
    };
    expect(run()).toBe(run());
  });
  it('never produces NaN or runaway speed under noisy input', () => {
    const m = new Match(cfg(3));
    toLive(m);
    for (let t = 0; t < 3000; t++) {
      m.step(
        m.players.map((_, i) => ({
          mx: Math.sin(t * 0.37 + i * 2),
          my: Math.cos(t * 0.21 + i),
          ax: Math.cos(t * 0.5),
          ay: Math.sin(t * 0.5),
          held: (t >> 3) & 3,
          press: (t * 2654435761 + i) % 1021,
        })),
      );
    }
    for (const p of m.players) {
      expect(Number.isFinite(p.x + p.y + p.vx + p.vy)).toBe(true);
      expect(Math.hypot(p.vx, p.vy)).toBeLessThan(2000);
    }
    expect(Number.isFinite(m.core.x + m.core.y)).toBe(true);
    expect(Math.hypot(m.core.vx, m.core.vy)).toBeLessThanOrEqual(1800.01);
  });
  it('scores once when the whole core crosses the line inside the opening', () => {
    const m = new Match(cfg());
    toLive(m);
    m.core.x = FIELD.w - 60;
    m.core.y = FIELD.h / 2;
    m.core.vx = 1500;
    m.core.vy = 0;
    const evs: string[] = [];
    for (let i = 0; i < 40; i++) m.step(idle(m)).forEach(e => e.t === 'goal' && evs.push(e.t));
    expect(evs).toEqual(['goal']);
    expect(m.score).toEqual([1, 0]);
    expect(m.phase === 'goal' || m.phase === 'replay').toBe(true);
  });
  it('does not score on a post or side wall', () => {
    const m = new Match(cfg());
    toLive(m);
    m.core.x = FIELD.w - 40;
    m.core.y = GOAL_TOP - 4;
    m.core.vx = 1400;
    m.core.vy = 0;
    for (let i = 0; i < 40; i++) m.step(idle(m));
    expect(m.score).toEqual([0, 0]);
  });
  it('credits an own goal to the defender and the opposing team', () => {
    const m = new Match(cfg(2));
    toLive(m);
    m.touches.push({ p: 0, team: 0, tick: m.tick, kind: 1 });
    m.core.x = 60;
    m.core.y = FIELD.h / 2;
    m.core.vx = -1500;
    m.core.vy = 0;
    for (let i = 0; i < 40; i++) m.step(idle(m));
    expect(m.score).toEqual([0, 1]);
    expect(m.players[0].stats.ownGoals).toBe(1);
  });
  it('does not tunnel through a post at max speed', () => {
    for (const y of [GOAL_TOP - 20, GOAL_TOP, GOAL_TOP + 14]) {
      const m = new Match(cfg());
      toLive(m);
      m.core.x = FIELD.w - 200;
      m.core.y = y;
      m.core.vx = 1800;
      m.core.vy = 0;
      for (let i = 0; i < 30; i++) m.step(idle(m));
      expect(m.core.x).toBeLessThan(FIELD.w + 120);
    }
  });
  it('a tap strike hits the core in the aim direction, away from facing sprite', () => {
    const m = new Match(cfg());
    toLive(m);
    const p = m.players[0];
    p.x = 700;
    p.y = 450;
    m.core.x = 745;
    m.core.y = 430;
    m.core.vx = m.core.vy = 0;
    m.step([{ ...NO_INPUT, ax: 1, ay: 0, held: HELD.STRIKE, press: PRESS.STRIKE }, NO_INPUT]);
    for (let i = 0; i < 6; i++) m.step([{ ...NO_INPUT, ax: 1, ay: 0, press: i === 0 ? PRESS.STRIKE_UP : 0 }, NO_INPUT]);
    expect(m.core.vx).toBeGreaterThan(300);
  });
  it('a strike away from the core does nothing', () => {
    const m = new Match(cfg());
    toLive(m);
    const p = m.players[0];
    p.x = 700;
    p.y = 450;
    m.core.x = 745;
    m.core.y = 450;
    m.core.vx = m.core.vy = 0;
    m.step([{ ...NO_INPUT, ax: -1, ay: 0, held: HELD.STRIKE, press: PRESS.STRIKE }, NO_INPUT]);
    for (let i = 0; i < 8; i++) m.step([{ ...NO_INPUT, ax: -1, ay: 0, press: i === 0 ? PRESS.STRIKE_UP : 0 }, NO_INPUT]);
    expect(Math.hypot(m.core.vx, m.core.vy)).toBeLessThan(5);
    void DT;
  });
  it('regulation ends on time, tie goes to overtime then a draw', () => {
    const m = new Match(cfg(1, { duration: 5, overtime: 2 }));
    let end = '';
    for (let i = 0; i < 60 * 14 && m.phase !== 'ended'; i++) m.step(idle(m)).forEach(e => e.t === 'end' && (end = e.reason));
    expect(end).toBe('draw');
    expect(m.ot).toBe(true);
  });
  it('save and restore reproduce the same future', () => {
    const m = new Match(cfg(2));
    toLive(m);
    for (let t = 0; t < 200; t++) m.step(m.players.map((_, i) => ({ ...NO_INPUT, mx: Math.sin(t / 30 + i), my: 1, held: HELD.BOOST })));
    const r = Match.restore(m.serialize());
    for (let t = 0; t < 200; t++) {
      const ins = m.players.map((_, i) => ({ ...NO_INPUT, mx: Math.cos(t / 20 + i), my: -0.5 }));
      m.step(ins);
      r.step(ins);
    }
    expect(r.hash()).toBe(m.hash());
  });
});
