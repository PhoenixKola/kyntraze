import { describe, expect, it } from 'vitest';
import {
  addBond,
  addToRoster,
  canRelease,
  deferEvolution,
  equipMove,
  evolve,
  evolutionReady,
  gainXp,
  makeCreature,
  moveToStorage,
  moveToTeam,
  newJournal,
  refreshEvolution,
  release,
  STORAGE_MAX,
  TEAM_MAX,
} from '../../beasts/core/progress';
import { LEVEL_CAP, maxHp, xpToNext } from '../../beasts/core/stats';

describe('beasts progress', () => {
  it('levels up across several levels and never passes the cap', () => {
    const j = newJournal('T');
    const c = makeCreature(j, 'cinderling', 5, 'starter');
    const ev = gainXp(c, 5000, 'haven');
    expect(ev.filter(e => e.k === 'level').length).toBeGreaterThan(3);
    expect(c.level).toBeLessThanOrEqual(LEVEL_CAP);
    gainXp(c, 1e9, 'haven');
    expect(c.level).toBe(LEVEL_CAP);
    expect(c.xp).toBe(0);
    expect(xpToNext(LEVEL_CAP)).toBe(Infinity);
  });
  it('keeps at most four equipped techniques but remembers all known', () => {
    const j = newJournal('T');
    const c = makeCreature(j, 'shardmole', 1, 'haven');
    gainXp(c, 1e6, 'haven');
    expect(c.moves.length).toBeLessThanOrEqual(4);
    expect(c.known.length).toBeGreaterThanOrEqual(c.moves.length);
    const other = c.known.find(m => !c.moves.includes(m));
    if (other) {
      expect(equipMove(c, 0, other)).toBe(true);
      expect(c.moves[0]).toBe(other);
    }
    expect(equipMove(c, 0, 'not-a-move')).toBe(false);
  });
  it('level evolutions can be deferred and resumed; zone and bond conditions are honoured', () => {
    const j = newJournal('T');
    const z = makeCreature(j, 'zephyrlet', 14, 'spire');
    expect(evolutionReady(z, 'haven')).toBeNull();
    expect(evolutionReady(z, 'spire')).toBe('stormsail');
    expect(refreshEvolution(z, 'spire')).toBe('stormsail');
    const f = makeCreature(j, 'flintusk', 15, 'quarry');
    expect(evolutionReady(f, 'quarry')).toBeNull();
    addBond(f, 25);
    expect(evolutionReady(f, 'quarry')).not.toBeNull();
    deferEvolution(z);
    expect(z.evoReady).toBe(true);
    const hp = z.hp;
    const r = evolve(j, z);
    expect(r.ok).toBe(true);
    expect(z.species).toBe('stormsail');
    expect(z.hp).toBeGreaterThan(0);
    expect(z.hp).toBeLessThanOrEqual(maxHp(z));
    expect(hp).toBeGreaterThan(0);
    expect(j.owned.stormsail).toBe(1);
  });
  it('team holds four, storage sixty, then the roster is full', () => {
    const j = newJournal('T');
    for (let i = 0; i < TEAM_MAX + STORAGE_MAX; i++) addToRoster(j, makeCreature(j, 'reedling', 3, 'canopy'));
    expect(j.team.length).toBe(TEAM_MAX);
    expect(j.storage.length).toBe(STORAGE_MAX);
    expect(addToRoster(j, makeCreature(j, 'reedling', 3, 'canopy'))).toBe('full');
  });
  it('release and storage safeguards keep an able creature on the team', () => {
    const j = newJournal('T');
    const a = makeCreature(j, 'cinderling', 5, 'starter');
    addToRoster(j, a);
    expect(canRelease(j, a.uid).ok).toBe(false);
    expect(moveToStorage(j, a.uid)).toBe(false);
    const b = makeCreature(j, 'reedling', 5, 'canopy');
    addToRoster(j, b);
    expect(moveToStorage(j, b.uid)).toBe(true);
    expect(moveToTeam(j, b.uid)).toBe(true);
    b.lock = true;
    expect(release(j, b.uid)).toBe(false);
    b.lock = false;
    expect(release(j, b.uid)).toBe(true);
    a.hp = 0;
    const c = makeCreature(j, 'duskbell', 5, 'rift');
    addToRoster(j, c);
    expect(canRelease(j, c.uid).ok).toBe(false);
  });
});
