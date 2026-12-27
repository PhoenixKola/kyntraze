import { describe, expect, it } from 'vitest';
import { ENCOUNTERS, HERO_IDS } from '../../tactics/content';
import { ITEMS, ITEM_IDS } from '../../tactics/content/items';
import { createDrill, drillMoves, nextBlow } from '../../tactics/core/drill';
import { BattleController, DEFAULT_SETTINGS } from '../../tactics/presentation/BattleController';
import { blankProfile, sanitiseProfile, SETS, type Profile } from '../../tactics/progression/profile';
import { saveSet, setsOf, wearSet, wearsSet } from '../../tactics/progression/sets';

describe('timing trainer', () => {
  it('every attack it offers, in every fight and for every hero, really asks for an answer', () => {
    let n = 0;
    for (const enc of Object.keys(ENCOUNTERS))
      for (const mv of drillMoves(enc))
        for (const hero of n++ % 5 ? [HERO_IDS[n % HERO_IDS.length]] : HERO_IDS) {
          const s = createDrill(enc, 3, hero, mv);
          for (let i = 0; i < 3; i++) {
            expect(s.pending?.kinds.length, `${enc} ${mv.ability} ${hero}`).toBeGreaterThan(0);
            expect(s.pending!.ability).toBe(mv.ability);
            nextBlow(s, mv.ability);
            expect(s.actors.every(a => a.hp === a.maxHp && !a.statuses.length)).toBe(true);
          }
        }
    expect(n).toBeGreaterThan(20);
  });
  it('counts blow after blow without ever ending or asking for a command', () => {
    const mv = { ...drillMoves('patrol')[0], kind: 'dodge' as const },
      c = new BattleController('patrol', 5, { ...DEFAULT_SETTINGS, timing: 'auto' }, { party: ['kai'], drill: mv }, {});
    c.ready();
    for (let i = 0; i < 4000 && c.drill!.blows < 6; i++) {
      if (c.mode === 'presenting') {
        c.pull();
        c.presented();
      } else if (!c.prompt?.live) c.cueStarted();
      else if (c.prompt.elapsed > 200) c.pressReaction(mv.kind);
      else c.tick(50);
      expect(c.mode).not.toBe('command');
      expect(c.mode).not.toBe('over');
    }
    expect(c.drill!.blows).toBeGreaterThanOrEqual(6);
    expect(c.drill!.beats).toBe(c.drill!.blows);
    expect(Math.abs(c.drill!.last!.ms)).toBeLessThan(200);
  });
});

describe('gear sets', () => {
  const rich = (): Profile => {
    const p = blankProfile();
    p.inventory = ITEM_IDS.map((item, i) => ({ ...p.inventory[0], uid: i + 1, item }));
    return p;
  };
  const uidOf = (p: Profile, slot: string, n = 0) =>
    p.inventory.filter(o => ITEMS[o.item].slot === slot && ITEMS[o.item].level <= 1)[n]?.uid ?? null;
  it('puts a saved set on, takes a piece from whoever wears it, and leaves out what was sold', () => {
    let p = rich();
    const slot = ITEMS[p.inventory.find(o => ITEMS[o.item].level <= 1)!.item].slot,
      uid = uidOf(p, slot);
    p.heroes.kai.gear[slot] = uid;
    let d = saveSet(p, 'kai', 0);
    expect(d.ok).toBe(true);
    if (d.ok) p = d.profile;
    p = structuredClone(p);
    p.heroes.kai.gear[slot] = null;
    p.heroes.ren.gear[slot] = uid;
    expect(wearsSet(p, 'kai', setsOf(p, 'kai')[0]!)).toBe(false);
    d = wearSet(p, 'kai', 0);
    if (!d.ok) throw new Error(d.reason);
    expect(d.profile.heroes.kai.gear[slot]).toBe(uid);
    expect(d.profile.heroes.ren.gear[slot]).toBeNull();
    const sold = structuredClone(p);
    sold.inventory = sold.inventory.filter(o => o.uid !== uid);
    d = wearSet(sold, 'kai', 0);
    expect(d.ok && d.profile.heroes.kai.gear[slot]).toBeNull();
    expect(wearSet(p, 'kai', 1).ok).toBe(false);
    expect(saveSet(p, 'kai', SETS).ok).toBe(false);
  });
  it('survives a save, and an old save without sets stays as it was', () => {
    const d = saveSet(rich(), 'vex', 2);
    if (!d.ok) throw new Error(d.reason);
    const back = sanitiseProfile(JSON.parse(JSON.stringify(d.profile)));
    expect(setsOf(back, 'vex')[2]).toEqual(setsOf(d.profile, 'vex')[2]);
    expect('sets' in sanitiseProfile(blankProfile())).toBe(false);
    expect(() => sanitiseProfile({ ...blankProfile(), sets: { kai: 'x', nobody: [1, { a: 2 }] } } as never)).not.toThrow();
  });
});
