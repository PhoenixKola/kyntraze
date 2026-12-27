import { describe, expect, it } from 'vitest';
import { UNIT } from '../../convergence/content/units';
import {
  blankProfile,
  loadProfile,
  parseProfile,
  PLAN_MAX,
  SIZE_LIMIT,
  togglePlan,
  writeProfile,
  type KV,
} from '../../convergence/save/save';

const mem = (init: Record<string, string> = {}): KV & { m: Map<string, string> } => {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: k => {
      m.delete(k);
    },
  };
};
const K = 'k';

describe('convergence profile', () => {
  it('round-trips a written profile', () => {
    const kv = mem(),
      p = blankProfile();
    p.trial.played = 3;
    p.settings.mute = true;
    expect(writeProfile(kv, p, K)).toBe(true);
    expect(loadProfile(kv, K)).toEqual(p);
  });
  it('keeps a planned team, drops unknown units, and a full plan lets go of its oldest pick', () => {
    const [x, y] = Object.keys(UNIT),
      p = blankProfile();
    p.settings.plan = [x, 'nobody', y];
    const read = parseProfile(JSON.stringify(p));
    expect(read.ok && read.profile.settings.plan).toEqual([x, y]);
    expect(togglePlan([x, y], x)).toEqual([y]);
    const full = Array.from({ length: PLAN_MAX }, (_, i) => `u${i}`);
    expect(togglePlan(full, x)).toEqual([...full.slice(1), x]);
  });
  it('sanitises damaged fields one by one and keeps the good ones', () => {
    const r = parseProfile(
      JSON.stringify({
        v: 1,
        settings: { master: 9, music: 'loud', speed: 7, prepTimer: 'x', mute: true },
        trial: { played: -4, won: 2.9, bestIntegrity: 500 },
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.profile.settings.master).toBe(1);
    expect(r.profile.settings.music).toBe(blankProfile().settings.music);
    expect(r.profile.settings.speed).toBe(1);
    expect(r.profile.settings.prepTimer).toBe('standard');
    expect(r.profile.settings.mute).toBe(true);
    expect(r.profile.trial.played).toBe(0);
    expect(r.profile.trial.won).toBe(2);
    expect(r.profile.trial.bestIntegrity).toBe(80);
  });
  it('rejects corrupt, wrong-version, non-object and oversized input', () => {
    expect(parseProfile('{"v":1,').ok).toBe(false);
    expect(parseProfile('{"v":3}').ok).toBe(false);
    expect(parseProfile('7').ok).toBe(false);
    expect(parseProfile('null').ok).toBe(false);
    expect(parseProfile(' '.repeat(SIZE_LIMIT + 1)).ok).toBe(false);
  });
  it('quarantines a corrupt save and falls back to the backup, then to a blank profile', () => {
    const good = blankProfile();
    good.trial.won = 4;
    const kv = mem({ [K]: '{broken', [`${K}.bak`]: JSON.stringify(good) });
    expect(loadProfile(kv, K).trial.won).toBe(4);
    expect(kv.m.get(`${K}.quarantine`)).toBe('{broken');
    const kv2 = mem({ [K]: 'nope', [`${K}.bak`]: 'also nope' });
    expect(loadProfile(kv2, K)).toEqual(blankProfile());
    expect(loadProfile(mem(), K)).toEqual(blankProfile());
  });
  it('keeps the previous good save as a backup on each write', () => {
    const kv = mem(),
      a = blankProfile();
    a.trial.played = 1;
    writeProfile(kv, a, K);
    const b = blankProfile();
    b.trial.played = 2;
    writeProfile(kv, b, K);
    expect(JSON.parse(kv.m.get(`${K}.bak`)!).trial.played).toBe(1);
    expect(loadProfile(kv, K).trial.played).toBe(2);
  });
  it('reports a failed write instead of throwing', () => {
    const full: KV = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => undefined,
    };
    expect(writeProfile(full, blankProfile(), K)).toBe(false);
  });
});
