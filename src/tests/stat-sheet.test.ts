import { expect, it } from 'vitest';
import { statSheet } from '../bridge/statSheet';
import { makeState } from '../sim/GameState';

const state = () => {
  const s = makeState(1);
  s.mods = structuredClone(s.mods);
  return s;
};
it('a fresh fighter has no improved numbers and none is broken', () => {
  const lines = statSheet(state());
  expect(lines.filter(l => l.up)).toEqual([]);
  for (const l of lines) expect(l.value, l.name).toMatch(/^\d+(\.\d+)?%?$/);
});
it('marks what got better, also where less is better', () => {
  const s = state();
  s.mods.beamCd = 0.8;
  s.mods.dashCd = 1.2;
  s.player.speed += 40;
  expect(
    statSheet(s)
      .filter(l => l.up)
      .map(l => l.name),
  ).toEqual(['E cooldown', 'Move speed']);
});
