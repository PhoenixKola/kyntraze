import { describe, expect, it } from 'vitest';
import { CUP_ROUNDS, newCup, parseCup, placement, playerFixture, recordRound, schedule, standings } from '../../arena/core/cup';
import {
  SAVE_KEY,
  blankProfile,
  clearProfile,
  exportProfile,
  importProfile,
  loadProfile,
  parseProfile,
  writeProfile,
  type KV,
} from '../../arena/save/save';

const mem = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) };
};
const mk = () => newCup({ seed: 7, difficulty: 'adept', hero: 'kai', clubName: 'Test FC', crest: 0 });

describe('fracture cup', () => {
  it('schedules every club against every other exactly once over five rounds', () => {
    const s = schedule(),
      seen = new Set<string>();
    expect(s.length).toBe(CUP_ROUNDS);
    for (const r of s) {
      const used = new Set<number>();
      for (const [a, b] of r) {
        expect(used.has(a) || used.has(b)).toBe(false);
        used.add(a);
        used.add(b);
        seen.add([a, b].sort().join('-'));
      }
    }
    expect(seen.size).toBe(15);
  });
  it('plays a whole cup deterministically and ranks by points, then goal difference', () => {
    const run = () => {
      let c = mk();
      for (let i = 0; i < CUP_ROUNDS; i++) {
        expect(playerFixture(c)).toBeTruthy();
        c = recordRound(c, { mine: 2, theirs: 1, winner: 0, overtime: false, shootout: false });
      }
      return c;
    };
    const a = run(),
      b = run();
    expect(a.done).toBe(true);
    expect({ ...a, startedAt: 0 }).toEqual({ ...b, startedAt: 0 });
    const t = standings(a);
    expect(t.length).toBe(6);
    for (let i = 1; i < t.length; i++) expect(t[i - 1].pts >= t[i].pts).toBe(true);
    expect(t[0].club).toBe(0);
    expect(placement(a)).toBe(1);
    expect(t[0].pts).toBe(15);
  });
  it('awards 2 for a shoot-out win and 1 for a shoot-out loss', () => {
    let c = mk();
    c = recordRound(c, { mine: 1, theirs: 1, winner: 0, overtime: true, shootout: true });
    const me = standings(c).find(r => r.club === 0)!;
    expect(me.pts).toBe(2);
    expect(me.sow).toBe(1);
  });
  it('survives a save round trip and rejects corrupt cups', () => {
    const c = recordRound(mk(), { mine: 0, theirs: 3, winner: 1, overtime: false, shootout: false });
    expect(parseCup(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(parseCup({ v: 1, fixtures: 'x' })).toBeNull();
    expect(parseCup(null)).toBeNull();
  });
});

describe('arena save', () => {
  it('round-trips and uses its own key', () => {
    const kv = mem(),
      p = blankProfile();
    p.totals.matches = 3;
    expect(writeProfile(kv, p)).toBe(true);
    expect(kv.m.has(SAVE_KEY)).toBe(true);
    expect([...kv.m.keys()].every(k => k.startsWith('kyntraze-arena'))).toBe(true);
    expect(loadProfile(kv).totals.matches).toBe(3);
  });
  it('recovers from a corrupt save without throwing and starts fresh', () => {
    const kv = mem();
    kv.setItem(SAVE_KEY, '{not json');
    const p = loadProfile(kv);
    expect(p.totals.matches).toBe(0);
  });
  it('rejects bad imports and accepts its own export', () => {
    expect(importProfile('nope')).toBeNull();
    expect(parseProfile('{"v":99}').ok).toBe(false);
    const p = blankProfile();
    p.totals.goals = 9;
    expect(importProfile(exportProfile(p))?.totals.goals).toBe(9);
  });
  it('reset removes the save and its backups only', () => {
    const kv = mem();
    kv.setItem('kyntraze-b00-v1', 'rush');
    writeProfile(kv, blankProfile());
    writeProfile(kv, blankProfile());
    clearProfile(kv);
    expect(kv.m.has(SAVE_KEY)).toBe(false);
    expect(kv.getItem('kyntraze-b00-v1')).toBe('rush');
  });
});
