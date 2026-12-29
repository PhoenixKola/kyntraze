import { describe, expect, it } from 'vitest';
import { STORES, type KV } from '../core/profileStore';
import { onSaveHealth, saveSlot, savesFailing } from '../core/saveSlot';
import { isRecord, parseJson } from '../core/valid';

const mem = (init: Record<string, string> = {}, refuse: (k: string) => boolean = () => false) => {
  const m = new Map(Object.entries(init));
  const kv: KV = {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => {
      if (refuse(k)) throw new Error('quota');
      m.set(k, v);
    },
    removeItem: k => void m.delete(k),
  };
  return { kv, m };
};
interface Doc {
  v: 1;
  n: number;
}
const parse = (t: string): Doc | null => {
  const r = parseJson(t);
  return isRecord(r) && r.v === 1 ? { v: 1, n: Number(r.n) } : null;
};
const slot = saveSlot<Doc>({ parse, limit: 60 });
const doc = (n: number): Doc => ({ v: 1, n });

describe('a save slot', () => {
  it('says when a save cannot be kept, and stops saying it once it can; a missing backup alone is no alarm', () => {
    let full = true,
      calls = 0;
    const off = onSaveHealth(() => calls++),
      { kv } = mem({}, k => full && k === 'k');
    slot.write(kv, doc(1), 'k');
    slot.write(kv, doc(2), 'k');
    expect([savesFailing(), calls]).toEqual([true, 1]);
    full = false;
    slot.write(kv, doc(3), 'k');
    expect([savesFailing(), calls]).toEqual([false, 2]);
    const noBackup = mem({}, k => k.endsWith('.bak')).kv;
    slot.write(noBackup, doc(1), 'k');
    slot.write(noBackup, doc(2), 'k');
    expect(savesFailing()).toBe(false);
    off();
  });
  it('writes, reads back and keeps the replaced save as the backup', () => {
    const { kv, m } = mem();
    expect(slot.load(kv, 'k')).toEqual({ value: null, from: 'empty' });
    expect(slot.write(kv, doc(1), 'k') && slot.write(kv, doc(2), 'k')).toBe(true);
    expect(slot.load(kv, 'k')).toEqual({ value: doc(2), from: 'main' });
    expect(m.get('k.bak')).toBe(JSON.stringify(doc(1)));
  });
  it('writing the same save again never throws away the older backup, but makes a missing one', () => {
    const { kv, m } = mem();
    slot.write(kv, doc(1), 'k');
    slot.write(kv, doc(1), 'k');
    expect(m.get('k.bak')).toBe(JSON.stringify(doc(1)));
    slot.write(kv, doc(2), 'k');
    slot.write(kv, doc(2), 'k');
    expect(m.get('k.bak')).toBe(JSON.stringify(doc(1)));
  });
  it('recovers from the backup, keeps damaged data aside and never backs damaged data up', () => {
    const { kv, m } = mem({ k: '{broken', 'k.bak': JSON.stringify(doc(5)) });
    expect(slot.load(kv, 'k')).toEqual({ value: doc(5), from: 'backup' });
    expect(m.get('k.quarantine')).toBe('{broken');
    slot.write(kv, doc(6), 'k');
    expect(m.get('k.bak')).toBe(JSON.stringify(doc(5)));
    expect(slot.load(mem({ k: 'x', 'k.bak': 'y' }).kv, 'k')).toEqual({ value: null, from: 'lost' });
  });
  it('a refused backup or a refused copy of damaged data does not stop the save or the recovery', () => {
    const { kv, m } = mem({ k: JSON.stringify(doc(1)) }, k => k !== 'k');
    expect(slot.write(kv, doc(2), 'k')).toBe(true);
    expect(m.get('k')).toBe(JSON.stringify(doc(2)));
    expect(slot.load(mem({ k: '?', 'k.bak': JSON.stringify(doc(3)) }, () => true).kv, 'k').value).toEqual(doc(3));
  });
  it('reports a write that failed or that storage did not keep', () => {
    expect(slot.write(mem({}, () => true).kv, doc(1), 'k')).toBe(false);
    expect(slot.write({ getItem: () => 'something else', setItem: () => undefined, removeItem: () => undefined }, doc(1), 'k')).toBe(false);
  });
  it('never reads an oversized text and clears only its own keys', () => {
    const { kv, m } = mem({ k: `{"v":1,"n":1,"x":"${'x'.repeat(80)}"}`, other: '1', kk: '2' });
    expect(slot.load(kv, 'k').value).toBeNull();
    expect(m.get('k.quarantine')).toHaveLength(60);
    slot.clear(kv, 'k');
    expect([...m.keys()]).toEqual(['other', 'kk']);
  });
});
describe('store names', () => {
  it('are the released ones and never collide', () => {
    expect(Object.entries(STORES).map(([game, k]) => `${game}: ${k.normal}`)).toMatchInlineSnapshot(`
      [
        "rush: kyntraze-b00-v1",
        "rushRun: kyntraze-rush-run-v1",
        "tactics: kyntraze-tactics-v1",
        "legends: kyntraze-legends-v1",
        "legendsDuel: kyntraze-legends-duel-v1",
        "convergence: kyntraze-convergence-v1",
        "convergenceRun: kyntraze-convergence-run-v1",
        "beasts: kyntraze-beasts-v1",
        "arena: kyntraze-arena-v1",
        "arenaGoals: kyntraze-arena-goals-v1",
        "nexus: kyntraze-nexus-v1",
        "bonds: kyntraze-bonds-v1",
        "nemesis: kyntraze-nemesis-v1",
        "mastery: kyntraze-mastery-v1",
        "access: kyntraze-access-v1",
        "legendsOnline: kyntraze-legends-online-record",
      ]
    `);
    const all = Object.values(STORES).flatMap(k => [k.normal, k.unlockall, k.qa]);
    expect(new Set(all).size).toBe(all.length);
  });
});
