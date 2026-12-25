import { describe, expect, it } from 'vitest';
import { Match } from '../../arena/core/sim';
import { AIM_RANGE, NO_INPUT, PRESS, type Input, type MatchCfg } from '../../arena/core/types';

const cfg: MatchCfg = {
  mode: '1v1',
  seats: [
    { team: 0, hero: 'vex', name: 'V', human: true },
    { team: 1, hero: 'kai', name: 'K', human: false },
  ],
  seed: 3,
  duration: 300,
  overtime: 120,
  goalLimit: 0,
  cup: false,
  practice: false,
  arena: 'aetherfall',
};
const anchorAt = (len: number) => {
  const m = new Match(cfg);
  while (m.phase !== 'live') m.step(m.players.map(() => NO_INPUT));
  const p = m.players[0];
  p.x = 500;
  p.y = 450;
  p.energy = 100;
  const ins: Input[] = [{ ...NO_INPUT, ax: len, ay: 0, press: PRESS.B }, NO_INPUT];
  m.step(ins);
  const z = m.zones.find(q => q.kind === 'anchor');
  return z ? z.x - p.x : NaN;
};

describe('pointer-targeted abilities', () => {
  it('places a zone where the cursor is, within the ability range', () => {
    const near = anchorAt(120 / AIM_RANGE),
      far = anchorAt(250 / AIM_RANGE);
    expect(near).toBeGreaterThan(100);
    expect(near).toBeLessThan(140);
    expect(far).toBeGreaterThan(230);
    expect(far).toBeLessThan(270);
  });
  it('clamps to the ability range and falls back to the default for unit (pad) aim', () => {
    expect(anchorAt(0.999999)).toBeGreaterThan(150);
    expect(anchorAt(1)).toBeLessThan(170);
    expect(anchorAt(0.9)).toBeLessThanOrEqual(300 + 5);
  });
});
