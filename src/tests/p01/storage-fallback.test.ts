import { afterEach, describe, expect, it, vi } from 'vitest';

type Store = Map<string, string>;
const fakeStorage = (data: Store, opts: { refuseWrites?: boolean } = {}) => ({
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (opts.refuseWrites) {
      const e = new Error('QuotaExceededError');
      e.name = 'QuotaExceededError';
      throw e;
    }
    data.set(k, v);
  },
  removeItem: (k: string) => {
    data.delete(k);
  },
  key: () => null,
  length: 0,
  clear: () => data.clear(),
});
const blocked = () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('denied', 'SecurityError');
    },
  });
};
const install = (s: unknown) => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: s, writable: true });
};
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
/** a fresh module graph each time, so the page-wide overlay starts empty like a new page */
const fresh = async () => {
  vi.resetModules();
  return {
    core: await import('../../core/profileStore'),
    bonds: await import('../../bonds/profile'),
    nexus: await import('../../nexus/save/profile'),
  };
};

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  vi.unstubAllGlobals();
});

describe('P01 closeout F: storage fallback keeps one honest, page-wide volatile store', () => {
  it('blocked storage: a write reports failure, yet later reads through new adapter instances see it (bonds, nexus)', async () => {
    blocked();
    const { core, bonds, nexus } = await fresh();
    const b = bonds.loadBond();
    const changed = { ...b, ledger: ['evt-1', 'evt-2'] };
    expect(bonds.saveBond(changed)).toBe(false);
    expect(bonds.loadBond()).toEqual(changed);
    const p = nexus.loadProfile();
    expect(nexus.saveProfile({ ...p, welcomed: true, appearance: 2 })).toBe(false);
    expect(nexus.loadProfile()).toMatchObject({ welcomed: true, appearance: 2 });
    expect(core.hasVolatileWrites()).toBe(true);
  });
  it('full storage: stored progress is still read, never replaced by an empty fallback; the new value is session-only', async () => {
    const data: Store = new Map();
    install(fakeStorage(data));
    let mods = await fresh();
    const saved = { ...mods.nexus.loadProfile(), appearance: 1, welcomed: true };
    expect(mods.nexus.saveProfile(saved)).toBe(true);
    const raw = [...data.entries()];
    install(fakeStorage(data, { refuseWrites: true }));
    mods = await fresh();
    expect(mods.nexus.loadProfile().appearance).toBe(1);
    expect(mods.nexus.saveProfile({ ...saved, appearance: 2 })).toBe(false);
    expect(mods.nexus.loadProfile().appearance).toBe(2);
    expect([...data.entries()]).toEqual(raw);
  });
  it('recovery: once storage accepts writes again the value is persisted and the overlay entry is dropped', async () => {
    const data: Store = new Map(),
      s = fakeStorage(data, { refuseWrites: true });
    install(s);
    const { core } = await fresh();
    const kv = core.browserKV();
    expect(() => kv.setItem('k', '1')).toThrow();
    expect(kv.getItem('k')).toBe('1');
    expect(data.has('k')).toBe(false);
    install(fakeStorage(data));
    kv.setItem('k', '2');
    expect(data.get('k')).toBe('2');
    expect(core.browserKV().getItem('k')).toBe('2');
    expect(core.hasVolatileWrites()).toBe(false);
    kv.removeItem('k');
    expect(kv.getItem('k')).toBeNull();
  });
  it('a deletion made while storage is unreachable keeps the stored value hidden for the session, also once storage returns (P07 M1)', async () => {
    const data: Store = new Map([['k', 'old']]);
    blocked();
    const { core } = await fresh();
    const kv = core.browserKV();
    kv.removeItem('k');
    expect(kv.getItem('k')).toBeNull();
    expect(core.hasVolatileWrites()).toBe(true); // not durable: the notice stays honest
    install(fakeStorage(data));
    expect(kv.getItem('k')).toBeNull(); // storage is back: the deleted value does not resurface
    kv.removeItem('k');
    expect(data.has('k')).toBe(false);
    expect(core.hasVolatileWrites()).toBe(false); // a later delete persists and clears the marker
  });
  it('normal, unlock-all and QA keys never share a value in the overlay', async () => {
    blocked();
    const { core } = await fresh();
    const kv = core.browserKV();
    const keys = { normal: 'kyntraze-x', unlockall: 'kyntraze-x-unlockall', qa: 'kyntraze-x-qa' };
    for (const [v, k] of Object.entries(keys)) {
      try {
        kv.setItem(k, v);
      } catch {
        /* refused: kept in memory */
      }
    }
    for (const [v, k] of Object.entries(keys)) expect(kv.getItem(k)).toBe(v);
  });
});
