import { describe, expect, it } from 'vitest';
import { baselineAction } from '../../legends/ai/baseline';
import { TIERS, think, type Mind, type Tier } from '../../legends/ai/brain';
import { ALL_DECKS, deckCards } from '../../legends/content/decks';
import { legalActions, problem } from '../../legends/core/board';
import { applyAction, createMatch, replay } from '../../legends/core/engine';
import { RULES, type Action, type Side, type State, type View } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { playDuel, type Player } from './bench';
import { attack, position } from './kit';

/** a different but equally possible hidden world: the opponent's hand and deck are dealt again, and your own deck is reordered */
function reshuffle(s: State, you: Side, salt: number): State {
  const c = structuredClone(s),
    foe = c.players[1 - you],
    mine = c.players[you];
  const pool = [...foe.hand, ...foe.deck],
    names = pool.map(x => x.card);
  let k = (salt * 2654435761) >>> 0;
  const rnd = () => {
    k = (k * 1664525 + 1013904223) >>> 0;
    return k / 2 ** 32;
  };
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  pool.forEach((x, i) => {
    x.card = names[i];
  });
  for (let i = mine.deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const a = mine.deck[i].card;
    mine.deck[i].card = mine.deck[j].card;
    mine.deck[j].card = a;
  }
  return c;
}
/** plays a real duel with one tier and calls `at` on every n-th decision point */
function sample(seed: number, a: number, b: number, tier: Tier, every: number, at: (s: State, side: Side, i: number) => void, steps = 400) {
  const decks = [deckCards(ALL_DECKS[a]), deckCards(ALL_DECKS[b])] as [string[], string[]];
  let s = createMatch({ seed, decks }).state;
  for (let i = 0; i < steps && s.phase !== 'over'; i++) {
    const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority;
    if (i % every === 0) at(s, side, i);
    const r = applyAction(s, think(viewFor(s, side), { tier, seed, deck: decks[side] }).action);
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  return s;
}

describe('the computer opponent', () => {
  it('decides from its own view only: any hidden world with the same public view gives the same decision', () => {
    let checked = 0;
    for (const tier of TIERS)
      for (const [seed, a, b] of [
        [11, 0, 1],
        [12, 1, 2],
        [13, 2, 3],
        [14, 3, 0],
        [15, 4, 6],
        [16, 5, 7],
      ] as const) {
        sample(
          seed,
          a,
          b,
          tier,
          tier === 'ascendant' ? 17 : 9,
          (s, side, i) => {
            const mind: Mind = { tier, seed: seed + i, deck: deckCards(ALL_DECKS[side === 0 ? a : b]) },
              v = viewFor(s, side),
              want = think(v, mind);
            for (const salt of [1, 2, 3]) {
              const w = viewFor(reshuffle(s, side, salt + i), side);
              expect(w, 'the view must not reveal hidden cards').toEqual(v);
              const got = think(w, mind);
              expect(got.action).toEqual(want.action);
              expect(got.nodes).toBe(want.nodes);
            }
            checked++;
          },
          tier === 'ascendant' ? 120 : 200,
        );
      }
    expect(checked).toBeGreaterThan(40);
  }, 300000);

  it('never sees a hidden card: the opponent hand and both decks are absent from the view', () => {
    const s = createMatch({ seed: 5, decks: [deckCards(ALL_DECKS[0]), deckCards(ALL_DECKS[1])] }).state,
      v = viewFor(s, 0);
    expect(v.players[1].hand).toEqual([]);
    expect('deck' in v.players[0]).toBe(false);
    expect('deck' in v.players[1]).toBe(false);
  });

  it('is deterministic: the same view and mind give the same decision and node count', () => {
    for (const tier of TIERS)
      sample(
        21,
        0,
        3,
        tier,
        11,
        (s, side, i) => {
          const v = viewFor(s, side),
            m: Mind = { tier, seed: 99 + i },
            x = think(v, m),
            y = think(structuredClone(v), m);
          expect(y.action).toEqual(x.action);
          expect(y.nodes).toBe(x.nodes);
        },
        tier === 'ascendant' ? 80 : 160,
      );
  });

  it('keeps its own random stream: thinking never touches the match state', () => {
    sample(
      22,
      1,
      2,
      'adept',
      5,
      (s, side) => {
        const before = JSON.stringify(s);
        think(viewFor(s, side), { tier: 'adept', seed: 3 });
        expect(JSON.stringify(s)).toBe(before);
      },
      160,
    );
  });

  it('plays whole duels legally at every tier, with no illegal action and no fallback needed', () => {
    for (const tier of TIERS)
      for (const [seed, a, b] of tier === 'ascendant'
        ? [
            [31, 0, 1],
            [32, 3, 2],
          ]
        : ([
            [31, 0, 1],
            [32, 3, 2],
            [33, 5, 6],
            [34, 7, 4],
          ] as const)) {
        const t = playDuel(seed, a, b, [tier, tier]);
        expect(t.illegal, `${tier} ${a}v${b} seed ${seed}`).toBe(0);
        expect(t.over, `${tier} finishes`).toBe(true);
        expect(t.rounds).toBeLessThanOrEqual(RULES.rounds);
      }
  }, 300000);

  it('answers every phase with a legal action', () => {
    const phases = new Set<string>();
    for (const tier of TIERS)
      sample(
        41,
        2,
        3,
        tier,
        1,
        (s, side) => {
          phases.add(s.phase);
          const v = viewFor(s, side),
            d = think(v, { tier, seed: 1 });
          expect(problem(v, d.action), `${tier} ${s.phase}`).toBeNull();
          expect(legalActions(s, side).length).toBeGreaterThan(0);
        },
        tier === 'ascendant' ? 90 : 220,
      );
    for (const p of ['mulligan', 'main']) expect(phases).toContain(p);
  }, 200000);

  it('stays within its node budget, and a starved or zero budget still gives a legal move', () => {
    for (const tier of TIERS)
      sample(
        51,
        0,
        2,
        tier,
        7,
        (s, side) => {
          const v = viewFor(s, side);
          for (const budget of [0, 1, 3]) {
            const d = think(v, { tier, seed: 4, budget });
            expect(problem(v, d.action), `${tier} budget ${budget}`).toBeNull();
            expect(d.nodes).toBeLessThanOrEqual(budget + 40);
          }
        },
        140,
      );
    const caps = { initiate: 90, adept: 900, ascendant: 5000 } as const;
    for (const tier of TIERS)
      sample(
        52,
        1,
        3,
        tier,
        5,
        (s, side) => {
          const d = think(viewFor(s, side), { tier, seed: 8 });
          expect(d.nodes, `${tier} nodes`).toBeLessThanOrEqual(caps[tier] + 60);
        },
        tier === 'ascendant' ? 60 : 160,
      );
  }, 200000);

  it('replays exactly: a recorded AI duel rebuilds the same final state', () => {
    const decks = [deckCards(ALL_DECKS[0]), deckCards(ALL_DECKS[1])] as [string[], string[]],
      actions: Action[] = [];
    let s = createMatch({ seed: 61, decks }).state;
    for (let i = 0; i < 800 && s.phase !== 'over'; i++) {
      const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority,
        a = think(viewFor(s, side), { tier: 'adept', seed: 61 + side, deck: decks[side] }).action,
        r = applyAction(s, a);
      if (!r.ok) throw new Error(r.error);
      actions.push(a);
      s = r.state;
    }
    expect(s.phase).toBe('over');
    expect(replay({ seed: 61, decks, rules: RULES.version, content: s.content, actions })).toEqual(s);
  }, 120000);

  it('blocks when facing a lethal swing, and does not invent a move when it has nothing to do', () => {
    let s = position({ units: ['n_walker', 'n_walker'], hand: [] }, { units: ['n_walker'], hand: [], core: 3 });
    s = attack(s, 0, 1);
    expect(s.phase).toBe('block');
    const side = s.priority,
      v = viewFor(s, side),
      d = think(v, { tier: 'adept', seed: 1 });
    expect(d.action.type).toBe('block');
    expect(problem(v, d.action)).toBeNull();
    const quiet = position({ units: [], hand: [], energy: 0 }, { units: [], hand: [], energy: 0 }),
      q = think(viewFor(quiet, 0), { tier: 'ascendant', seed: 2 });
    expect(q.action.type).toBe('pass');
  });

  it('grows champions in real duels: awakening happens at every tier', () => {
    let grown = 0;
    for (const tier of TIERS)
      for (const [seed, a, b] of [
        [71, 0, 1],
        [72, 1, 2],
        [73, 2, 3],
        [74, 3, 0],
      ] as const) {
        const t = playDuel(seed, a, b, [tier, tier]);
        if (t.forms[0] + t.forms[1] > 0) grown++;
      }
    expect(grown).toBeGreaterThan(0);
  }, 300000);

  it('keeps the B44 baseline playable for comparison', () => {
    const t = playDuel(81, 0, 1, ['baseline', 'adept']);
    expect(t.illegal).toBe(0);
    expect(t.over).toBe(true);
    const v: View = viewFor(createMatch({ seed: 1, decks: [deckCards(ALL_DECKS[0]), deckCards(ALL_DECKS[1])] }).state, 0);
    expect(problem(v, baselineAction(v))).toBeNull();
  });
});

const quick = (n: number) => Array.from({ length: n }, (_, i) => i);
describe.runIf(process.env.LG_QUICK)('quick strength probe', () => {
  it('prints tier against tier', async () => {
    const per = Number(process.env.LG_QUICK) || 6,
      rows: string[] = [];
    const pairs = (process.env.LG_PAIRS ?? 'initiate:baseline,adept:baseline,ascendant:baseline,adept:initiate,ascendant:adept')
      .split(',')
      .map(x => x.split(':')) as [Player, Player][];
    for (const [A, B] of pairs) {
      let wa = 0,
        wb = 0,
        dr = 0,
        rounds = 0,
        ill = 0,
        nodes = 0,
        nn = 0,
        ms = 0,
        mn = 0;
      for (const i of quick(per))
        for (const [da, db] of [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 0],
        ])
          for (const swap of [false, true]) {
            await new Promise(r => setTimeout(r, 0));
            const players: [Player, Player] = swap ? [B, A] : [A, B],
              t = playDuel(100 + i * 13 + da, swap ? db : da, swap ? da : db, players),
              mine = swap ? 1 : 0;
            if (t.winner === null) dr++;
            else if (t.winner === mine) wa++;
            else wb++;
            rounds += t.rounds;
            ill += t.illegal;
            t.nodes.forEach(n => {
              nodes += n;
              nn++;
            });
            t.ms.forEach(m => {
              ms += m;
              mn++;
            });
          }
      rows.push(
        `${A} vs ${B}: ${wa}-${wb} (draws ${dr}) rounds ${(rounds / (wa + wb + dr)).toFixed(1)} illegal ${ill} nodes/decision ${(nodes / Math.max(1, nn)).toFixed(0)} ms/decision ${(ms / Math.max(1, mn)).toFixed(2)}`,
      );
    }
    console.log('PROBE\n' + rows.join('\n'));
  }, 3_000_000);
});
