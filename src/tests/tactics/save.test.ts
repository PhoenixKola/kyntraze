import { describe, expect, it } from 'vitest';
import { QA_KEY, SAVE_KEY, blankSave, loadSave, recordResult, validate, writeSave, type KV } from '../../tactics/save/save';

const mem = (init: Record<string, string> = {}, failWrites = false): KV & { data: Map<string, string> } => {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => {
      if (failWrites) throw new Error('quota');
      data.set(k, v);
    },
    removeItem: k => {
      data.delete(k);
    },
  };
};

describe('Tactics save', () => {
  it('uses its own keys, never the Rush save, and QA runs use another', () => {
    expect(SAVE_KEY).not.toBe('kyntraze-b00-v1');
    expect(SAVE_KEY).toBe('kyntraze-tactics-v1');
    expect(QA_KEY).not.toBe(SAVE_KEY);
  });
  it('a fresh start gives a blank valid save', () => {
    const l = loadSave(mem());
    expect(l.recovered).toBe('none');
    expect(l.save).toEqual(blankSave());
  });
  it('round-trips settings, records and a battle session', () => {
    const kv = mem();
    let s = blankSave();
    s = {
      ...s,
      settings: { timing: 'extended', quick: true, reduced: true },
      session: { encounter: 'warden', seed: 7, training: true, party: ['kai'], snapshot: '{"v":1}', at: 5, mode: 'practice', bag: {} },
    };
    s = recordResult(s, 'patrol', true, 22);
    s = recordResult(s, 'patrol', true, 18);
    s = recordResult(s, 'patrol', false, 40);
    expect(writeSave(kv, s)).toBe(true);
    const l = loadSave(kv);
    expect(l.recovered).toBe('none');
    expect(l.save.settings.timing).toBe('extended');
    expect(l.save.session?.encounter).toBe('warden');
    expect(l.save.records.patrol).toEqual({ wins: 2, losses: 1, bestTurns: 18 });
  });
  it('restores from the previous generation when the main file is corrupt, and starts fresh (without crashing) when both are', () => {
    const kv = mem();
    const a = recordResult(blankSave(), 'patrol', true, 10);
    writeSave(kv, a);
    writeSave(kv, recordResult(a, 'warden', true, 30));
    kv.setItem(SAVE_KEY, '{broken');
    const l = loadSave(kv);
    expect(l.recovered).toBe('backup');
    expect(l.save.records.patrol.wins).toBe(1);
    kv.setItem(`${SAVE_KEY}.bak`, 'nope');
    const f = loadSave(kv);
    expect(f.recovered).toBe('fresh');
    expect(f.save).toEqual(blankSave());
  });
  it('refuses unsupported versions and sanitises hostile values', () => {
    expect(validate({ v: 99 })).toBeNull();
    expect(validate(null)).toBeNull();
    expect(validate('x')).toBeNull();
    const s = validate({
      v: 1,
      settings: { timing: 'warp', quick: 1 },
      records: { patrol: { wins: -3, losses: 'many', bestTurns: 'x' } },
      session: { snapshot: 5 },
    })!;
    expect(s.settings.timing).toBe('standard');
    expect(s.records.patrol).toEqual({ wins: 0, losses: 0, bestTurns: 0 });
    expect(s.session).toBeNull();
  });
  it('a failing write reports false and leaves the old save intact', () => {
    const good = mem();
    writeSave(good, recordResult(blankSave(), 'patrol', true, 9));
    const before = good.getItem(SAVE_KEY);
    const bad: KV = {
      getItem: k => good.getItem(k),
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: k => good.removeItem(k),
    };
    expect(writeSave(bad, blankSave())).toBe(false);
    expect(good.getItem(SAVE_KEY)).toBe(before);
    const lying: KV = { getItem: () => 'something else', setItem: () => undefined, removeItem: () => undefined };
    expect(writeSave(lying, blankSave())).toBe(false);
  });
  it('recording a result never double counts and keeps the best (lowest) winning turn count', () => {
    let s = blankSave();
    s = recordResult(s, 'warden', false, 50);
    expect(s.records.warden).toEqual({ wins: 0, losses: 1, bestTurns: null });
    s = recordResult(s, 'warden', true, 40);
    s = recordResult(s, 'warden', true, 60);
    expect(s.records.warden).toEqual({ wins: 2, losses: 1, bestTurns: 40 });
  });
});
