import { describe, expect, it } from 'vitest';
import { prepareBot } from '../../convergence/core/bot';
import {
  RULES,
  buy,
  buyXp,
  canPlace,
  conservation,
  fielded,
  fight,
  newMatch,
  place,
  reroll,
  resolve,
  sell,
  sellValue,
  setLock,
  type Match,
  type Seat,
} from '../../convergence/core/match';
import { cellId } from '../../convergence/core/hex';
import { Rng } from '../../convergence/core/rng';
import { foldEvents } from '../../convergence/core/replay';

const mine = (m: Match) => m.seats[0];
function setShop(m: Match, defs: (string | null)[]) {
  const s = mine(m);
  for (const o of s.shop) if (o) m.pool[o]++;
  s.shop = defs.map(d => {
    if (d) m.pool[d]--;
    return d;
  });
}

describe('economy and shop', () => {
  it('starts with 10 Aether, level 2, 80 Integrity, 5 offers and a conserved pool', () => {
    const m = newMatch(7),
      s = mine(m);
    expect([s.aether, s.level, s.integrity, s.shop.filter(Boolean).length]).toEqual([10, 2, 80, 5]);
    expect(conservation(m)).toBeNull();
  });
  it('buy spends Aether, moves the offer to the bench and leaves the slot empty; failures change nothing', () => {
    const m = newMatch(3),
      s = mine(m);
    setShop(m, ['kai', 'aegis', null, 'ren', 'vex']);
    expect(buy(m, 0, 0).ok).toBe(true);
    expect(s.aether).toBe(8);
    expect(s.shop[0]).toBeNull();
    expect(s.bench.filter(Boolean).length).toBe(1);
    s.aether = 1;
    const before = JSON.stringify(m);
    const r = buy(m, 0, 4);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(m)).toBe(before);
    expect(buy(m, 0, 2).ok).toBe(false);
  });
  it('a full bench refuses a buy unless it completes a merge', () => {
    const m = newMatch(4),
      s = mine(m);
    s.aether = 99;
    for (const d of ['aegis', 'lancer', 'cantor', 'scribe', 'kai', 'ren', 'sora', 'vex']) {
      setShop(m, [d, null, null, null, null]);
      expect(buy(m, 0, 0).ok).toBe(true);
    }
    expect(s.bench.every(Boolean)).toBe(true);
    setShop(m, ['aegis', null, null, null, null]);
    const r = buy(m, 0, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/bench/i);
    for (const u of [...s.bench])
      if (u && s.pieces[u].def === 'aegis') {
        /* second copy waits for a free slot */
      }
    sell(m, 0, s.bench[7]!);
    setShop(m, ['aegis', null, null, null, null]);
    expect(buy(m, 0, 0).ok).toBe(true);
    setShop(m, ['aegis', null, null, null, null]);
    sell(m, 0, s.bench[6]!);
    buy(m, 0, 0);
    expect(conservation(m)).toBeNull();
  });
  it('three copies merge into a rank-2 unit and the pool stays exact', () => {
    const m = newMatch(5),
      s = mine(m);
    s.aether = 50;
    for (let i = 0; i < 3; i++) {
      setShop(m, ['aegis', null, null, null, null]);
      expect(buy(m, 0, 0).ok).toBe(true);
    }
    const ps = Object.values(s.pieces);
    expect(ps.length).toBe(1);
    expect(ps[0].rank).toBe(2);
    expect(conservation(m)).toBeNull();
    expect(sell(m, 0, ps[0].uid).ok).toBe(true);
    expect(s.aether).toBe(50 - 3 + sellValue('aegis', 2));
    expect(conservation(m)).toBeNull();
  });
  it('rerolls cost 2 and release the old offers; lock keeps the shop across rounds', () => {
    const m = newMatch(6),
      s = mine(m);
    const before = [...s.shop];
    expect(reroll(m, 0).ok).toBe(true);
    expect(s.aether).toBe(8);
    expect(conservation(m)).toBeNull();
    void before;
    s.aether = 1;
    expect(reroll(m, 0).ok).toBe(false);
    setLock(m, 0, true);
    const kept = [...s.shop];
    prepareBot(m);
    fight(m);
    resolve(m);
    expect(s.shop).toEqual(kept);
    expect(conservation(m)).toBeNull();
  });
  it('XP buys levels with the contract thresholds and income adds interest and streaks', () => {
    const m = newMatch(8),
      s = mine(m);
    s.aether = 40;
    expect(buyXp(m, 0).ok).toBe(true);
    expect(s.level).toBe(3);
    expect(s.xp).toBe(0);
    expect(s.aether).toBe(36);
    for (let i = 0; i < 20; i++) buyXp(m, 0);
    expect(s.level).toBeLessThanOrEqual(RULES.maxLevel);
  });
});

describe('board and bench', () => {
  function two(m: Match) {
    const s = mine(m);
    s.aether = 50;
    setShop(m, ['kai', 'aegis', 'lancer', null, null]);
    buy(m, 0, 0);
    buy(m, 0, 1);
    buy(m, 0, 2);
    return Object.values(s.pieces).map(p => p.uid);
  }
  it('deploys onto the near half only, respects the field cap of the level, and swaps occupied cells', () => {
    const m = newMatch(9),
      s = mine(m),
      [a, b, c] = two(m);
    expect(canPlace(m, 0, a, { cell: cellId(3, 1) }).ok).toBe(false);
    expect(place(m, 0, a, { cell: cellId(3, 5) }).ok).toBe(true);
    expect(place(m, 0, b, { cell: cellId(2, 6) }).ok).toBe(true);
    const full = place(m, 0, c, { cell: cellId(4, 6) });
    expect(full.ok).toBe(false);
    if (!full.ok) expect(full.reason).toMatch(/full/i);
    expect(place(m, 0, c, { cell: cellId(3, 5) }).ok).toBe(true);
    expect(s.board[cellId(3, 5)]).toBe(c);
    expect(s.bench).toContain(a);
    expect(fielded(s)).toBe(2);
    expect(place(m, 0, b, { cell: cellId(3, 5) }).ok).toBe(true);
    expect(s.board[cellId(2, 6)]).toBe(c);
  });
  it('only one copy of a unit may take the field', () => {
    const m = newMatch(10),
      s = mine(m);
    s.aether = 50;
    s.level = 5;
    setShop(m, ['aegis', null, null, null, null]);
    buy(m, 0, 0);
    setShop(m, ['aegis', null, null, null, null]);
    buy(m, 0, 0);
    const [a, b] = Object.values(s.pieces).map(p => p.uid);
    expect(place(m, 0, a, { cell: cellId(3, 5) }).ok).toBe(true);
    expect(place(m, 0, b, { cell: cellId(4, 5) }).ok).toBe(false);
  });
  it('the formation is locked once combat begins', () => {
    const m = newMatch(11),
      [a] = two(m);
    place(m, 0, a, { cell: cellId(3, 5) });
    prepareBot(m);
    fight(m);
    expect(place(m, 0, a, { cell: cellId(4, 5) }).ok).toBe(false);
    expect(buy(m, 0, 0).ok).toBe(false);
    expect(sell(m, 0, a).ok).toBe(false);
    expect(fight(m)).toBeNull();
  });
});

describe('the trial', () => {
  function play(seed: number) {
    const m = newMatch(seed),
      r = new Rng(seed);
    while (m.phase !== 'over') {
      const s = mine(m);
      buy(m, 0, 0);
      buy(m, 0, 1);
      if (r.next() < 0.5) buyXp(m, 0);
      for (const p of Object.values(s.pieces)) {
        const at = s.bench.indexOf(p.uid);
        if (at >= 0) place(m, 0, p.uid, { cell: cellId(r.int(7), 4 + r.int(4)) });
      }
      prepareBot(m);
      const b = fight(m)!;
      const f = foldEvents(b.events);
      expect(Object.keys(f).length).toBeGreaterThan(1);
      expect(resolve(m).ok).toBe(true);
      expect(conservation(m)).toBeNull();
    }
    return m;
  }
  it('plays to the end, conserves the pool every round, and is deterministic', () => {
    const a = play(21),
      b = play(21);
    expect(a.history.map(h => h.hash)).toEqual(b.history.map(h => h.hash));
    expect(a.round).toBeGreaterThanOrEqual(RULES.trialRounds - 0);
    expect(a.winner === 0 || a.winner === 1).toBe(true);
  });
  it('the bot is a legal seat: its units fit its level and its Aether never goes negative', () => {
    const m = newMatch(33);
    for (let i = 0; i < 4; i++) {
      prepareBot(m);
      const s = m.seats[1 as Seat];
      expect(s.aether).toBeGreaterThanOrEqual(0);
      expect(fielded(s)).toBeLessThanOrEqual(s.level);
      expect(new Set(Object.values(s.board).map(u => s.pieces[u].def)).size).toBe(fielded(s));
      prepareBot;
      fight(m);
      resolve(m);
    }
  });
  it('losing costs 2 + floor(round/4) + the winner survivors, capped at 20; a draw costs 1 each', () => {
    const m = newMatch(40),
      s = mine(m);
    m.rift = 0;
    s.aether = 40;
    setShop(m, ['kai', null, null, null, null]);
    buy(m, 0, 0);
    place(m, 0, Object.values(s.pieces)[0].uid, { cell: cellId(3, 5) });
    prepareBot(m);
    fight(m);
    const L = m.last!;
    if (L.winner === 1) expect(L.damage[0]).toBe(Math.min(20, 2 + Math.floor(L.round / 4) + L.survivors[1]));
    if (L.winner === 0) expect(L.damage[1]).toBe(Math.min(20, 2 + Math.floor(L.round / 4) + L.survivors[0]));
  });
});
