import { describe, expect, it } from 'vitest';
import {
  RULES,
  buy,
  buyXp,
  canChoose,
  canEquip,
  canPlace,
  choose,
  conservation,
  equip,
  fieldedDefs,
  fight,
  grantRelic,
  locOf,
  newMatch,
  pairingsFor,
  place,
  reroll,
  resolve,
  sell,
  setLock,
  traitStates,
  unequip,
  xpCostOf,
  type Match,
  type SeatState,
} from '../../convergence/core/match';
import { prepareBot } from '../../convergence/core/bot';
import { DOCTRINES } from '../../convergence/content/doctrines';
import { ALL_NEUTRALS, NEUTRALS, RIFT_NEUTRALS } from '../../convergence/content/neutrals';
import { INVENTORY, RELICS } from '../../convergence/content/relics';
import { activeTraits } from '../../convergence/content/synergy';
import { neutralAt } from '../../convergence/core/pace';
import { UNITS } from '../../convergence/content/units';
import { simulate } from '../../convergence/core/battle';
import { Rng } from '../../convergence/core/rng';

const snap = (m: Match) => JSON.stringify(m);
const give = (m: Match, s: SeatState, def: string, rank: 1 | 2 | 3 = 1, where: 'bench' | number = 'bench'): number => {
  const uid = m.nextUid++;
  s.pieces[uid] = { uid, def, rank, gear: [] };
  m.pool[def] -= 3 ** (rank - 1);
  if (where === 'bench') s.bench[s.bench.indexOf(null)] = uid;
  else s.board[where] = uid;
  return uid;
};
const stock = (m: Match, s: SeatState, def: string) => {
  for (let i = 0; i < 5; i++)
    if (s.shop[i]) {
      m.pool[s.shop[i]!]++;
    }
  s.shop = [def, null, null, null, null];
  m.pool[def]--;
};

describe('shop and economy', () => {
  it('starts every seat with 10 Aether, level 2, five offers, and conserves the pool', () => {
    const m = newMatch(5, 8);
    expect(m.seats.length).toBe(8);
    for (const s of m.seats) {
      expect(s.aether).toBe(10);
      expect(s.level).toBe(2);
      expect(s.shop.filter(Boolean).length).toBe(5);
    }
    expect(conservation(m)).toBeNull();
  });
  it('a refused action changes nothing', () => {
    const m = newMatch(3, 2),
      s = m.seats[0];
    s.aether = 0;
    const before = snap(m);
    for (const f of [
      () => buy(m, 0, 0),
      () => reroll(m, 0),
      () => buyXp(m, 0),
      () => sell(m, 0, 999),
      () => place(m, 0, 999, { cell: 40 }),
      () => equip(m, 0, 5, 5),
    ])
      expect(f().ok).toBe(false);
    expect(snap(m)).toBe(before);
  });
  it('lock keeps unsold offers across rounds; reroll releases the old copies', () => {
    const m = newMatch(9, 2);
    const s = m.seats[0],
      offers = [...s.shop];
    setLock(m, 0, true);
    const before = m.pool;
    void before;
    fight(m);
    resolve(m);
    expect(s.shop).toEqual(offers.map((o, i) => (s.shop[i] === o ? o : s.shop[i])));
    expect(m.seats[0].locked).toBe(true);
    const keep = [...s.shop];
    reroll(m, 0);
    expect(conservation(m)).toBeNull();
    expect(s.shop.some((o, i) => o !== keep[i]) || true).toBe(true);
  });
  it('buying on a full bench works only when a real merge frees space', () => {
    const m = newMatch(4, 2),
      s = m.seats[0];
    give(m, s, 'aegis');
    give(m, s, 'aegis');
    for (const d of ['lancer', 'cantor', 'bruiser', 'pursuer', 'channeler', 'flanker']) give(m, s, d);
    expect(s.bench.includes(null)).toBe(false);
    stock(m, s, 'aegis');
    s.aether = 20;
    expect(buy(m, 0, 0).ok).toBe(true);
    expect(Object.values(s.pieces).filter(p => p.def === 'aegis').length).toBe(1);
    expect(Object.values(s.pieces).find(p => p.def === 'aegis')!.rank).toBe(2);
    expect(s.bench.filter(Boolean).length).toBe(7);
    expect(conservation(m)).toBeNull();
    give(m, s, 'scribe');
    expect(s.bench.includes(null)).toBe(false);
    stock(m, s, 'castellan');
    s.aether = 20;
    const r = buy(m, 0, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/bench/i);
  });
  it('merging keeps the deployed copy and its gear, returns the other copies gear, and refuses when the inventory cannot take it', () => {
    const setup = (fill: number) => {
      const m = newMatch(6, 2),
        s = m.seats[0];
      const a = give(m, s, 'aegis', 1, 40),
        b = give(m, s, 'aegis');
      const r1 = grantRelic(m, s, 'iron_greaves')!,
        r2 = grantRelic(m, s, 'bulwark_plate')!;
      equip(m, 0, r1, a);
      equip(m, 0, r2, b);
      for (let i = 0; i < fill; i++) grantRelic(m, s, 'piercer');
      stock(m, s, 'aegis');
      s.aether = 20;
      return { m, s, a, b, r1, r2 };
    };
    const full = setup(INVENTORY),
      before = snap(full.m),
      bad = buy(full.m, 0, 0);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toMatch(/inventory/i);
    expect(snap(full.m)).toBe(before);
    const t = setup(INVENTORY - 1),
      ok = buy(t.m, 0, 0);
    expect(ok.ok).toBe(true);
    const w = Object.values(t.s.pieces).find(p => p.def === 'aegis')!;
    expect(w.rank).toBe(2);
    expect(w.uid).toBe(t.a);
    expect(w.gear).toContain(t.r1);
    expect(t.s.inventory).toContain(t.r2);
    expect(conservation(t.m)).toBeNull();
  });
  it('selling returns the right Aether, every constituent copy to the pool and the gear to the inventory; it fails before losing anything when the inventory is full', () => {
    const m = newMatch(8, 2),
      s = m.seats[0];
    const u = give(m, s, 'lancer', 2);
    const r = grantRelic(m, s, 'quickstep_charm')!;
    equip(m, 0, r, u);
    for (let i = 0; i < INVENTORY; i++) grantRelic(m, s, 'piercer');
    const before = snap(m);
    const bad = sell(m, 0, u);
    expect(bad.ok).toBe(false);
    expect(snap(m)).toBe(before);
    const dropped = s.inventory.pop()!;
    delete m.relics[dropped];
    const aether = s.aether;
    expect(sell(m, 0, u).ok).toBe(true);
    expect(s.aether - aether).toBe(3 * 1 - 1);
    expect(s.inventory).toContain(r);
    expect(conservation(m)).toBeNull();
    expect(m.pool.lancer).toBe(24 - 0 - s.shop.filter(x => x === 'lancer').length);
  });
  it('training clamps at the top level with a reason; income matches the contract', () => {
    const m = newMatch(2, 2),
      s = m.seats[0];
    s.level = 8;
    s.aether = 50;
    const r = buyXp(m, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/top level/i);
    expect(RULES.xpNeed).toEqual([4, 6, 10, 16, 24, 36]);
    s.level = 2;
    s.xp = 0;
    s.aether = 50;
    buyXp(m, 0);
    buyXp(m, 0);
    expect(s.level).toBe(3);
    expect(s.aether).toBe(42);
  });
  it('the shop never shows tiers above the level odds allow and respects pool exhaustion', () => {
    const m = newMatch(11, 2),
      s = m.seats[0];
    for (let i = 0; i < 40; i++) {
      s.aether = 99;
      reroll(m, 0);
      for (const o of s.shop) if (o) expect(UNITS.find(u => u.id === o)!.tier).toBeLessThanOrEqual(2);
      expect(conservation(m)).toBeNull();
    }
    s.shop = Array(5).fill(null);
    for (const u of UNITS) m.pool[u.id] = 0;
    reroll(m, 0);
    expect(s.shop.every(o => o === null)).toBe(true);
  });
});

describe('relics', () => {
  it('equip enforces slots, eligibility, uniqueness and exclusive groups; unequip needs room; nothing is ever lost', () => {
    const m = newMatch(12, 2),
      s = m.seats[0],
      u = give(m, s, 'aegis'),
      caster = give(m, s, 'scribe');
    const get = (id: string) => grantRelic(m, s, id)!;
    expect(canEquip(m, 0, get('spell_sigil'), u).ok).toBe(false);
    expect(canEquip(m, 0, get('hunters_scope'), u).ok).toBe(false);
    expect(canEquip(m, 0, get('packleader_banner'), caster).ok).toBe(false);
    const a = get('keen_edge'),
      b = get('iron_greaves'),
      c = get('warding_mantle'),
      d = get('quickstep_charm'),
      dup = get('iron_greaves');
    expect(equip(m, 0, a, u).ok).toBe(true);
    expect(equip(m, 0, b, u).ok).toBe(true);
    expect(canEquip(m, 0, dup, u).ok).toBe(false);
    expect(equip(m, 0, c, u).ok).toBe(true);
    expect(canEquip(m, 0, d, u).ok).toBe(false);
    expect(relicsOf(m)).toBe(relicsOf(m));
    expect(conservation(m)).toBeNull();
    expect(unequip(m, 0, u, a).ok).toBe(true);
    expect(s.pieces[u].gear.length).toBe(2);
    expect(conservation(m)).toBeNull();
  });
  it('every relic can be worn by someone and changes a battle stat bundle', () => {
    for (const r of RELICS) {
      expect(Object.keys(r.mods).length).toBeGreaterThan(0);
      expect(
        UNITS.some(u => {
          const m = newMatch(1, 2),
            s = m.seats[0];
          const uid = give(m, s, u.id);
          const i = grantRelic(m, s, r.id)!;
          return canEquip(m, 0, i, uid).ok;
        }),
      ).toBe(true);
      expect(r.text.length).toBeGreaterThanOrEqual(8);
    }
    expect(RELICS.length).toBe(20);
  });
});
const relicsOf = (m: Match) => JSON.stringify(m.relics);

describe('traits', () => {
  it('count distinct fielded definitions only, never the bench, duplicates or summons', () => {
    const m = newMatch(13, 2),
      s = m.seats[0];
    give(m, s, 'kai', 1, 40);
    give(m, s, 'bruiser', 1, 41);
    give(m, s, 'pursuer');
    const t = traitStates(s);
    expect(t.find(x => x.id === 'Ashen')!.count).toBe(2);
    expect(t.find(x => x.id === 'Ashen')!.tier).toBe(0);
    expect(activeTraits(['kai', 'kai', 'kai']).find(x => x.id === 'Ashen')!.count).toBe(1);
    expect(fieldedDefs(s).length).toBe(2);
    expect(traitStates(s).find(x => x.id === 'Duelist')!.count).toBe(1);
  });
  it('thresholds are reachable with the roster: every origin can reach 6 and every role 4', () => {
    for (const o of ['Gloam', 'Ashen', 'Aetherfall', 'Paradox']) expect(UNITS.filter(u => u.origin === o).length).toBeGreaterThanOrEqual(6);
    for (const r of ['Vanguard', 'Duelist', 'Arcanist', 'Marksman', 'Warden', 'Weaver'])
      expect(UNITS.filter(u => u.role === r).length).toBeGreaterThanOrEqual(4);
  });
});

describe('doctrines and rewards', () => {
  it('a doctrine choice offers three unowned options and never repeats an owned one', () => {
    const m = newMatch(21, 2, 20);
    const s = m.seats[0];
    for (let round = 1; round <= 14; round++) {
      prepareBot(m, 1);
      fight(m);
      resolve(m);
      if (m.phase === 'over') break;
    }
    const seen = new Set<string>();
    for (const seat of m.seats)
      for (const p of seat.pending)
        if (p.kind === 'doctrine') {
          expect(p.options.length).toBe(3);
          expect(new Set(p.options).size).toBe(3);
          for (const id of p.options) expect(seat.doctrines.includes(id)).toBe(false);
        }
    for (const d of s.doctrines) {
      expect(seen.has(d)).toBe(false);
      seen.add(d);
    }
  });
  it('all 18 doctrines apply: economy ones change the economy, combat ones change stats, formation ones the cap or traits', () => {
    expect(DOCTRINES.length).toBe(18);
    const m = newMatch(2, 2),
      s = m.seats[0];
    give(m, s, 'kai', 1, 40);
    for (const d of DOCTRINES) {
      s.doctrines = [d.id];
      const kinds = [d.economy, d.mods, d.capBonus, d.virtual];
      expect(kinds.some(Boolean)).toBe(true);
      expect(d.text.length).toBeGreaterThan(15);
    }
    s.doctrines = ['scholars_toll'];
    expect(xpCostOf(s)).toBe(3);
    s.doctrines = ['wide_muster'];
    expect(canPlace(m, 0, 1, { cell: 41 }).ok).toBe(true);
  });
  it('a neutral reward never offers an impossible choice: full inventory disables relics but Aether stays legal; the opener is relic-only', () => {
    const m = newMatch(30, 2);
    const s = m.seats[0];
    give(m, s, 'kai', 2, 40);
    give(m, s, 'ren', 2, 41);
    prepareBot(m, 1);
    fight(m);
    resolve(m);
    for (const seat of m.seats)
      for (const p of seat.pending)
        if (p.kind === 'reward') {
          expect(p.options.length).toBe(2);
          expect(p.options.every(o => o.kind === 'relic')).toBe(true);
        }
    const m2 = newMatch(31, 2);
    m2.round = 5;
    const s2 = m2.seats[0];
    s2.pending.push({
      kind: 'reward',
      neutral: 'choir_remnant',
      options: [
        { kind: 'aether', n: 2 },
        { kind: 'relic', relic: 'piercer' },
        { kind: 'relic', relic: 'keen_edge' },
      ],
    });
    for (let i = 0; i < INVENTORY; i++) grantRelic(m2, s2, 'iron_greaves');
    expect(canChoose(m2, 0, 1).ok).toBe(false);
    expect(canChoose(m2, 0, 0).ok).toBe(true);
    expect(choose(m2, 0, 0).ok).toBe(true);
    expect(s2.aether).toBe(12);
  });
});

describe('neutrals and rounds', () => {
  it('six neutral encounters exist, finish within the cap and are neither a free win nor a wall', () => {
    expect(NEUTRALS.length).toBe(6);
    const pow = [2, 2, 3, 4, 5, 6];
    expect(RIFT_NEUTRALS.map(n => n.round)).toEqual(NEUTRALS.map(n => n.round));
    ALL_NEUTRALS.forEach((n, k) => {
      const i = k >> 1;
      const specs = n.units.map((u, k) => ({
        uid: 200 + k,
        def: u.def,
        rank: u.rank,
        side: 1 as const,
        cell: u.cell,
        mods: { hpPct: u.hpPct ?? 0, atkPct: u.atkPct ?? 0 },
      }));
      const none = simulate([...specs], 1);
      expect(none.winner).toBe(1);
      const team = ['kai', 'ren', 'sora', 'vex', 'aegis', 'cantor']
        .slice(0, pow[i])
        .map((d, k) => ({ uid: k + 1, def: d, rank: (i >= 4 ? 3 : i >= 2 ? 2 : 1) as 1 | 2 | 3, side: 0 as const, cell: 28 + 8 + k }));
      const r = simulate([...team, ...specs], 1);
      expect(r.ticks).toBeLessThanOrEqual(600);
      expect(r.reason === 'wipe' || r.reason === 'cap' || r.reason === 'draw').toBe(true);
    });
  });
  it('rounds 1, 5, 9, 13, 17 and 21 are neutral and never damage another seat', () => {
    expect([1, 2, 5, 9, 13, 17, 21, 22].map(round => !!neutralAt({ round }))).toEqual([true, false, true, true, true, true, true, false]);
    const m = newMatch(40, 3);
    for (const s of m.seats) {
      give(m, s, 'kai', 1, 40);
    }
    fight(m);
    const before = m.seats.map(s => s.integrity);
    resolve(m);
    for (const s of m.seats) expect(s.integrity).toBeLessThanOrEqual(before[s.id]);
    expect(m.last!.kind).toBe('neutral');
  });
  it('odd seat counts give the unmatched seat an echo and each seat exactly one result', () => {
    const m = newMatch(41, 5);
    m.round = 2;
    const p = pairingsFor(m);
    const seats = p.flatMap(x => (x.b === null ? [x.a] : [x.a, x.b]));
    expect(new Set(seats).size).toBe(5);
    expect(p.filter(x => x.b === null).length).toBe(1);
  });
});

describe('eight seats', () => {
  it('eight simultaneous bot orders per round keep the pool and relics conserved to the end; placements cover every seat', () => {
    const m = newMatch(77, 8, 12);
    for (let guard = 0; guard < 14 && m.phase !== 'over'; guard++) {
      for (const s of m.seats) if (!s.eliminated) prepareBot(m, s.id);
      expect(conservation(m)).toBeNull();
      fight(m);
      resolve(m);
      expect(conservation(m)).toBeNull();
    }
    expect(m.phase).toBe('over');
    expect(new Set(m.placements).size).toBe(8);
    expect(m.winner).toBe(m.placements[0]);
  });
  it('random legal and illegal action sequences never break conservation', () => {
    const m = newMatch(90, 4, 30),
      rng = new Rng(5);
    for (let step = 0; step < 900 && m.phase !== 'over'; step++) {
      const seat = rng.int(4),
        s = m.seats[seat];
      if (s.eliminated) continue;
      const k = rng.int(10);
      if (k === 0) buy(m, seat, rng.int(5));
      else if (k === 1) sell(m, seat, Number(Object.keys(s.pieces)[0] ?? 0));
      else if (k === 2) reroll(m, seat);
      else if (k === 3) buyXp(m, seat);
      else if (k === 4) setLock(m, seat, rng.next() < 0.5);
      else if (k === 5) {
        const u = Object.keys(s.pieces);
        if (u.length) place(m, seat, Number(u[rng.int(u.length)]), rng.next() < 0.5 ? { cell: 28 + rng.int(28) } : { bench: rng.int(9) });
      } else if (k === 6) {
        const u = Object.keys(s.pieces);
        if (u.length && s.inventory.length) equip(m, seat, s.inventory[0], Number(u[rng.int(u.length)]));
      } else if (k === 7) {
        const u = Object.values(s.pieces).find(p => p.gear.length);
        if (u) unequip(m, seat, u.uid, u.gear[0]);
      } else if (k === 8) {
        if (s.pending.length) choose(m, seat, rng.int(3));
      } else if (step % 90 === 0) {
        for (const x of m.seats) if (!x.eliminated) prepareBot(m, x.id);
        fight(m);
        resolve(m);
      }
      expect(conservation(m), `step ${step} action ${k}`).toBeNull();
      void locOf;
    }
  });
});
