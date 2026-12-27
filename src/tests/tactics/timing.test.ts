import { describe, expect, it } from 'vitest';
import type { Answer } from '../../tactics/presentation/BattleController';
import { blankTiming, noteTiming, timingWords } from '../../tactics/presentation/timing';

const answers = (...offs: Answer['off'][]) => {
  const t = blankTiming();
  for (const off of offs) noteTiming(t, { kind: 'dodge', grade: off === 'on' ? 'perfect' : 'miss', off });
  return t;
};
describe('the timing note after a battle', () => {
  it('names the habit that cost the most and stays quiet after too few blows', () => {
    expect(timingWords(answers('early', 'early'))).toBeNull();
    expect(timingWords(answers('early', 'early', 'late', 'on'))).toContain('too early on 2 of 4');
    expect(timingWords(answers('late', 'late', 'early'))).toContain('too late on 2 of 3');
    expect(timingWords(answers('none', 'none', 'late'))).toContain('without an answer');
    expect(timingWords(answers('on', 'on', 'early'))).toContain('Sharp timing: 2 of 3');
  });
  it('counts only answers to blows, never your own strikes', () => {
    const t = blankTiming();
    noteTiming(t, { kind: 'strike', grade: 'ok', off: 'early' });
    expect(t.blows).toBe(0);
  });
});
