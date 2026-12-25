import { describe, expect, it } from 'vitest';
import {
  blankNemesis,
  ingestDuel,
  parseNemesis,
  recordOf,
  veteranOpen,
  crestsOf,
  loadNemesis,
  saveNemesis,
  NEM_KEY,
  type DuelResult,
} from '../nemesis/ledger';
import type { KV } from '../nexus/save/profile';

const mem = (): KV => {
  const m = new Map<string, string>();
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: k => {
      m.delete(k);
    },
  } as KV;
};
const win = (o: Partial<DuelResult> = {}): DuelResult => ({
  runId: 'r1',
  rival: 'vaelor',
  tier: 'standard',
  training: false,
  won: true,
  seconds: 200,
  hurt: 3,
  clashWins: 0,
  interrupts: 0,
  eligible: true,
  ...o,
});

describe('Nemesis ledger', () => {
  it('a first victory opens the codex and Veteran; a loss counts only as an attempt', () => {
    const lost = ingestDuel(blankNemesis(), win({ won: false, runId: 'a' }));
    expect(recordOf(lost.profile, 'vaelor').attempts).toBe(1);
    expect(recordOf(lost.profile, 'vaelor').wins).toEqual([0, 0]);
    expect(veteranOpen(lost.profile, 'vaelor', false)).toBe(false);
    const r = ingestDuel(lost.profile, win({ runId: 'b' }));
    expect(r.first).toBe(true);
    expect(veteranOpen(r.profile, 'vaelor', false)).toBe(true);
    expect(crestsOf(r.profile, 'vaelor')).toEqual({ codex: true, crest: false, banner: false });
  });
  it('is counted once per run id and never for training or ineligible duels', () => {
    const a = ingestDuel(blankNemesis(), win()).profile;
    expect(ingestDuel(a, win()).profile).toBe(a);
    expect(ingestDuel(blankNemesis(), win({ training: true })).profile.r.vaelor).toBeUndefined();
    expect(ingestDuel(blankNemesis(), win({ eligible: false })).profile.r.vaelor).toBeUndefined();
  });
  it('earns feats from a clean win and the Veteran crest, banner at three feats', () => {
    const r = ingestDuel(blankNemesis(), win({ tier: 'veteran', seconds: 120, hurt: 0, clashWins: 1, interrupts: 0 }));
    expect(r.newFeats.sort()).toEqual(['clash', 'swift', 'untouched']);
    expect(crestsOf(r.profile, 'vaelor')).toEqual({ codex: true, crest: true, banner: true });
    expect(recordOf(r.profile, 'vaelor').best[1]).toBe(120);
  });
  it('keeps the best time and survives damaged storage', () => {
    let p = ingestDuel(blankNemesis(), win({ runId: 'a', seconds: 300 })).profile;
    p = ingestDuel(p, win({ runId: 'b', seconds: 250 })).profile;
    p = ingestDuel(p, win({ runId: 'c', seconds: 400 })).profile;
    expect(recordOf(p, 'vaelor').best[0]).toBe(250);
    const kv = mem();
    saveNemesis(p, kv, NEM_KEY);
    saveNemesis(p, kv, NEM_KEY);
    expect(loadNemesis(kv, NEM_KEY).r.vaelor?.wins[0]).toBe(3);
    kv.setItem(NEM_KEY, '{nope');
    expect(loadNemesis(kv, NEM_KEY).r.vaelor?.wins[0]).toBe(3);
    expect(parseNemesis('{"v":2}')).toBeNull();
    expect(
      parseNemesis(
        JSON.stringify({
          v: 1,
          r: { ghost: { wins: [9, 9] }, vaelor: { wins: [-1, 'x'], best: [5, 5], feats: { clash: true, hax: true } } },
        }),
      )?.r.vaelor,
    ).toEqual({ wins: [0, 0], attempts: 0, best: [0, 0], feats: { clash: true } });
  });
});
