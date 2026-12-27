import { describe, expect, it } from 'vitest';
import {
  MILESTONES,
  PAY,
  cap,
  collected,
  craft,
  decodeDeck,
  deployProblem,
  encodeDeck,
  findDeck,
  missing,
  ownedCount,
  price,
  settle,
  starterOwned,
  toDeck,
  type MatchResult,
} from '../../legends/collection/economy';
import { CARDS } from '../../legends/content/cards';
import { DECKS, MIXED, deckCards } from '../../legends/content/decks';
import {
  SAVE_KEY,
  SIZE_LIMIT,
  blankSave,
  loadSave,
  parseProfile,
  validate,
  writeSave,
  type KV,
  type LegendsSave,
} from '../../legends/save/save';

const mem = (): KV & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: k => {
      map.delete(k);
    },
  };
};
let serial = 0;
const win = (o: Partial<MatchResult> = {}): MatchResult => ({
  matchId: `m${++serial}`,
  won: true,
  rounds: 9,
  eligible: true,
  opponent: 'ren',
  heroes: ['kai'],
  topped: [],
  ...o,
});

describe('a fresh collection', () => {
  it('can build all four starters exactly, but not the mixed decks, which practice allows', () => {
    const s = blankSave();
    expect(s.shards).toBe(100);
    expect(collected(s)).toBe(108); // five starter decks
    for (const d of DECKS) expect(deployProblem(s, d), d.name).toBeNull();
    for (const d of MIXED.slice(0, 2)) {
      expect(deployProblem(s, d)).toMatch(/Missing/);
      expect(deployProblem(s, d, { practice: true })).toBeNull();
      expect(deployProblem(s, d, { everything: true })).toBeNull();
    }
    expect(missing(s, deckCards(DECKS[0]))).toEqual([]);
    expect(collected(s, true)).toBe(144);
  });
});
describe('crafting', () => {
  it('charges the rarity price, stops at the copy cap and refuses without shards', () => {
    const s = blankSave(),
      id = 'n_edge';
    expect(price(id)).toBe(20);
    const once = craft(s, id);
    if (!once.ok) throw new Error(once.why);
    expect([once.save.shards, ownedCount(once.save, id)]).toEqual([80, 1]);
    expect(s.shards).toBe(100);
    const full = craft({ ...once.save, owned: { ...once.save.owned, [id]: 3 } }, id);
    expect(full.ok).toBe(false);
    expect(craft({ ...s, shards: 5 }, id)).toMatchObject({ ok: false });
    expect(craft(s, 'kai_champion')).toMatchObject({ ok: false });
    expect(craft(s, 'kai_call')).toMatchObject({ ok: false });
    expect(craft(s, 'kai_f1')).toMatchObject({ ok: false });
    expect(craft(s, 'nope')).toMatchObject({ ok: false });
  });
});
describe('rewards', () => {
  it('pays once per match, more for a first victory, and nothing for practice, short or lost duels', () => {
    let r = settle(blankSave(), win({ matchId: 'same' }));
    expect(r.save.beaten.ren).toBe(1);
    const after = r.save.shards;
    expect(after).toBeGreaterThanOrEqual(130);
    expect(settle(r.save, win({ matchId: 'same' }))).toEqual({ save: r.save, rewards: [] });
    r = settle(r.save, win());
    expect(r.save.shards).toBe(after + PAY.repeatWin);
    for (const o of [{ eligible: false }, { rounds: 2 }, { won: false }]) {
      const next = settle(r.save, win(o));
      expect(next.save.shards).toBe(r.save.shards);
      expect(next.save.beaten).toEqual(r.save.beaten);
    }
  });
  it('grants milestones once; fifteen victories collect all 144 cards', () => {
    let s: LegendsSave = blankSave();
    for (const h of ['kai', 'ren', 'sora', 'vex', 'astra'] as const)
      for (let i = 0; i < 3; i++) {
        s = { ...s, record: { ...s.record, wins: s.record.wins + 1 } };
        s = settle(s, win({ heroes: [h], opponent: h })).save;
      }
    expect(collected(s)).toBe(144);
    expect(s.claimed.length).toBe(MILESTONES.filter(m => !m.id.startsWith('top:')).length);
    expect(new Set(s.claimed).size).toBe(s.claimed.length);
    const topped = settle(s, win({ won: false, topped: ['vex'] }));
    expect(topped.save.claimed).toContain('top:vex');
    expect(topped.save.shards).toBe(s.shards + 60);
  });
  it('turns a copy already owned into shards', () => {
    const first = MILESTONES.find(m => m.id === 'first:kai')!,
      s = { ...blankSave(), owned: { ...starterOwned(), ...Object.fromEntries(first.cards.map(id => [id, cap(id)])) } };
    const r = settle(s, win({ opponent: 'vex' }));
    expect(r.save.shards).toBe(100 + PAY.firstWin + first.cards.reduce((t, id) => t + price(id), 0));
  });
});
describe('deck presets and codes', () => {
  it('round-trip and are checked before they are trusted', () => {
    const p = { name: 'Mine', cards: Object.fromEntries(DECKS[2].list) },
      r = decodeDeck(encodeDeck(p));
    expect(r).toEqual({ ok: true, ...p });
    expect(deployProblem(blankSave(), toDeck({ id: 'p1', ...p }))).toBeNull();
    expect(deployProblem(blankSave(), toDeck({ id: 'p2', name: 'Draft', cards: { n_walker: 2 } }))).toMatch(/30/);
    const code = (o: unknown) => `KZL1.${btoa(encodeURIComponent(JSON.stringify(o)))}`;
    for (const bad of [
      '',
      'hello',
      'KZL2.abc',
      'KZL1.@@@',
      `KZL1.${'a'.repeat(7000)}`,
      code({ v: 2, n: 'x', c: [] }),
      code({ v: 1, n: 'x', c: [['nope', 1]] }),
      code({ v: 1, n: 'x', c: [['kai_f1', 1]] }),
      code({ v: 1, n: 'x', c: [['__proto__', 1]] }),
      code({ v: 1, n: 'x', c: [['n_walker', 4]] }),
      code({
        v: 1,
        n: 'x',
        c: [
          ['n_walker', 1],
          ['n_walker', 1],
        ],
      }),
      code({ v: 1, n: 5, c: [] }),
    ])
      expect(decodeDeck(bad).ok, bad.slice(0, 40)).toBe(false);
    expect(findDeck({ ...blankSave(), decks: [{ id: 'p9', name: 'Nine', cards: p.cards }] }, 'p9').name).toBe('Nine');
  });
});
describe('the profile', () => {
  it('carries a B44-B47 profile over, keeping settings and record', () => {
    const s = validate({ v: 1, settings: { speed: 'fast' }, deck: 'vex', opponent: 'kai', record: { wins: 4, losses: 1, draws: 0 } })!;
    expect([s.v, s.settings.speed, s.deck, s.opponent, s.record.wins, s.shards]).toEqual([4, 'fast', 'vex', 'kai', 4, 100]);
    expect(collected(s)).toBe(108); // five starter decks
  });
  it('repairs hostile values and never loses the starter copies', () => {
    const s = validate({
      v: 2,
      shards: -50,
      owned: { n_walker: 99, kai_f1: 1, junk: 2, kai_champion: 0 },
      decks: [
        { id: '../x', cards: {} },
        { id: 'pok', name: '', cards: { n_walker: 9, junk: 1 } },
        { id: 'pok', cards: {} },
      ],
      deck: 'gone',
      claimed: [1, 'a'],
      ledger: 'x',
    })!;
    expect([s.shards, s.owned.n_walker, s.owned.kai_champion, s.owned.junk, s.deck]).toEqual([0, 3, 3, undefined, 'kai']);
    expect(s.decks).toEqual([{ id: 'pok', name: 'Deck', cards: { n_walker: 3 } }]);
    expect(s.claimed).toEqual(['a']);
    expect(CARDS.every(c => (s.owned[c.id] ?? 0) <= cap(c.id))).toBe(true);
  });
  it('refuses newer, oversized and unreadable imports, and quarantines damage', () => {
    expect(parseProfile(JSON.stringify({ v: 5 })).ok).toBe(false);
    expect(parseProfile('x'.repeat(SIZE_LIMIT + 1)).ok).toBe(false);
    expect(parseProfile('{').ok).toBe(false);
    expect(parseProfile(JSON.stringify(blankSave())).ok).toBe(true);
    const kv = mem();
    writeSave(kv, { ...blankSave(), shards: 7 }, SAVE_KEY);
    writeSave(kv, { ...blankSave(), shards: 9 }, SAVE_KEY);
    kv.setItem(SAVE_KEY, 'broken');
    expect(loadSave(kv, SAVE_KEY).shards).toBe(7);
    expect(kv.getItem(`${SAVE_KEY}.quarantine`)).toBe('broken');
    expect([...kv.map.keys()].every(k => k.startsWith(SAVE_KEY))).toBe(true);
  });
});
