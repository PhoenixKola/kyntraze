import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOSS_DEATH_AT, bossDeathFrame, pickBossFrame, type BossManifest, type BossPose } from '../presentation/rush/bossMotion';
const man = (k: string) =>
  JSON.parse(readFileSync(join(__dirname, '..', '..', 'public', 'art', 'bosses', `${k}.json`), 'utf8')) as BossManifest;
const pose = (o: Partial<BossPose>): BossPose => ({ mode: 'move', atk: null, prog: 0, age: 0, left: 1, into: 0, walkT: 0, hurt: 0, ...o });
const run = (k: string, o: Partial<BossPose>, key: 'prog' | 'age' | 'walkT', to = 1) => {
  const m = man(k),
    out: number[] = [];
  for (let i = 0; i <= 60; i++) {
    const f = pickBossFrame(k, m, pose({ ...o, [key]: (i / 60) * to }));
    if (out[out.length - 1] !== f) out.push(f);
  }
  return out;
};

describe('boss motion sheets', () => {
  it('walks through all eight drawings in order', () => {
    for (const k of ['warden', 'seraph']) expect(run(k, {}, 'walkT', 0.99)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it('plays every attack as several drawings that only move forward', () => {
    expect(run('warden', { mode: 'windup', atk: 'rupture' }, 'prog')).toEqual([8, 9, 10]);
    expect(run('warden', { mode: 'strike', atk: 'rupture' }, 'age', 0.3)).toEqual([11, 12]);
    expect(run('warden', { mode: 'windup', atk: 'sweep' }, 'prog')).toEqual([16, 17]);
    expect(run('warden', { mode: 'strike', atk: 'sweep' }, 'age', 0.22)).toEqual([18, 19]);
    expect(run('seraph', { mode: 'windup', atk: 'volley' }, 'prog')).toEqual([8, 9, 10]);
    expect(run('seraph', { mode: 'strike', atk: 'volley' }, 'age', 0.15)).toEqual([11, 12]);
    expect(run('seraph', { mode: 'windup', atk: 'blink' }, 'prog')).toEqual([20, 21]);
    expect(run('seraph', { mode: 'windup', atk: 'blink_volley' }, 'age', 0.3)).toEqual([22, 8]);
  });
  it('the death plays all eight drawings and every core point lies on the body', () => {
    for (const k of ['warden', 'seraph'] as const) {
      const m = man(k);
      expect(BOSS_DEATH_AT[k].map(u => bossDeathFrame(k, m, u))).toEqual([24, 25, 26, 27, 28, 29, 30, 31]);
      for (const v of m.views)
        for (const [x, y] of m.core[v].slice(0, 24)) {
          expect(Math.abs(x)).toBeLessThan(m.frame_width / 4);
          expect(y).toBeLessThan(0);
          expect(y).toBeGreaterThan(-m.frame_height);
        }
    }
  });
});
