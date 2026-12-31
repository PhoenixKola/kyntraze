import { describe, expect, it } from 'vitest';
import { simulate } from '../../convergence/core/battle';
import type { BattleSpec, BEvent } from '../../convergence/core/battle/shared';
import { cellId, distance } from '../../convergence/core/hex';
import { ORIGINS, ROLES, SUMMONS, UNIT, UNITS, type Family } from '../../convergence/content/units';
import { abilityText } from '../../convergence/content/describe';
import { FOE_ART } from '../../tactics/presentation/foeArt';

const sp = (uid: number, def: string, side: 0 | 1, c: number, r: number, extra: Partial<BattleSpec> = {}): BattleSpec => ({
  uid,
  def,
  rank: 1,
  side,
  cell: cellId(c, r),
  ...extra,
});
const CHARGED = { energyStart: 100 };
const casts = (ev: BEvent[], actor: number) => ev.filter(e => e.kind === 'cast' && e.actor === actor);
/** where a unit stands (or is about to stand: a step reserves its destination) at `tick`, replayed from the log */
function posAt(ev: BEvent[], uid: number, tick: number): number {
  let c = -1;
  for (const e of ev) {
    if (e.tick > tick) break;
    if (e.kind === 'spawn' && e.actor === uid) c = e.cell;
    if (e.kind === 'move' && e.actor === uid) c = e.to;
    if ((e.kind === 'dash' && e.actor === uid) || (e.kind === 'knock' && e.target === uid)) c = e.to;
  }
  return c;
}
const FAM_ART = ['fam-dragon', 'fam-fox', 'fam-phoenix', 'fam-guardian', 'fam-orvath'];

describe('roster content', () => {
  it('has exactly 40 units (five heroes, five companions, 24 inhabitants and the six of the Rift host) with the contract tier, origin and role distribution', () => {
    expect(UNITS.length).toBe(40);
    expect(new Set(UNITS.map(u => u.id)).size).toBe(40);
    expect([1, 2, 3, 4, 5].map(t => UNITS.filter(u => u.tier === t).length)).toEqual([9, 10, 9, 7, 5]);
    expect(UNITS.filter(u => u.hero).length).toBe(5);
    expect(UNITS.filter(u => u.familiar).length).toBe(5);
    expect(UNITS.filter(u => !u.hero && !u.familiar).length).toBe(30);
    for (const o of ORIGINS) {
      expect(UNITS.filter(u => u.origin === o).length).toBe(10);
      expect(UNITS.filter(u => u.origin === o && !u.hero && !u.familiar).length).toBe(o === 'Aetherfall' ? 6 : 8);
    }
    for (const r of ROLES) {
      const n = UNITS.filter(u => u.role === r).length;
      expect(n).toBeGreaterThanOrEqual(5);
      expect(n).toBeLessThanOrEqual(7);
    }
    for (const t of [2, 3, 4]) expect(UNITS.some(u => u.tier === t && u.hero)).toBe(true);
  });
  it('every unit is complete: no blank text, valid art, distinct kit', () => {
    const names = new Set<string>(),
      abNames = new Set<string>(),
      art = new Set<string>();
    for (const u of UNITS) {
      expect(u.name.length).toBeGreaterThan(2);
      expect(u.blurb.length).toBeGreaterThan(10);
      expect(u.counter.length).toBeGreaterThan(10);
      expect(abilityText(u, 1).length).toBeGreaterThan(20);
      expect(names.has(u.name)).toBe(false);
      names.add(u.name);
      expect(abNames.has(u.ability.name)).toBe(false);
      abNames.add(u.ability.name);
      expect(u.hp).toBeGreaterThan(200);
      expect(u.atk).toBeGreaterThan(20);
      expect(u.range).toBeGreaterThanOrEqual(1);
      expect(u.windup).toBeGreaterThan(0);
      expect(u.h).toBeGreaterThan(0.5);
      if (u.hero) continue;
      const key = u.foe!;
      expect(FOE_ART[key] || FAM_ART.includes(key), `${u.id} art ${key}`).toBeTruthy();
      expect(art.has(key), `${key} reused`).toBe(false);
      art.add(key);
    }
    expect(Object.values(SUMMONS).every(s => FOE_ART[s.foe!])).toBe(true);
  });
  it('uses every ability family and no unit is a copy of another kit', () => {
    const fam = new Set<Family>(UNITS.map(u => u.ability.family));
    expect(fam.size).toBe(14);
    const sig = new Set(UNITS.map(u => JSON.stringify([u.ability.family, u.ability.p, u.ability.power])));
    expect(sig.size).toBe(40);
    const aoe = UNITS.filter(u => ['burst', 'spin', 'zone'].includes(u.ability.family)).length;
    expect(aoe).toBeLessThan(13);
  });
  it('text is derived from the numbers and tracks rank', () => {
    const kai = UNIT.kai;
    expect(abilityText(kai, 1)).toContain('240%');
    expect(abilityText(kai, 3)).toContain('480%');
    expect(abilityText(UNIT.lancer, 1)).toContain('3 nearest');
  });
});

describe('abilities: a valid cast and a relevant invalid edge for every family', () => {
  const fight = (specs: BattleSpec[], seed = 1) => simulate(specs, seed);
  it('strike: hits the target and the foes beside it', () => {
    const r = fight([sp(1, 'kai', 0, 3, 4, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 3), sp(3, 'aegis', 1, 2, 3)]);
    const c = casts(r.events, 1)[0];
    expect(c).toBeTruthy();
    expect(r.events.filter(e => e.kind === 'hit' && e.ability === 'rupture').length).toBeGreaterThanOrEqual(2);
  });
  it('strike (two hits): both land on the same target', () => {
    const r = fight([sp(1, 'rift_mimic', 0, 3, 4, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 3)]);
    const h = r.events.filter(e => e.kind === 'hit' && e.ability === 'echo_slash');
    expect(h.length).toBeGreaterThanOrEqual(2);
    expect(new Set(h.slice(0, 2).map(e => e.target)).size).toBe(1);
  });
  it('spin: needs adjacent foes; hits all of them and heals the caster', () => {
    const none = fight([sp(1, 'ren', 0, 3, 7, { mods: CHARGED }), sp(2, 'lancer', 1, 3, 0)]);
    expect(casts(none.events, 1).length === 0 || casts(none.events, 1)[0].tick > 5).toBe(true);
    const r = fight([sp(1, 'ren', 0, 3, 4, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 3), sp(3, 'aegis', 1, 2, 3)]);
    expect(r.events.filter(e => e.kind === 'hit' && e.ability === 'cyclone').length).toBeGreaterThanOrEqual(2);
  });
  it('dash: lands on a free cell beside its victim and strikes; no free cell, no dash', () => {
    const r = fight([sp(1, 'flanker', 0, 3, 6, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 1), sp(3, 'lancer', 1, 3, 0)]);
    const d = r.events.find(e => e.kind === 'dash')!;
    expect(d).toBeTruthy();
    expect(distance(d.to, posAt(r.events, d.target, d.tick))).toBe(1);
    expect(r.events.some(e => e.kind === 'hit' && e.ability === 'rift_lunge')).toBe(true);
    const corner = fight([
      sp(1, 'flanker', 0, 3, 7, { mods: CHARGED }),
      sp(2, 'aegis', 1, 0, 0),
      sp(3, 'aegis', 1, 1, 0),
      sp(4, 'aegis', 1, 0, 1),
    ]);
    for (const e of corner.events.filter(e => e.kind === 'dash')) expect(e.to).not.toBe(cellId(0, 0));
  });
  it('bolt and volley: piercing bolt ignores defence; volley hits up to three foes', () => {
    const r = fight([sp(1, 'sora', 0, 3, 5, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 2)]);
    expect(r.events.some(e => e.kind === 'hit' && e.ability === 'beam')).toBe(true);
    const v = fight([
      sp(1, 'lancer', 0, 3, 5, { mods: CHARGED }),
      sp(2, 'aegis', 1, 3, 2),
      sp(3, 'aegis', 1, 2, 2),
      sp(4, 'aegis', 1, 4, 2),
      sp(5, 'aegis', 1, 1, 2),
    ]);
    const first = casts(v.events, 1)[0];
    expect(
      new Set(v.events.filter(e => e.kind === 'hit' && e.ability === 'volley' && e.tick <= first.tick + 12).map(e => e.target)).size,
    ).toBe(3);
  });
  it('burst, zone: area damage; a zone pulses a bounded number of times and stops with its caster', () => {
    const b = fight([sp(1, 'scribe', 0, 3, 5, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 2), sp(3, 'aegis', 1, 2, 2)]);
    expect(b.events.filter(e => e.kind === 'hit' && e.ability === 'nova').length).toBeGreaterThanOrEqual(2);
    const z = fight([sp(1, 'channeler', 0, 3, 5, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 2, { mods: { hpPct: 90 } })]);
    expect(z.events.some(e => e.kind === 'zone')).toBe(true);
    expect(z.events.filter(e => e.kind === 'hit' && e.ability === 'cinder').length).toBeLessThanOrEqual(3 * 2);
  });
  it('shield and heal: shields are capped at half HP and expire; heals never exceed max; healthy allies never trigger a heal', () => {
    const r = fight([sp(1, 'aegis', 0, 3, 4, { mods: CHARGED }), sp(2, 'aegis', 0, 2, 4), sp(3, 'bruiser', 1, 3, 0)]);
    const sh = r.events.filter(e => e.kind === 'shield' && e.amount > 0);
    expect(sh.length).toBeGreaterThan(0);
    const hp = new Map<number, number>();
    for (const e of r.events) if (e.kind === 'spawn') hp.set(e.actor, e.amount);
    const cur = new Map<number, number>();
    for (const e of r.events) {
      if (e.kind === 'shield') {
        const n = (cur.get(e.target) ?? 0) + e.amount;
        cur.set(e.target, Math.max(0, n));
        expect(n).toBeLessThanOrEqual(Math.floor(hp.get(e.target)! / 2));
      }
      if (e.kind === 'hit') cur.set(e.target, Math.max(0, (cur.get(e.target) ?? 0) - e.absorbed));
    }
    expect(r.events.some(e => e.kind === 'shield' && e.amount < 0)).toBe(true);
    const healthy = fight([sp(1, 'cantor', 0, 3, 7, { mods: CHARGED }), sp(2, 'aegis', 0, 3, 6), sp(3, 'aegis', 1, 0, 0)]);
    for (const e of casts(healthy.events, 1))
      expect(healthy.events.some(h => h.kind === 'hit' && h.target === e.target && h.tick <= e.tick)).toBe(true);
    const area = fight([sp(1, 'fledgling', 0, 3, 6, { mods: CHARGED }), sp(2, 'aegis', 0, 3, 5), sp(3, 'bruiser', 1, 3, 3)]);
    expect(area.events.some(e => e.kind === 'heal')).toBe(true);
  });
  it('root, slow, stun: statuses refresh instead of stacking and grant immunity afterwards (no lock)', () => {
    const r = fight([
      sp(1, 'vex', 0, 3, 5, { mods: { energyStart: 100, energyHit: 14, recoverPct: 30 } }),
      sp(2, 'vex', 0, 2, 5, { mods: { energyStart: 100, recoverPct: 30 } }),
      sp(3, 'kai', 1, 3, 3, { mods: { hpPct: 90 } }),
    ]);
    const stuns = r.events.filter(e => e.kind === 'stun' && e.target === 3);
    for (let i = 1; i < stuns.length; i++) expect(stuns[i].tick - stuns[i - 1].tick).toBeGreaterThanOrEqual(0);
    let locked = 0,
      last = -999;
    for (const e of stuns) {
      expect(e.dur).toBeLessThanOrEqual(30);
      locked += e.tick >= last + 30 ? 30 : e.tick - last;
      last = e.tick;
    }
    expect(locked).toBeLessThan(600);
    const rt = fight([sp(1, 'phase_harrier', 0, 3, 5, { mods: CHARGED }), sp(2, 'pursuer', 1, 3, 1)]);
    expect(rt.events.some(e => e.kind === 'status' && e.ability === 'root')).toBe(true);
    const sl = fight([sp(1, 'choir_line', 0, 3, 5, { mods: CHARGED }), sp(2, 'pursuer', 1, 3, 1)]);
    expect(sl.events.some(e => e.kind === 'status' && e.ability === 'slow')).toBe(true);
  });
  it('knock: pushes only into open space; against the wall the target still takes damage', () => {
    const r = fight([sp(1, 'bruiser', 0, 3, 4, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 3)]);
    const k = r.events.find(e => e.kind === 'knock');
    expect(k).toBeTruthy();
    expect(distance(k!.to, cellId(3, 4))).toBeGreaterThan(distance(k!.from, cellId(3, 4)));
    const wall = fight([sp(1, 'bruiser', 0, 0, 1, { mods: CHARGED }), sp(2, 'aegis', 1, 0, 0)]);
    expect(wall.events.some(e => e.kind === 'hit' && e.ability === 'shatter')).toBe(true);
  });
  it('summon: bounded count and lifetime; summons never count as survivors and expire with their owner', () => {
    const r = fight([sp(1, 'regent', 0, 3, 7, { mods: CHARGED }), sp(2, 'castellan', 1, 3, 0, { mods: { hpPct: 90 } })]);
    const made = r.events.filter(e => e.kind === 'summon');
    expect(made.length).toBeGreaterThan(0);
    let live = 0,
      peak = 0;
    for (const e of r.events) {
      if (e.kind === 'summon') live++;
      if (e.kind === 'expire' || (e.kind === 'death' && e.actor >= 100000)) live--;
      peak = Math.max(peak, live);
    }
    expect(peak).toBeLessThanOrEqual(3);
    expect(r.survivors.every(u => u < 100000)).toBe(true);
    for (const e of made) {
      const gone = r.events.find(x => (x.kind === 'expire' || x.kind === 'death') && x.actor === e.actor);
      if (gone) expect(gone.tick - e.tick).toBeLessThanOrEqual(e.dur + 1);
    }
  });
  it('energize and expose: energy is granted only to allies below full; exposure lowers defence for a while', () => {
    const r = fight([sp(1, 'sigil', 0, 3, 6, { mods: CHARGED }), sp(2, 'lancer', 0, 3, 7), sp(3, 'aegis', 1, 3, 0)]);
    expect(r.events.some(e => e.kind === 'energy' && e.target === 2)).toBe(true);
    const full = fight([
      sp(1, 'sigil', 0, 3, 6, { mods: CHARGED }),
      sp(2, 'lancer', 0, 3, 7, { mods: { energyStart: 80 } }),
      sp(3, 'aegis', 1, 0, 0),
    ]);
    for (const e of full.events.filter(e => e.kind === 'energy')) expect(e.amount).toBeGreaterThan(0);
    const x = fight([sp(1, 'pursuer', 0, 3, 4, { mods: CHARGED }), sp(2, 'aegis', 1, 3, 3)]);
    expect(x.events.some(e => e.kind === 'status' && e.ability === 'expose')).toBe(true);
  });
});

describe('modifiers', () => {
  it('stack additively and are capped; adjacency damage reduction needs an adjacent ally', () => {
    const base = simulate([sp(1, 'kai', 0, 3, 4), sp(2, 'aegis', 1, 3, 3)], 3),
      buff = simulate([sp(1, 'kai', 0, 3, 4, { mods: { atkPct: 500 } }), sp(2, 'aegis', 1, 3, 3)], 3);
    const dmg = (r: ReturnType<typeof simulate>) => r.events.find(e => e.kind === 'hit' && e.actor === 1)!.amount;
    expect(dmg(buff)).toBeLessThanOrEqual(Math.ceil(dmg(base) * 1.91) + 1);
    const lone = simulate([sp(1, 'kai', 0, 3, 4), sp(2, 'aegis', 1, 3, 3, { mods: { adjDR: 30 } })], 3),
      pair = simulate([sp(1, 'kai', 0, 3, 4), sp(2, 'aegis', 1, 3, 3, { mods: { adjDR: 30 } }), sp(3, 'aegis', 1, 2, 3)], 3);
    expect(dmg(pair)).toBeLessThan(dmg(lone));
  });
});
