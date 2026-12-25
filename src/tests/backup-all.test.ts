import { beforeEach, describe, expect, it } from 'vitest';
import { exportAll, kept, PARTS, readAll } from '../app/backup';
import { loadSave, migrateSave } from '../sim/SaveSystem';
import { blankNemesis, loadNemesis, saveNemesis } from '../nemesis/ledger';
import { blankRecord, loadRecord, masteryKey, saveRecord } from '../sim/mastery/records';
import { blankProfile, loadProfile, profileKey, saveProfile } from '../nexus/save/profile';
import { blankProfile as blankBonds, saveBond } from '../bonds/profile';
import * as tactics from '../tactics/save/save';
import * as legends from '../legends/save/save';
import * as cv from '../convergence/save/save';
import * as arena from '../arena/save/save';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
});
const rush = (marks: number) => {
  const s = migrateSave(null);
  return { ...s, meta: { ...s.meta, marks } };
};
const fill = () => {
  saveNemesis({ ...blankNemesis(), seen: { codex: true } });
  saveRecord({ ...blankRecord(), invite: true });
  saveProfile({ ...blankProfile(), welcomed: true });
  saveBond({ ...blankBonds(), seen: { intro: true } });
  tactics.writeSave(tactics.browserKV(), tactics.blankSave(), tactics.activeKey());
  legends.writeSave(legends.browserKV(), legends.blankSave());
  cv.writeProfile(cv.browserKV(), cv.blankProfile());
  arena.writeProfile(arena.browserKV(), { ...arena.blankProfile() });
};
describe('one file for every game', () => {
  it('carries every store to an empty browser', () => {
    fill();
    const file = exportAll(rush(77)),
      was = new Map(store),
      names = kept();
    expect(names).toHaveLength(8);
    store.clear();
    const r = readAll(file);
    if ('error' in r) throw new Error(r.error);
    expect(store.size).toBe(0);
    expect(r.names).toEqual(names);
    expect(r.damaged).toEqual([]);
    expect(r.apply()).toEqual([]);
    expect(loadSave().meta.marks).toBe(77);
    for (const p of PARTS) if (was.has(p.key())) expect(JSON.parse(store.get(p.key())!)).toEqual(JSON.parse(was.get(p.key())!));
  });
  it('a damaged part is named and left alone, the rest is applied; a store missing from the file is kept', () => {
    fill();
    const f = JSON.parse(exportAll(rush(5)));
    f.parts.rivals = { v: 99 };
    delete f.parts.mastery;
    const r = readAll(JSON.stringify(f));
    if ('error' in r) throw new Error(r.error);
    expect(r.damaged).toEqual(['Rival Hunt']);
    r.apply();
    expect(loadNemesis().seen.codex).toBe(true);
    expect(loadRecord().invite).toBe(true);
  });
  it('still reads a Rush-only file and refuses others', () => {
    const only = JSON.parse(exportAll(rush(9)));
    delete only.parts;
    const r = readAll(JSON.stringify(only));
    expect('save' in r && r.save.meta.marks).toBe(9);
    for (const t of ['', '[]', '{"parts":{}}', 'x'.repeat(4_000_001)]) expect(readAll(t)).toHaveProperty('error');
  });
});
describe('Mastery and Nexus keep a backup', () => {
  it('falls back to the previous good copy', () => {
    saveRecord({ ...blankRecord(), invite: true });
    saveRecord({ ...blankRecord(), invite: true, dojo: {} });
    store.set(masteryKey(), '{"v":1,');
    expect(loadRecord().invite).toBe(true);
    saveProfile({ ...blankProfile(), welcomed: true });
    saveProfile({ ...blankProfile(), welcomed: true, avatar: 'ren' });
    store.set(profileKey(), 'null');
    expect(loadProfile().welcomed).toBe(true);
  });
});
