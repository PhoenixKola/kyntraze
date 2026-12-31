import { describe, expect, it } from 'vitest';
import { CALL, answers, callFor } from '../../arena/core/calls';
import { Bot } from '../../arena/core/bot';
import { Match } from '../../arena/core/sim';
import { NO_INPUT, PRESS, type HeroId, type MatchCfg } from '../../arena/core/types';

const cfg = (n: number): MatchCfg => ({
  mode: n === 1 ? '1v1' : n === 2 ? '2v2' : '3v3',
  seed: 5,
  duration: 300,
  overtime: 120,
  goalLimit: 0,
  cup: false,
  practice: false,
  arena: 'aetherfall',
  seats: [...Array(n * 2)].map((_, i) => ({
    team: (i < n ? 0 : 1) as 0 | 1,
    hero: (['kai', 'sora', 'vex'] as HeroId[])[i % n],
    name: `A${i}`,
    human: i === 0,
  })),
});
/** 2v2: seat 0 is the person, seat 1 their computer teammate, the rivals wait in a corner */
const live = (n: number, me: [number, number], mate: [number, number], core: [number, number]) => {
  const m = new Match(cfg(n));
  while (m.phase !== 'live') m.step(m.players.map(() => NO_INPUT));
  m.players.forEach((p, i) => Object.assign(p, { x: 2300, y: 160 + i * 60 }));
  Object.assign(m.players[0], { x: me[0], y: me[1] });
  if (n > 1) Object.assign(m.players[1], { x: mate[0], y: mate[1] });
  Object.assign(m.core, { x: core[0], y: core[1], vx: 0, vy: 0 });
  return m;
};
const said = (m: Match) => callFor(m.players, m.core, m.players[0]);
/** the person stands still and calls; the teammate thinks for itself */
function play(m: Match, call: boolean, ticks: number, bot = new Bot(1, 'adept', 5)) {
  const evs = [];
  for (let i = 0; i < ticks; i++)
    evs.push(
      ...m.step(m.players.map((_, k) => (k === 1 ? bot.think(m) : k === 0 && call ? { ...NO_INPUT, press: PRESS.PING } : NO_INPUT))),
    );
  return evs;
}

describe('Arena team calls', () => {
  it('mean what the play asks for', () => {
    expect(said(live(2, [1400, 500], [1100, 675], [1160, 675]))).toBe(CALL.PASS);
    expect(said(live(2, [1200, 675], [300, 200], [1260, 675]))).toBe(CALL.MINE);
    expect(said(live(2, [1500, 675], [1850, 675], [1900, 675]))).toBe(CALL.SHOOT);
    const m = live(2, [900, 450], [700, 200], [260, 450]);
    Object.assign(m.players[2], { x: 300, y: 450 });
    expect(said(m)).toBe(CALL.COVER);
    expect(answers(m.players, m.core, m.players[0], CALL.COVER)).toBe(1);
  });
  it('say nothing without a teammate', () => {
    const m = live(1, [800, 450], [0, 0], [860, 450]);
    expect(said(m)).toBeNull();
    expect(m.step(m.players.map((_, i) => (i ? NO_INPUT : { ...NO_INPUT, press: PRESS.PING }))).some(e => e.t === 'ping')).toBe(false);
  });
  it('"pass to me" brings the core to the caller', () => {
    const m = live(2, [1000, 250], [640, 450], [740, 450]),
      evs = play(m, true, 150);
    expect(evs.some(e => e.t === 'ping' && e.kind === CALL.PASS)).toBe(true);
    expect(evs.some(e => e.t === 'pass' && e.from === 1 && e.to === 0)).toBe(true);
  });
  it('"mine" keeps the teammate off the core', () => {
    const reach = (call: boolean) => {
      const m = live(2, [700, 450], [990, 450], [840, 450]),
        bot = new Bot(1, 'adept', 5);
      let best = 9999;
      for (let i = 0; i < 40; i++) {
        play(m, call, 1, bot);
        best = Math.min(best, Math.hypot(m.players[1].x - m.core.x, m.players[1].y - m.core.y));
      }
      return best;
    };
    expect(reach(false)).toBeLessThan(90);
    expect(reach(true)).toBeGreaterThan(110);
  });
});
