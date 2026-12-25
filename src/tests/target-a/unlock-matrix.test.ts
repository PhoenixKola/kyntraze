import { afterEach, describe, expect, it, vi } from 'vitest';
import { activeRegistry } from '../../characters/resolve';
import { hasLegacyRushKit, UNLOCK_ALL_PROGRESS } from '../../sim/heroProgress';
import { SAVE_KEY, loadSave, migrateSave, storeSave, withEverythingUnlocked } from '../../sim/SaveSystem';
import { COSMETICS, OUTFITS } from '../../b22/cosmetics';
import { MILESTONES as B22_MILESTONES } from '../../b22/mastery';
import { RELICS } from '../../b22/relics';
import { BRANCHES } from '../../b22/branches';
import { LEGENDARIES } from '../../b22/legendary';
import { STORY } from '../../b22/story';
import { CHRONICLES } from '../../b31/chronicles';
import { BOSS_KINDS } from '../../content/enemies';
import { ARENA_IDS } from '../../content/arenas';
import { MASTERY, UNLOCKS } from '../../content/meta';
import { RIVAL_IDS } from '../../nemesis/types';
import { blankNemesis, crestsOf, veteranOpen } from '../../nemesis/ledger';
import { companionIds } from '../../bonds/model';
import { BOND_ARTS, artsOfCompanion } from '../../bonds/arts';
import { blankProfile as blankBonds, effectiveStage } from '../../bonds/profile';
import { MILESTONES as CV_MILESTONES, unlockedArenas, unlockedBanners, unlockedCrests } from '../../convergence/core/progress';
import { CARDS } from '../../legends/content/cards';
import { blankSave as blankLegends } from '../../legends/save/save';
import { collected } from '../../legends/collection/economy';
import { HERO_IDS as TACTICS_HEROES } from '../../tactics/content/index';
import { ITEMS } from '../../tactics/content/items';
import { MILESTONES as TX_MILESTONES } from '../../tactics/content/contracts';
import { unlockedNewGame } from '../../tactics/save/unlockAll';
import { SPECIES } from '../../beasts/content/species';
import { OPPONENTS } from '../../beasts/content/opponents';
import { fixtureJournal, refreshFixture } from '../../beasts/core/session';
import { COSMETICS as ARENA_COSMETICS, MILESTONES as ARENA_MILESTONES } from '../../arena/content/progression';
import { DRILLS } from '../../arena/core/drills';
import { blankProfile as blankArena, fixtureProfile } from '../../arena/save/save';
import { GAME_IDS } from '../../nexus/registry';
import { previewStatus, readBeastIds, readEarnedForms } from '../../nexus/status';

/* Pass A5 content completeness matrix: one row per content family. Each row reads the canonical inventory from the game's own registry (never a hardcoded total),
   applies that game's ?unlock=all projection, and checks every item is open there while a fresh normal profile keeps its locks. */
const rush = () => withEverythingUnlocked(migrateSave(null)),
  fresh = () => migrateSave(null);
const noKV = { getItem: () => null };

describe('A5 unlock-all matrix', () => {
  it('Rush: every registered hero reaches its last form; legacy kits use the all-forms path', () => {
    const s = rush(),
      heroes = activeRegistry().forMode('rush');
    expect(heroes.length).toBeGreaterThan(0);
    for (const c of heroes) {
      if (hasLegacyRushKit(c.id)) expect(UNLOCK_ALL_PROGRESS.heroStage).toBeGreaterThanOrEqual(c.forms.length - 1);
      else {
        expect(s.earned?.[c.id]).toBe(c.forms.length - 1);
        expect(fresh().earned?.[c.id] ?? 0).toBe(0);
      }
    }
    expect(s.unlocks).toMatchObject({ cometheart: true, stillfire: true });
    expect(s.b22!.vexForms).toEqual([true, true]);
    expect(s.b22!.renF2 && s.b22!.soraF2).toBe(true);
  });
  it('Rush: outfits, cosmetics, codex entries, Chronicles, story chapters and mastery milestones', () => {
    const b = rush().b22!,
      f = fresh().b22!;
    for (const id of [...OUTFITS.map(o => o.id), ...COSMETICS.map(c => c.id)]) expect(b.owned).toContain(id);
    expect(OUTFITS.filter(o => o.unlock.kind !== 'default').every(o => !f.owned.includes(o.id))).toBe(true);
    expect(b.seen.relics).toEqual(RELICS.map(r => r.id));
    expect(b.seen.branches).toEqual(BRANCHES.map(x => x.id));
    expect(b.seen.legends).toEqual(LEGENDARIES.map(l => l.id));
    expect(b.seen.bosses).toEqual([...BOSS_KINDS]);
    expect(b.chronicles!.done).toEqual(CHRONICLES.map(c => c.id));
    expect((f.chronicles?.done ?? []).length).toBe(0);
    for (const c of STORY) expect(b.story.done).toContain(c.n);
    for (const m of B22_MILESTONES) expect(b.mastery[m.id]).toBe(true);
  });
  it('Rush: boons, contracts and crests in the vault; every arena mastery path', () => {
    const m = rush().meta,
      f = fresh().meta;
    expect([...m.owned].sort()).toEqual(UNLOCKS.map(u => u.id).sort());
    expect(f.owned.length).toBeLessThan(UNLOCKS.length);
    for (const a of ARENA_IDS) for (const d of MASTERY[a]) expect(m.mastery[`${a}.${d.id}`]).toBe(true);
  });
  it('Nemesis: every rival opens Veteran and previews its codex, crest and banner; normal stays earned-only', () => {
    const p = blankNemesis();
    for (const id of RIVAL_IDS) {
      expect(veteranOpen(p, id, true)).toBe(true);
      expect(crestsOf(p, id, true)).toEqual({ codex: true, crest: true, banner: true });
      expect(veteranOpen(p, id, false)).toBe(false);
      expect(crestsOf(p, id, false)).toEqual({ codex: false, crest: false, banner: false });
    }
  });
  it('Bonds: every published companion opens Stage III and owns its Bond Arts', () => {
    const p = blankBonds(),
      ids = companionIds();
    expect(ids.length).toBe(activeRegistry().published.length);
    for (const id of ids) {
      expect(effectiveStage(p, id, true)).toBe(3);
      expect(effectiveStage(p, id, false)).toBe(1);
    }
    expect(BOND_ARTS.length).toBeGreaterThan(0);
    for (const a of BOND_ARTS) expect(ids).toContain(a.companion);
    for (const id of ids) expect(artsOfCompanion(id).length).toBeGreaterThan(0);
  });
  it('Convergence: every arena, banner and crest reward', () => {
    const arenas = CV_MILESTONES.filter(m => m.reward.kind === 'arena'),
      banners = CV_MILESTONES.filter(m => m.reward.kind === 'banner'),
      crests = CV_MILESTONES.filter(m => m.reward.kind === 'crest');
    for (const m of arenas) {
      expect(unlockedArenas([], true)).toContain(m.reward.id);
      expect(unlockedArenas([], false)).not.toContain(m.reward.id);
    }
    for (const m of banners) expect(unlockedBanners([], true)).toContain(m.reward.id);
    for (const m of crests) expect(unlockedCrests([], true)).toContain(m.reward.id);
  });
  it('Legends: the whole card registry is owned', () => {
    expect(collected(blankLegends(), true)).toBe(CARDS.length);
    expect(collected(blankLegends(), false)).toBeLessThan(CARDS.length);
  });
  it('Tactics: every registered hero at full growth, every item and milestone', () => {
    const { profile } = unlockedNewGame('normal');
    for (const h of TACTICS_HEROES) expect(profile.heroes[h].xp).toBeGreaterThan(0);
    for (const item of Object.keys(ITEMS)) expect(profile.inventory.some(o => o.item === item)).toBe(true);
    expect([...profile.milestones].sort()).toEqual(TX_MILESTONES.map(m => m.id).sort());
  });
  it('Beasts: the fixture owns every species and has met every opponent; an older preview journal is topped up', () => {
    const j = fixtureJournal();
    for (const s of SPECIES) expect(j.owned[s.id], s.id).toBeTruthy();
    for (const o of OPPONENTS.filter(x => x.kind !== 'rematch')) expect(j.beaten).toContain(o.id);
    const stale = fixtureJournal(),
      gone = SPECIES[SPECIES.length - 1].id;
    delete stale.owned[gone];
    stale.beaten = stale.beaten.slice(1);
    const up = refreshFixture(stale);
    expect(up.owned[gone]).toBeTruthy();
    for (const o of OPPONENTS.filter(x => x.kind !== 'rematch')) expect(up.beaten).toContain(o.id);
  });
  it('Arena: every cosmetic, milestone and academy drill', () => {
    const p = fixtureProfile();
    expect([...p.owned].sort()).toEqual(ARENA_COSMETICS.map(c => c.id).sort());
    for (const m of ARENA_MILESTONES) expect(p.milestones[m.id]).toBeTruthy();
    for (const d of DRILLS) expect(p.drills[d.id]?.medal).toBe(3);
    expect(Object.keys(blankArena().drills ?? {}).length).toBe(0);
  });
  it('Nexus: every district previews, every hero shows its last form, sanctuary visitors are real species', () => {
    const st = previewStatus();
    for (const g of GAME_IDS) expect(st[g].state).toBe('preview');
    const forms = readEarnedForms(noKV, { preview: true });
    for (const c of activeRegistry().forMode('nexus')) expect(forms[c.id]).toBe(c.forms.length - 1);
    const ids = readBeastIds(noKV, { preview: true });
    expect(ids.length).toBe(4);
    for (const id of ids) expect(SPECIES.some(s => s.id === id)).toBe(true);
    expect(readBeastIds(noKV, {})).toEqual([]);
  });
});

describe('A5 storage isolation', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('a preview session never changes the normal Rush save, byte for byte', () => {
    const mem = new Map<string, string>(),
      ls = {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, v),
        removeItem: (k: string) => void mem.delete(k),
        key: () => null,
        length: 0,
        clear: () => mem.clear(),
      };
    const normal = JSON.stringify({ ...fresh(), hero: 'ren' });
    mem.set(SAVE_KEY, normal);
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('location', { search: '?unlock=all' });
    const s = loadSave();
    expect(s.b22!.owned.length).toBeGreaterThanOrEqual(OUTFITS.length);
    expect(storeSave({ ...s, hero: 'astra' })).toBe(true);
    expect(mem.get(SAVE_KEY)).toBe(normal);
    vi.stubGlobal('location', { search: '' });
    const back = loadSave();
    expect(back.hero).toBe('ren');
    expect(back.b22!.owned.filter(id => OUTFITS.some(o => o.id === id && o.unlock.kind !== 'default'))).toEqual([]);
  });
});
