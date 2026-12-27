import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bestWearers, roleFit } from '../../convergence/core/fit';
import { buy, conservation, equip, grantRelic, sell } from '../../convergence/core/match';
import { autoHuman, finishRound, newTournament, playRound } from '../../convergence/core/tournament';
import { beforeSale, undoSale } from '../../convergence/core/undo';
import { RELIC } from '../../convergence/content/relics';
import { blankAcc, dropSuspended, loadSuspended, settle, suspend, suspendedKey } from '../../convergence/save/suspended';

const store = new Map<string, string>(),
  kv = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', kv);
});
const bot = { difficulty: 'adept', personality: 'flex' } as const;
const played = (rounds: number) => {
  const t = newTournament(4321, 'adept', 'gloam');
  for (let i = 0; i < rounds; i++) {
    autoHuman(t, bot);
    playRound(t, null);
    finishRound(t);
  }
  return t;
};

describe('a tournament left half way', () => {
  it('comes back exactly and plays on to the same rounds', () => {
    const t = played(3);
    expect(suspend(kv, t, 'gloam', blankAcc())).toBe(true);
    const back = loadSuspended(kv)!.t;
    expect(back.match.seats).toEqual(t.match.seats);
    for (const x of [t, back])
      for (let i = 0; i < 2; i++) {
        autoHuman(x, bot);
        playRound(x, null);
        finishRound(x);
      }
    expect(back.match.seats).toEqual(t.match.seats);
    dropSuspended(kv);
    expect(loadSuspended(kv)).toBeNull();
  });
  it('a fight that had begun counts as fought', () => {
    const t = played(2);
    autoHuman(t, bot);
    playRound(t, null);
    expect(t.match.phase).toBe('combat');
    suspend(kv, t, 'gloam', blankAcc());
    const x = settle(loadSuspended(kv)!, () => 'Someone');
    finishRound(t);
    expect(x.acc.hist).toHaveLength(1);
    expect(x.t.match.seats[0].integrity).toBe(t.match.seats[0].integrity);
    expect(x.t.match.phase).not.toBe('combat');
  });
  it('refuses another version and damaged data', () => {
    suspend(kv, played(1), 'gloam', blankAcc());
    const good = store.get(suspendedKey())!;
    for (const bad of [good.replace(/"build":"[^"]+"/, '"build":"x"'), good.slice(0, 200), '{}', 'null']) {
      store.clear();
      store.set(suspendedKey(), bad);
      expect(loadSuspended(kv)).toBeNull();
    }
  });
});

describe('taking back a sale', () => {
  it('returns the unit, its relic, the Aether and the pool', () => {
    const t = newTournament(9, 'adept', 'gloam'),
      m = t.match;
    expect(buy(m, 0, 0).ok).toBe(true);
    const uid = Number(Object.keys(m.seats[0].pieces)[0]),
      inst = grantRelic(m, m.seats[0], Object.keys(RELIC)[0])!;
    equip(m, 0, inst, uid);
    const was = structuredClone(m.seats[0]),
      pool = structuredClone(m.pool),
      u = beforeSale(m, 0);
    expect(sell(m, 0, uid).ok).toBe(true);
    expect(m.seats[0].pieces[uid]).toBeUndefined();
    expect(undoSale(m, u)).toBe(true);
    expect(m.seats[0]).toEqual(was);
    expect(m.pool).toEqual(pool);
    expect(conservation(m)).toBeNull();
    expect(undoSale({ ...m, round: m.round + 1 }, u)).toBe(false);
  });
});

it('suggests only units a relic suits, fielded ones first', () => {
  const t = played(4),
    m = t.match,
    s = m.seats[0],
    on = new Set(Object.values(s.board));
  for (const id of Object.keys(RELIC)) {
    s.inventory = [];
    const inst = grantRelic(m, s, id)!,
      best = bestWearers(m, 0, inst);
    expect(best.length).toBeLessThanOrEqual(3);
    for (const p of best) expect(roleFit(id, p.def)).toBeGreaterThan(0);
    if (best.length > 1 && !on.has(best[0].uid)) expect(best.every(p => !on.has(p.uid))).toBe(true);
  }
});
