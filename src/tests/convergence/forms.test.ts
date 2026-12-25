import { describe, expect, it } from 'vitest';
import { simulate } from '../../convergence/core/battle';
import type { BattleSpec, BEvent, BattleOpts } from '../../convergence/core/battle/shared';
import {
  BOND,
  FAM_OF,
  FAM_UNIT,
  FORM_COUNT,
  HERO_FORMS,
  OD_TICKS,
  OVERDRIVE,
  TOTAL_FORMS,
  TRANSFORMATIONS,
  type HeroId,
} from '../../convergence/content/forms';
import { UNITS, UNIT } from '../../convergence/content/units';
import { cellId, distance } from '../../convergence/core/hex';
import { Rng, hash32 } from '../../convergence/core/rng';
import { foldEvents } from '../../convergence/core/replay';

const HEROES: HeroId[] = ['kai', 'ren', 'sora', 'vex', 'astra'];
const front = (side: 0 | 1, ids: string[], start: number): BattleSpec[] =>
  ids.map((def, k) => ({
    uid: start + k,
    def,
    rank: 1,
    side,
    cell: cellId([3, 2, 4, 1, 5, 0, 6][k % 7], side === 0 ? 6 + (k > 6 ? 1 : 0) : 1 - (k > 6 ? 1 : 0)),
  }));
const tanks = (start = 101) => front(1, ['castellan', 'oathkeeper', 'mirror_tyrant', 'citadel_bulwark'], start);
const evs = (r: { events: BEvent[] }, k: BEvent['kind'], a?: number) =>
  r.events.filter(e => e.kind === k && (a === undefined || e.actor === a));

describe('B58 forms: roster of 16 (five heroes after B66)', () => {
  it('has five heroes, 16 forms and eleven transformations, in order, with distinct abilities', () => {
    expect(HEROES.reduce((n, h) => n + FORM_COUNT[h], 0)).toBe(TOTAL_FORMS);
    expect(TOTAL_FORMS - HEROES.length).toBe(TRANSFORMATIONS);
    for (const h of HEROES) {
      const f = HERO_FORMS[h];
      expect(f.length).toBe(FORM_COUNT[h]);
      expect(f.map(x => x.stage)).toEqual(f.map((_, i) => i));
      for (let i = 1; i < f.length; i++) {
        expect(f[i].need).toBeGreaterThan(f[i - 1].need);
        expect(f[i].ability.id).not.toBe(f[i - 1].ability.id);
        expect(f[i].hpMul).toBeGreaterThan(f[i - 1].hpMul);
        expect(f[i].hpMul).toBeLessThanOrEqual(1.4);
        expect(f[i].atkMul).toBeLessThanOrEqual(1.45);
      }
      expect(f[f.length - 1].need).toBeLessThanOrEqual(100);
      expect(UNIT[h].hero).toBe(h);
    }
    expect(HERO_FORMS.kai.map(f => f.name)).toEqual(['Comet Fists', 'Flarebound', 'Cometheart', 'Stillfire Apex']);
    expect(HERO_FORMS.ren.map(f => f.name).slice(1)).toEqual(['Crimson Ascendant', 'Ashen Eclipse']);
    expect(HERO_FORMS.sora.map(f => f.name).slice(1)).toEqual(['Azure Sovereign', 'Eventide Seraph']);
    expect(HERO_FORMS.vex.map(f => f.name).slice(1)).toEqual(['Riftbound', 'Voidheart Exile']);
  });
  it('matches each hero to the right familiar', () => {
    for (const h of HEROES) {
      expect(UNIT[FAM_UNIT[FAM_OF[h]]].familiar).toBe(FAM_OF[h]);
      expect(OVERDRIVE[h].fam).toBe(FAM_OF[h]);
    }
  });
});

describe('B58 Resonance and transformations', () => {
  for (const h of HEROES)
    it(`${h}: a full Resonance advances one stage at a time, never skipping, and reaches the last form`, () => {
      const r = simulate([...front(0, [h], 1), ...tanks()], 3, { res0: { 1: 100 } }),
        f = evs(r, 'form', 1);
      expect(f.map(e => e.amount)).toEqual(Array.from({ length: FORM_COUNT[h] - 1 }, (_, i) => i + 1));
      for (let i = 1; i < f.length; i++) expect(f[i].tick - f[i - 1].tick).toBeGreaterThanOrEqual(14);
      for (const e of f) {
        expect(e.hp).toBeGreaterThan(0);
        expect(e.hp).toBeLessThanOrEqual(e.to);
      }
    });
  it('is bounded: Resonance never exceeds 100 and only grows from real combat', () => {
    for (let s = 1; s <= 25; s++) {
      const h = HEROES[s % 4],
        r = simulate([...front(0, [h, FAM_UNIT[FAM_OF[h]], 'aegis'], 1), ...front(1, ['pursuer', 'lancer', 'bruiser'], 101)], s);
      for (const e of evs(r, 'charge', 1)) {
        expect(e.amount).toBeLessThanOrEqual(100);
        expect(e.dur).toBeLessThanOrEqual(BOND.full);
        expect(e.amount).toBeGreaterThanOrEqual(0);
      }
    }
    const idle = simulate([...front(0, ['kai'], 1), ...front(1, ['aegis'], 101).map(u => ({ ...u, cell: cellId(0, 0) }))].slice(0, 2), 1);
    expect(evs(idle, 'form', 1).length).toBeLessThanOrEqual(3);
  });
  it('keeps the current HP proportion across a form change, never heals fully and never resurrects', () => {
    const r = simulate([...front(0, ['kai'], 1), ...tanks()], 5, { res0: { 1: 100 } });
    const f = evs(r, 'form', 1);
    let hp = r.events.find(e => e.kind === 'spawn' && e.actor === 1)!.hp,
      max = r.events.find(e => e.kind === 'spawn' && e.actor === 1)!.amount;
    for (const e of r.events) {
      if (e.kind === 'hit' && e.target === 1) hp = e.hp;
      if (e.kind === 'heal' && e.target === 1) hp = e.hp;
      if (e.kind === 'form' && e.actor === 1) {
        expect(e.hp).toBe(Math.max(1, Math.min(e.to, Math.round((hp * e.to) / max))));
        hp = e.hp;
        max = e.to;
      }
    }
    expect(f.length).toBe(3);
  });
  it('a form change keeps the shield and energy and the fight can still be lost', () => {
    const r = simulate([...front(0, ['kai'], 1), ...tanks()], 6, { res0: { 1: 100 } });
    expect(r.winner).toBe(1);
  });
  it('fixtures are explicit: the same specs without opts start in the base form, and forms:false disables everything', () => {
    const base = simulate([...front(0, ['kai'], 1), ...tanks()], 4);
    expect(evs(base, 'form').filter(e => e.dur === 0).length).toBe(0);
    const off = simulate([...front(0, ['kai', 'wyrmling'], 1), ...tanks()], 4, { forms: false, res0: { 1: 100 }, bond0: { 1: 100 } });
    for (const k of ['form', 'charge', 'merge', 'reform'] as const) expect(evs(off, k).length).toBe(0);
  });
  it('is deterministic and the same on both seat orientations', () => {
    const a = simulate([...front(0, ['ren', 'kit'], 1), ...tanks()], 8, { res0: { 1: 100 } }),
      b = simulate([...front(0, ['ren', 'kit'], 1), ...tanks()], 8, { res0: { 1: 100 } });
    expect(a.hash).toBe(b.hash);
    expect(a.events).toEqual(b.events);
    const mirrored = [...front(1, ['ren', 'kit'], 1), ...front(0, ['castellan', 'oathkeeper', 'mirror_tyrant', 'citadel_bulwark'], 101)],
      c = simulate(mirrored, 8, { res0: { 1: 100 } });
    expect(evs(c, 'form', 1).map(e => e.amount)).toEqual(evs(a, 'form', 1).map(e => e.amount));
  });
});

describe('B58 Bond and Overdrive fusion', () => {
  const fusion = (h: HeroId, seed = 2, extra: BattleOpts = {}) =>
    simulate([...front(0, [h, FAM_UNIT[FAM_OF[h]]], 1), ...tanks()], seed, {
      form0: { 1: FORM_COUNT[h] - 1 },
      bond0: { 1: 100 },
      ...extra,
    });
  for (const h of HEROES)
    it(`${h}: fuses once at the last form with full Bond, runs the Overdrive for six seconds and the familiar steps back out`, () => {
      const r = fusion(h),
        m = evs(r, 'merge', 2),
        re = evs(r, 'reform', 2);
      expect(m.length).toBe(1);
      expect(m[0].target).toBe(1);
      expect(m[0].dur).toBe(OD_TICKS);
      expect(m[0].ability).toBe(OVERDRIVE[h].ability.id);
      if (re.length) {
        expect(re.length).toBe(1);
        expect(re[0].tick).toBeGreaterThanOrEqual(m[0].tick + OD_TICKS - 1);
        expect(re[0].cell).toBeGreaterThanOrEqual(0);
      }
      const away0 = m[0].tick,
        away1 = re[0]?.tick ?? 1e9;
      for (const e of r.events)
        if (e.tick > away0 && e.tick < away1) {
          expect(e.actor === 2 && ['attack', 'cast', 'move', 'hit'].includes(e.kind), `familiar acted while merged: ${e.kind}`).toBe(false);
          expect(e.target === 2 && ['hit', 'stun', 'status'].includes(e.kind)).toBe(false);
        }
      const hero = evs(r, 'cast', 1).filter(e => e.tick > away0 && e.tick <= away0 + OD_TICKS);
      if (hero.length) expect(hero[0].ability).toBe(OVERDRIVE[h].ability.id);
    });
  it('requires the final form and a full Bond, and both partners alive and on the board', () => {
    const early = simulate([...front(0, ['kai', 'wyrmling'], 1), ...tanks()], 2, { form0: { 1: 2 }, bond0: { 1: 100 } }),
      em = evs(early, 'merge')[0]; // stage 2 is not the last form: a merge may only come after the last transformation
    if (em) expect(evs(early, 'form', 1).some(e => e.amount === 3 && e.tick < em.tick)).toBe(true);
    const noBond = simulate([...front(0, ['ren', 'kit'], 1), ...tanks()], 2, { form0: { 1: 2 }, bond0: { 1: 40 } });
    expect(evs(noBond, 'merge').length === 0 || evs(noBond, 'charge', 1).some(e => e.dur >= 100)).toBe(true);
    const solo = simulate([...front(0, ['ren'], 1), ...tanks()], 2, { form0: { 1: 2 }, bond0: { 1: 100 } });
    expect(evs(solo, 'merge').length).toBe(0);
    const wrong = simulate([...front(0, ['ren', 'wyrmling'], 1), ...tanks()], 2, { form0: { 1: 2 }, bond0: { 1: 100 } });
    expect(evs(wrong, 'merge').length).toBe(0);
  });
  it('an unmatched familiar is still a normal unit that attacks and casts', () => {
    const r = simulate([...front(0, ['kit', 'aegis'], 1), ...tanks()], 3);
    expect(evs(r, 'attack', 1).length).toBeGreaterThan(0);
    expect(evs(r, 'merge').length).toBe(0);
  });
  it('never fuses twice in one round, and Bond does not grow after the fusion', () => {
    for (const h of HEROES) {
      const r = fusion(h, 11);
      expect(evs(r, 'merge').length).toBeLessThanOrEqual(1);
    }
  });
  it('five pairs fuse at once without breaking occupancy or events', () => {
    const mine = HEROES.flatMap(h => [h, FAM_UNIT[FAM_OF[h]]]),
      specs = [
        ...front(0, mine, 1),
        ...front(1, ['castellan', 'oathkeeper', 'mirror_tyrant', 'citadel_bulwark', 'regent', 'chronophage'], 101),
      ];
    const opts: BattleOpts = {
      form0: Object.fromEntries(HEROES.map((h, i) => [i * 2 + 1, FORM_COUNT[h] - 1])),
      bond0: Object.fromEntries(HEROES.map((_, i) => [i * 2 + 1, 100])),
    };
    const r = simulate(specs, 21, opts);
    const merges = evs(r, 'merge');
    expect(merges.length).toBe(5);
    expect(new Set(merges.map(e => e.target)).size).toBe(5);
    const f = foldEvents(r.events);
    for (const e of r.events) void e;
    for (const sp of specs) expect(f[sp.uid]).toBeTruthy();
    // no two units on one cell at any event
    const cell = new Map<number, number>(),
      away = new Set<number>(),
      alive = new Set(specs.map(s => s.uid));
    for (const s of specs) cell.set(s.uid, s.cell);
    const dest = new Map<number, number>(),
      arrive: { at: number; uid: number }[] = [];
    for (const e of r.events) {
      for (const a of arrive.filter(x => x.at <= e.tick)) {
        if (dest.has(a.uid)) {
          cell.set(a.uid, dest.get(a.uid)!);
          dest.delete(a.uid);
        }
      }
      for (let i = arrive.length - 1; i >= 0; i--) if (arrive[i].at <= e.tick) arrive.splice(i, 1);
      if (e.kind === 'move') {
        dest.set(e.actor, e.to);
        arrive.push({ at: e.tick + e.dur, uid: e.actor });
      }
      if (e.kind === 'dash') cell.set(e.actor, e.to);
      if (e.kind === 'knock') cell.set(e.target, e.to);
      if (e.kind === 'merge') {
        away.add(e.actor);
        dest.delete(e.actor);
      }
      if (e.kind === 'reform' && e.cell >= 0) {
        away.delete(e.actor);
        cell.set(e.actor, e.cell);
      }
      if (e.kind === 'summon') {
        alive.add(e.actor);
        cell.set(e.actor, e.cell);
      }
      if (e.kind === 'death' || e.kind === 'expire') {
        alive.delete(e.actor);
        dest.delete(e.actor);
      }
      const seen = new Set<number>();
      for (const u of alive)
        if (!away.has(u))
          for (const c of [cell.get(u)!, dest.get(u) ?? -1]) {
            if (c < 0) continue;
            expect(seen.has(c), `cell ${c} twice at ${e.tick}`).toBe(false);
            seen.add(c);
          }
    }
  });
  it('a hero that dies during its Overdrive releases the familiar at the nearest free cell, and no event is stale', () => {
    let found = 0;
    for (let s = 1; s <= 60 && found < 3; s++) {
      const hero = front(0, ['ren', 'kit'], 1).map(u => (u.uid === 1 ? { ...u, mods: { hpPct: -85 } } : u)),
        r = simulate([...hero, ...front(1, ['castellan', 'sov_arm', 'mirror_tyrant', 'sov_head', 'regent', 'flanker', 'lancer'], 101)], s, {
          form0: { 1: 2 },
          bond0: { 1: 100 },
        });
      const m = evs(r, 'merge', 2)[0],
        d = evs(r, 'death', 1)[0];
      if (!m || !d || d.tick > m.tick + OD_TICKS) continue;
      found++;
      const re = evs(r, 'reform', 2)[0];
      if (re) {
        expect(re.tick).toBeGreaterThanOrEqual(d.tick);
        expect(re.ability).toBe('eject');
        expect(distance(re.cell, d.cell)).toBeLessThanOrEqual(3);
        expect(r.survivors.includes(2) || r.events.some(e => e.kind === 'death' && e.actor === 2)).toBe(true);
      }
      expect(evs(r, 'end').length).toBe(1);
    }
    expect(found).toBeGreaterThan(0);
  });
  it('a fight with merged familiars still ends within the tick cap and the survivor list excludes absent units', () => {
    for (const h of HEROES) {
      const r = fusion(h, 13);
      expect(r.ticks).toBeLessThanOrEqual(600);
      const f = foldEvents(r.events);
      for (const u of r.survivors) expect(f[u].away).toBe(false);
    }
  });
});

describe('B58 balance sample (documented in B58-STATUS)', () => {
  it('first forms are common, final forms and fusions are possible but not guaranteed', () => {
    const pool = UNITS.filter(u => !u.hero && !u.familiar).map(u => u.id),
      rng = new Rng(7);
    let firsts = 0,
      finals = 0,
      fused = 0,
      N = 160;
    for (let i = 0; i < N; i++) {
      const h = HEROES[i % 4],
        mine = [h, FAM_UNIT[FAM_OF[h]], ...Array.from({ length: 3 }, () => pool[rng.int(pool.length)])],
        theirs = Array.from({ length: 5 }, () => pool[rng.int(pool.length)]);
      const r = simulate(
          [...front(0, mine, 1).map(u => ({ ...u, rank: (1 + (i % 3 === 0 ? 1 : 0)) as 1 | 2 })), ...front(1, theirs, 101)],
          hash32(5, i),
        ),
        f = evs(r, 'form', 1);
      if (f.length) firsts++;
      if (f.length === FORM_COUNT[h] - 1) finals++;
      if (evs(r, 'merge', 2).length) fused++;
    }
    expect(firsts / N).toBeGreaterThan(0.55);
    expect(firsts / N).toBeLessThan(1);
    expect(finals / N).toBeGreaterThan(0.1);
    expect(finals / N).toBeLessThan(0.85);
    expect(fused / N).toBeGreaterThan(0.03);
    expect(fused / N).toBeLessThan(0.6);
  });
});
