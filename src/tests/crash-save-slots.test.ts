import { beforeEach, describe, expect, it } from 'vitest';
import { ATTACK_SLOTS, attackSlotFree, attackSlots, attackersNow } from '../sim/attackSlots';
import { exportSaveFile, loadSave, migrateSave, readSaveFile, SAVE_KEY, storeSave } from '../sim/SaveSystem';
import { addEnemy } from '../sim/EntityRegistry';
import { Simulation } from '../sim/Simulation';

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
const withMarks = (n: number) => {
  const s = migrateSave(null);
  return { ...s, meta: { ...s.meta, marks: n } };
};

describe('Rush save backup', () => {
  it('keeps the previous save and falls back to it when the main one is damaged', () => {
    storeSave(withMarks(10));
    storeSave(withMarks(20));
    expect(loadSave().meta.marks).toBe(20);
    for (const broken of ['{"version":1,"met', 'null', '[]', '7']) {
      store.set(SAVE_KEY, broken);
      expect(loadSave().meta.marks).toBe(10);
      expect(store.get(`${SAVE_KEY}.corrupt`)).toBe(broken);
    }
  });
  it('a damaged save never replaces the good backup', () => {
    storeSave(withMarks(10));
    storeSave(withMarks(20));
    store.set(SAVE_KEY, '{broken');
    storeSave(withMarks(30));
    expect(JSON.parse(store.get(`${SAVE_KEY}.bak`)!).meta.marks).toBe(10);
    expect(loadSave().meta.marks).toBe(30);
  });
  it('restores from the backup when the main save is gone', () => {
    storeSave(withMarks(10));
    storeSave(withMarks(20));
    store.delete(SAVE_KEY);
    expect(loadSave().meta.marks).toBe(10);
  });
});

describe('Rush save file', () => {
  it('round-trips', () => {
    const s = withMarks(55),
      r = readSaveFile(exportSaveFile(s));
    expect('save' in r && r.save).toEqual(migrateSave(JSON.parse(JSON.stringify(s))));
  });
  it('refuses other files, damaged files and preview files', () => {
    const preview = JSON.stringify({ ...JSON.parse(exportSaveFile(withMarks(5))), profile: 'preview' });
    for (const t of ['', '{', '[]', '{"version":1}', '{"app":"kyntraze-rush","save":{}}', 'x'.repeat(1_000_001), preview])
      expect(readSaveFile(t)).toHaveProperty('error');
  });
});

describe('attack slots', () => {
  const crowd = (n: number, time: number) => {
    const sim = new Simulation(3),
      s = sim.state;
    s.enemies = [];
    s.time = time;
    s.encounter.forced = true as never;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      addEnemy(s, {
        kind: 'pursuer',
        x: s.player.x + Math.cos(a) * 80,
        y: s.player.y + Math.sin(a) * 80,
        hp: 1e6,
        maxHp: 1e6,
        speed: 74,
        radius: 17,
        damage: 10,
        touchCooldown: 0,
      });
    }
    return sim;
  };
  it('grows with the run up to its ceiling', () => {
    const s = new Simulation(1).state;
    s.enemies = [];
    s.time = 0;
    expect(attackSlots(s)).toBe(ATTACK_SLOTS.base);
    s.time = 400;
    expect(attackSlots(s)).toBe(ATTACK_SLOTS.base + 2);
    s.time = 5000;
    expect(attackSlots(s)).toBe(ATTACK_SLOTS.max);
  });
  it('a crowd never attacks past the limit, yet everyone gets a turn', () => {
    const sim = crowd(16, 0),
      s = sim.state,
      took = new Set<number>();
    let most = 0;
    for (let i = 0; i < 60 * 25; i++) {
      s.player.hp = s.player.maxHp;
      s.time = Math.min(s.time, 100);
      s.phase = 'running';
      for (const e of s.enemies) e.hp = e.maxHp;
      sim.step(1 / 60, { x: 0, y: 0, dash: false, q: false, f: false });
      most = Math.max(most, attackersNow(s));
      for (const e of s.enemies) if (e.mode === 'windup') took.add(e.id);
    }
    expect(most).toBe(ATTACK_SLOTS.base);
    expect(took.size).toBeGreaterThanOrEqual(16);
    expect(typeof attackSlotFree(s)).toBe('boolean');
  });
});
