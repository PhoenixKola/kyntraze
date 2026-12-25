import { describe, expect, it } from 'vitest';
import { SHAKE_POLICY, shakeDecision } from '../../game/render/cameraKick';
import { HIT_FLASH, armFlash, flashLevel, tickFlash } from '../../game/render/hitFlash';

const fresh = () => ({ until: 0, k: 0, lightAt: -1e9 });
const solo = { reduced: false, shared: false };

describe('P03 camera shake policy', () => {
  it('reduced effects removes every shake', () => {
    expect(shakeDecision(fresh(), 0, 200, 0.005, { reduced: true, shared: false })).toBeNull();
  });
  it('caps intensity and length', () => {
    const d = shakeDecision(fresh(), 0, 2000, 0.05, solo)!;
    expect(d.k).toBe(SHAKE_POLICY.cap);
    expect(d.ms).toBe(SHAKE_POLICY.maxMs);
  });
  it('a weaker shake never cuts a running stronger one; a stronger one replaces it', () => {
    const st = fresh();
    shakeDecision(st, 0, 300, 0.006, solo);
    expect(shakeDecision(st, 100, 100, 0.003, solo)).toBeNull();
    expect(shakeDecision(st, 100, 100, 0.007, solo)).not.toBeNull();
    expect(shakeDecision(st, 600, 100, 0.003, solo)).not.toBeNull();
  });
  it('repeated light shakes are rate limited', () => {
    const st = fresh();
    let n = 0;
    for (let t = 0; t < 1000; t += 16) if (shakeDecision(st, t, 40, 0.0015, solo)) n++;
    expect(n).toBeLessThanOrEqual(Math.ceil(1000 / SHAKE_POLICY.lightGapMs));
    expect(n).toBeGreaterThan(3);
  });
  it('co-op and online framing is calmer', () => {
    const a = shakeDecision(fresh(), 0, 200, 0.005, solo)!,
      b = shakeDecision(fresh(), 0, 200, 0.005, { reduced: false, shared: true })!;
    expect(b.k).toBeCloseTo(a.k * SHAKE_POLICY.coopScale);
  });
});

describe('P03 hit flash', () => {
  it('a sustained beam pulses instead of holding the flash on', () => {
    const t = { flash: 0, flashGap: 0, flashK: 0 };
    let lit = 0,
      frames = 0;
    for (let f = 0; f < 60; f++) {
      armFlash(t, false);
      if (flashLevel(t) > 0.05) lit++;
      frames++;
      tickFlash(t, 1 / 60);
    }
    expect(lit).toBeGreaterThan(0);
    expect(lit / frames).toBeLessThan(0.95);
  });
  it('the flash decays to nothing after its life', () => {
    const t = { flash: 0, flashGap: 0, flashK: 0 };
    armFlash(t, true);
    expect(flashLevel(t)).toBe(1);
    tickFlash(t, HIT_FLASH.life + 0.01);
    expect(flashLevel(t)).toBe(0);
  });
});
