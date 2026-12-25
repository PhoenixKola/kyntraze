import { describe, it, expect } from 'vitest';
import { B22_EVENT_SFX, EVENT_SFX, RIVAL_SFX, SFX } from '../../game/audio/b22Sfx';

describe('P03 audio cue routing', () => {
  it('every ultimate beat the sim emits is voiced once, by its own b22 event', () => {
    for (const k of ['ult_strike', 'ult_cannon', 'ult_charge', 'ult_collapse', 'ult_lock', 'ult_beam', 'ult_mark', 'ult_judge'])
      expect(SFX[B22_EVENT_SFX[k]], k).toBeTruthy();
    expect(EVENT_SFX.ult_release).toBeUndefined();
    expect(B22_EVENT_SFX.ult_start).toBeUndefined();
  });
  it('rival encounter beats have recipes and phase is not voiced twice', () => {
    for (const [k, [cue, gain]] of Object.entries(RIVAL_SFX)) {
      expect(SFX[cue], k).toBeTruthy();
      expect(gain).toBeGreaterThan(0);
      expect(gain).toBeLessThanOrEqual(1);
    }
    expect(RIVAL_SFX.phase).toBeUndefined();
  });
});
