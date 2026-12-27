import { describe, expect, it } from 'vitest';
import { drillConfig } from '../../arena/core/drills';
import { Match } from '../../arena/core/sim';
import { inFront, putSpot, takeSpot } from '../../arena/core/spot';
import { CORE_R, FIELD, NO_INPUT, PRESS } from '../../arena/core/types';

const pitch = () => {
  const m = new Match(drillConfig(null, 'kai', 7, 'aetherfall'));
  for (let i = 0; i < 600 && m.phase !== 'live'; i++) m.step(m.players.map(() => NO_INPUT));
  return m;
};
const me = (m: Match) => m.players.find(p => p.human)!;

describe('freeplay spots', () => {
  it('puts the ball and the player back exactly, rolling as it was', () => {
    const m = pitch();
    Object.assign(m.core, { x: 700, y: 300, vx: 240, vy: -60, spin: 1 });
    Object.assign(me(m), { x: 560, y: 340, fx: 0, fy: 1 });
    const s = takeSpot(m)!;
    for (let i = 0; i < 90; i++) m.step(m.players.map(p => (p.human ? { ...NO_INPUT, mx: 1, press: PRESS.STRIKE } : NO_INPUT)));
    putSpot(m, s);
    expect(m.core).toMatchObject({ x: 700, y: 300, vx: 240, vy: -60, spin: 1 });
    expect(me(m)).toMatchObject({ x: 560, y: 340, fy: 1 });
    expect(m.phase).toBe('live');
  });
  it('repeats the same shot the same way', () => {
    const shot = () => {
      const m = pitch(),
        go = () => {
          for (let i = 0; i < 60; i++)
            m.step(m.players.map(p => (p.human ? { ...NO_INPUT, mx: 1, ax: 1, press: i === 5 ? PRESS.STRIKE : 0 } : NO_INPUT)));
          return [m.core.x, m.core.y, me(m).x];
        };
      const s = inFront(m)!;
      putSpot(m, s);
      const a = go();
      putSpot(m, s);
      return [a, go()];
    };
    const [a, b] = shot();
    expect(b).toEqual(a);
  });
  it('is ready at once after a goal', () => {
    const m = pitch();
    Object.assign(m.core, { x: FIELD.w - 40, y: FIELD.h / 2, vx: 900, vy: 0 });
    for (let i = 0; i < 60 && m.phase === 'live'; i++) m.step(m.players.map(() => NO_INPUT));
    expect(m.phase).toBe('goal');
    expect(takeSpot(m)).toBeNull();
    putSpot(m, inFront(m)!);
    expect(m.phase).toBe('live');
    m.step(m.players.map(() => NO_INPUT));
    expect(m.phase).toBe('live');
  });
  it('never puts the ball into a wall', () => {
    const m = pitch(),
      p = me(m);
    for (const [x, y, fx, fy] of [
      [30, 30, -1, 0],
      [FIELD.w - 30, 450, 1, 0],
      [800, FIELD.h - 30, 0, 1],
    ]) {
      Object.assign(p, { x, y, fx, fy });
      const c = inFront(m)!.core;
      expect(c.x).toBeGreaterThan(CORE_R);
      expect(c.x).toBeLessThan(FIELD.w - CORE_R);
      expect(c.y).toBeGreaterThan(CORE_R);
      expect(c.y).toBeLessThan(FIELD.h - CORE_R);
    }
  });
});
