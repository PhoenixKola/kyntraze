import { describe, expect, it } from 'vitest';
import { makeState, type GameState } from '../sim/GameState';
import { collectPickups } from '../sim/PickupSystem';
import { countKill, liveStreak, STREAK, streakMark } from '../sim/Streak';

const run = (): GameState => {
  const s = makeState(1);
  s.phase = 'running';
  s.time = 10;
  s.pickups = [{ id: 1, x: s.player.x + 900, y: s.player.y, xp: 1, age: 0 }];
  return s;
};
const kills = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) countKill(s);
};
describe('the knockout streak', () => {
  it('marks 15, 30, 60, then every 50th', () => {
    expect([14, 15, 29, 30, 60, 99, 100, 149, 150, 212].map(streakMark)).toEqual([0, 15, 15, 30, 60, 60, 100, 100, 150, 200]);
  });
  it('shows from five on and ends when nothing falls for a while', () => {
    const s = run();
    kills(s, 4);
    expect(liveStreak(s)).toBeNull();
    kills(s, 1);
    expect(liveStreak(s)).toEqual({ n: 5, left: 1 });
    s.time += STREAK.window + 0.1;
    expect(liveStreak(s)).toBeNull();
    kills(s, 1);
    expect(s.streak!.n).toBe(1);
  });
  it('calls every crystal on the field in at a mark, however far it lies', () => {
    const s = run();
    kills(s, 14);
    expect(s.pickups[0].pull).toBeUndefined();
    kills(s, 1);
    const xp = s.player.xp;
    for (let i = 0; i < 120; i++) collectPickups(s, 1 / 60, () => undefined);
    expect(s.pickups).toHaveLength(0);
    expect(s.player.xp).toBeGreaterThan(xp);
  });
});
