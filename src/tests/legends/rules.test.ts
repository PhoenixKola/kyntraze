import { describe, expect, it } from 'vitest';
import { CARD, CARDS, isStandard } from '../../legends/content/cards';
import { DECKS, MIXED, deckCards, deckProblem } from '../../legends/content/decks';
import { ART } from '../../legends/content/artList';
import { costOf, forecast, legalActions, problem, stats } from '../../legends/core/board';
import { applyAction, createMatch } from '../../legends/core/engine';
import { RULES, type Action } from '../../legends/core/types';
import { eventsFor, viewFor } from '../../legends/core/view';
import { act, attack, block, decks, held, pass, play, position, ref, resolve, unit } from './kit';

describe('the live set', () => {
  it('is exactly 156 unique cards in the agreed distribution, all with art', () => {
    expect(CARDS.length).toBe(156);
    expect(new Set(CARDS.map(c => c.id)).size).toBe(156);
    expect(new Set(CARDS.map(c => c.name)).size).toBe(156);
    const shape = (a: string) => {
      const l = CARDS.filter(c => c.allegiance === a),
        n = (k: string) => l.filter(c => c.kind === k).length;
      return [l.length, n('champion'), n('familiar'), n('unit'), n('technique'), n('relic'), n('fracture')];
    };
    for (const a of ['kai', 'ren', 'sora', 'vex', 'astra']) {
      expect(shape(a), a).toEqual(a === 'astra' ? [24, 1, 1, 9, 9, 3, 1] : [24, 1, 1, 5, 12, 3, 2]);
      expect(new Set(CARDS.filter(c => c.allegiance === a && c.kind === 'technique').map(c => c.timing))).toEqual(
        new Set(['deliberate', 'reactive']),
      );
    }
    expect(shape('neutral')).toEqual([36, 0, 0, 14, 12, 5, 5]);
    const works = (c: (typeof CARDS)[number]) =>
      JSON.stringify([
        c.kind,
        c.hero,
        c.cost,
        c.atk,
        c.hp,
        c.keywords,
        c.timing,
        c.targets,
        c.effects,
        c.boost?.effects,
        c.triggers,
        c.aura,
        c.discount,
        c.grant,
      ]);
    expect(new Set(CARDS.map(works)).size).toBe(156);
    for (const c of Object.values(CARD).filter(x => isStandard(x.id))) {
      expect(ART.has(c.id), `${c.id} art`).toBe(true);
      expect(c.cost >= 1 && c.cost <= 10, c.id).toBe(true);
      for (const k of [...(c.keywords ?? []), ...(c.innate ?? [])]) expect(['barrier', 'ward', 'breach'], c.id).toContain(k);
      if (c.kind === 'unit' || c.kind === 'champion' || c.kind === 'familiar') expect(c.actor, c.id).toBeTruthy();
      if (c.kind === 'technique') expect(c.effects?.length, c.id).toBeGreaterThan(0);
    }
    expect(
      CARDS.filter(c => c.boost?.with)
        .map(c => [c.allegiance, c.boost!.with!].sort().join('+'))
        .sort(),
    ).toEqual(['kai+ren', 'kai+sora', 'kai+vex', 'ren+sora', 'ren+vex', 'sora+vex']);
  });
  /** the attack and health of what a card brings along */
  const hatched = (c: (typeof CARDS)[number]) =>
    [...(c.effects ?? []), ...(c.triggers ?? []).flatMap(t => t.effects)].flatMap(e =>
      e.op === 'spawn' ? [{ atk: CARD[e.card].atk, hp: CARD[e.card].hp }] : [],
    );
  it('states in its text only numbers that its data holds', () => {
    for (const c of Object.values(CARD).filter(x => isStandard(x.id))) {
      for (const [text, data] of [
        [
          c.text,
          [c.effects, c.triggers, c.aura, c.discount === undefined ? null : { discount: c.discount }, c.grant, c.targets, hatched(c)],
        ],
        [c.boost?.text ?? '', [c.boost?.effects]],
      ] as const)
        for (const n of text.match(/\d+/g) ?? [])
          expect(new RegExp(`:-?${n}(?!\\d)`).test(JSON.stringify(data)), `${c.id} says ${n}`).toBe(true);
    }
  });
  it('builds four legal mono-allegiance starter decks and refuses bad ones', () => {
    expect(DECKS.map(d => d.id)).toEqual(['kai', 'ren', 'sora', 'vex', 'astra']);
    expect(MIXED.length).toBe(6);
    for (const d of MIXED) {
      const cards = deckCards(d);
      expect(deckProblem(cards), d.name).toBeNull();
      expect(new Set(cards.map(id => CARD[id].allegiance).filter(a => a !== 'neutral')), d.name).toEqual(new Set(d.heroes));
      for (const h of d.heroes) expect(cards).toContain(`${h}_champion`);
    }
    for (const d of DECKS) {
      const cards = deckCards(d);
      expect(deckProblem(cards), d.name).toBeNull();
      expect(new Set(cards.map(id => CARD[id].allegiance))).toEqual(new Set([d.id, 'neutral']));
      expect(cards).toContain(`${d.id}_champion`);
      expect(cards).toContain(`${d.id}_beast`);
    }
    const k = deckCards(DECKS[0]),
      spare = k.filter(id => id !== 'kai_champion' && id !== 'kai_beast');
    expect(deckProblem(k.slice(11))).toMatch(/30 to 40/);
    expect(deckProblem([...k, 'n_walker'])).toMatch(/30 to 40/);
    expect(deckProblem([...k.slice(0, -1), 'kai_champion'])).toMatch(/at most 3/);
    expect(deckProblem([...k.slice(0, -1), 'kai_beast'])).toMatch(/at most 2/);
    expect(
      deckProblem([
        'kai_champion',
        'kai_beast',
        ...spare.filter(id => id !== 'n_walker').slice(0, 25),
        'n_walker',
        'n_walker',
        'n_walker',
        'n_walker',
      ]),
    ).toMatch(/at most 3/);
    expect(deckProblem(k.map(id => (id === 'kai_champion' ? 'n_spark' : id)))).toMatch(/champion/);
    expect(deckProblem(k.map(id => (id === 'n_mend' ? 'kai_f1' : id)))).toMatch(/Unknown/);
  });
});

describe('opening and rounds', () => {
  it('draws four, hides each choice until both are in, and never hands a returned card straight back', () => {
    let s = createMatch({ seed: 11, decks: decks() }).state;
    expect(s.players.map(p => p.hand.length)).toEqual([4, 4]);
    const back = s.players[0].hand.slice(0, 3).map(c => c.iid);
    s = act(s, { type: 'mulligan', side: 0, cards: back });
    expect(s.phase).toBe('mulligan');
    expect(JSON.stringify(viewFor(s, 1))).not.toContain('pick');
    s = act(s, { type: 'mulligan', side: 1, cards: [] });
    expect(s.phase).toBe('main');
    expect(s.round).toBe(1);
    expect(s.players[0].hand.length).toBe(4);
    expect(s.players[0].deck.length).toBe(36);
    for (const id of back) {
      expect(s.players[0].hand.some(c => c.iid === id)).toBe(false);
      expect(s.players[0].deck.some(c => c.iid === id)).toBe(true);
    }
    expect(s.players[0].maxEnergy).toBe(1);
  });
  it('ends a round on two passes, banks up to three reserve, alternates the token and draws', () => {
    let s = position({ energy: 5 }, { energy: 1 });
    const before = s.players[0].hand.length;
    s = pass(s);
    expect(s.priority).toBe(1);
    s = pass(s);
    expect(s.round).toBe(4);
    expect(s.token).toBe((s.first + 3) % 2);
    expect(s.players[0].reserve).toBe(RULES.reserveMax);
    expect(s.players[1].reserve).toBe(1);
    expect(s.players[0].hand.length).toBe(before + 1);
    expect(s.players[0].energy).toBe(4);
  });
  it('resets the pass count after any action', () => {
    let s = position({ hand: ['n_walker'] }, {}, { priority: 1 });
    s = pass(s);
    s = play(s, 0, 'n_walker', [], 0);
    s = pass(s);
    expect(s.round).toBe(3);
    expect(s.mainPasses).toBe(1);
  });
  it('burns the ninth card, loses on an empty deck, and draws when both run out', () => {
    let s = position({ hand: Array(8).fill('n_walker') }, {});
    s = resolve(pass(pass(s)));
    expect(s.players[0].hand.length).toBe(8);
    expect(s.players[0].discard.length).toBe(1);
    let one = position();
    one.players[0].deck = [];
    one = pass(pass(one));
    expect(one.outcome).toEqual({ winner: 1, reason: 'deckout' });
    let both = position();
    both.players[0].deck = [];
    both.players[1].deck = [];
    both = pass(pass(both));
    expect(both.outcome).toEqual({ winner: null, reason: 'deckout' });
  });
  it('is a draw after round 30, and simultaneous lethal is a draw', () => {
    const s = pass(pass(position({}, {}, { round: 30 })));
    expect(s.outcome).toEqual({ winner: null, reason: 'rounds' });
    let both = block(attack(position({ units: ['ren_hammer'] }, { core: 5 }), 0));
    both.players[0].core = 0;
    both = resolve(both);
    expect(both.outcome).toEqual({ winner: null, reason: 'core' });
  });
  it('lets either side concede at once', () => {
    expect(act(position(), { type: 'concede', side: 1 }).outcome).toEqual({ winner: 0, reason: 'concede' });
  });
});

describe('energy and slots', () => {
  it('spends reserve first and only on Techniques', () => {
    let s = position({ hand: ['n_insight', 'n_walker'], energy: 1, reserve: 3 });
    s = resolve(play(s, 0, 'n_insight'));
    expect([s.players[0].energy, s.players[0].reserve]).toEqual([1, 1]);
    const poor = position({ hand: ['kai_bulwark'], energy: 2, reserve: 3, units: ['n_walker'] });
    expect(problem(poor, { type: 'play', side: 0, card: held(poor, 0, 'kai_bulwark'), slot: 1, targets: [ref(poor, 0, 0)] })).toMatch(
      /Reserve/,
    );
  });
  it('discounts only the first Technique with Kindled Circuit', () => {
    let s = position({ hand: ['n_insight', 'n_insight'], field: 'kai_circuit' });
    expect(costOf(s, 0, CARD.n_insight)).toBe(1);
    s = resolve(play(s, 0, 'n_insight'));
    expect(s.players[0].energy).toBe(9);
    expect(costOf(s, 0, CARD.n_insight)).toBe(2);
  });
  it('keeps one unit per slot, five slots and one live champion', () => {
    const s = position({ hand: ['kai_champion', 'n_walker'], units: ['kai_champion', 'n_walker'] });
    expect(problem(s, { type: 'play', side: 0, card: held(s, 0, 'n_walker'), slot: 1 })).toMatch(/taken/);
    expect(problem(s, { type: 'play', side: 0, card: held(s, 0, 'n_walker'), slot: 5 })).toMatch(/slot/);
    expect(problem(s, { type: 'play', side: 0, card: held(s, 0, 'kai_champion'), slot: 2 })).toMatch(/champion/);
  });
  it('requires a summon target when one exists and none when it does not', () => {
    const empty = position({ hand: ['n_channeler'] });
    expect(unit(play(empty, 0, 'n_channeler', [], 0), 0, 0)).toBeTruthy();
    const s = position({ hand: ['n_channeler'] }, { units: ['n_walker'] });
    expect(problem(s, { type: 'play', side: 0, card: held(s, 0, 'n_channeler'), slot: 0 })).toMatch(/target/);
    expect(unit(play(s, 0, 'n_channeler', [ref(s, 1, 0)], 0), 1, 0)!.damage).toBe(1);
  });
});

describe('combat', () => {
  it('strikes simultaneously, sends unblocked lanes to the Core and exhausts those who fought', () => {
    let s = position({ units: ['ren_hammer', 'n_walker'] }, { units: ['n_aegis'] });
    s = attack(s, 0, 1);
    expect(s.phase).toBe('block');
    expect(s.priority).toBe(1);
    s = block(s, [0, 0]);
    expect(s.phase).toBe('window');
    expect(s.priority).toBe(1);
    s = resolve(s);
    expect(s.players[1].core).toBe(23); // the walker gained +1 on attacking; the barrier stops Breach spill
    expect(unit(s, 1, 0)!.keywords.barrier).toBeUndefined();
    expect(unit(s, 1, 0)!.damage).toBe(0);
    expect(unit(s, 0, 0)!.damage).toBe(2);
    expect(unit(s, 0, 0)!.exhausted).toBe(true);
    expect(s.priority).toBe(1);
    expect(s.phase).toBe('main');
    expect(problem(s, { type: 'attack', side: 1, attackers: [unit(s, 1, 0)!.iid] })).toBeTruthy();
  });
  it('allows one attack per round, only for the token holder', () => {
    let s = position({ units: ['n_walker', 'n_walker'] });
    s = resolve(block(attack(s, 0)));
    s = pass(s);
    expect(problem(s, { type: 'attack', side: 0, attackers: [unit(s, 0, 1)!.iid] })).toMatch(/spent/);
  });
  it('carries Breach damage past the blocker’s health', () => {
    const s = resolve(block(attack(position({ units: ['ren_hammer'] }, { units: ['n_walker'] }), 0), [0, 0]));
    expect(s.players[1].core).toBe(22);
    expect(unit(s, 1, 0)).toBeNull();
  });
  it('keeps a lane blocked when the blocker is removed, unless the attacker has Breach', () => {
    for (const [attacker, core] of [
      ['n_mimic', 25],
      ['ren_hammer', 20],
    ] as const) {
      let s = position({ units: [attacker], hand: ['ren_break'] }, { units: [['n_walker', {}]] });
      s = block(attack(s, 0), [0, 0]);
      s = pass(s);
      s = play(s, 0, 'ren_break', [ref(s, 1, 0)]);
      s = resolve(s);
      expect(unit(s, 1, 0)).toBeNull();
      expect(s.players[1].core).toBe(core);
    }
  });
  it('cancels the lane of an attacker that leaves', () => {
    let s = position({ units: [['n_walker', {}]] }, { hand: ['ren_break'] });
    s = block(attack(s, 0));
    s = play(s, 1, 'ren_break', [ref(s, 0, 0)]);
    s = resolve(s);
    expect(unit(s, 0, 0)).toBeNull();
    expect(s.players[1].core).toBe(25);
  });
  it('lets a reaction prevent a predicted loss', () => {
    let s = position({ units: [['n_walker', {}]], core: 25 }, { units: ['n_mimic'], hand: ['kai_guard'], core: 2 }, {});
    s = block(attack(s, 0), [0, 0]);
    expect(forecast(s, 0, [unit(s, 0, 0)!.iid], [[unit(s, 0, 0)!.iid, unit(s, 1, 0)!.iid]]).lanes[0].attackerFalls).toBe(true);
    let lethal = position({ units: ['n_mimic'], hand: ['kai_comet'] }, { units: ['n_walker'], hand: ['kai_guard'], core: 4 });
    lethal = resolve(play(lethal, 0, 'kai_comet', [ref(lethal, 0, 0)]));
    lethal = pass(lethal);
    lethal = block(attack(lethal, 0), [0, 0]);
    const saved = resolve(play(lethal, 1, 'kai_guard', [ref(lethal, 1, 0)]));
    expect(saved.phase).not.toBe('over');
    expect(saved.players[1].core).toBe(4);
    expect(resolve(lethal).outcome).toEqual({ winner: 0, reason: 'core' });
  });
  it('fires strike, death and Core triggers after the strikes', () => {
    const brand = resolve(block(attack(position({ units: ['ren_champion'] }, { units: ['n_mimic'] }), 0), [0, 0]));
    expect(unit(brand, 1, 0)!.marks.brand).toBe(1);
    expect(unit(brand, 1, 0)!.damage).toBe(4);
    const drawn = resolve(block(attack(position({ units: ['kai_lancer'] }), 0)));
    expect(drawn.players[0].hand.length).toBe(1);
    let k = position({ units: [['n_walker', { relic: { iid: 999, card: 'ren_knuckles' } }]] }, { units: ['n_mimic'] });
    k = resolve(block(attack(k, 0), [0, 0]));
    expect(k.players[1].core).toBe(24);
    const fed = resolve(block(attack(position({ units: [['n_walker', { relic: { iid: 998, card: 'kai_gauntlet' } }]] }), 0)));
    expect(fed.players[0].reserve).toBe(1);
  });
});

describe('the stack and keywords', () => {
  it('resolves last in, first out, and fizzles what lost its target', () => {
    let s = position({ units: ['n_walker'], hand: ['kai_lance', 'kai_guard'] }, { units: ['n_walker'], hand: ['n_mend', 'n_ward'] });
    s = play(s, 0, 'kai_lance', [ref(s, 1, 0)]);
    expect(s.priority).toBe(1);
    s = play(s, 1, 'n_ward', [ref(s, 1, 0)]);
    s = play(s, 0, 'kai_guard', [ref(s, 0, 0)]);
    s = resolve(s);
    expect(unit(s, 1, 0)).toBeTruthy();
    expect(unit(s, 1, 0)!.keywords.ward).toBeUndefined();
    expect(s.players[1].core).toBe(25);
    expect(s.priority).toBe(1);
    let f = position({ hand: ['kai_lance'] }, { units: ['n_walker'], hand: ['ren_break'] });
    f = play(f, 0, 'kai_lance', [ref(f, 1, 0)]);
    f.players[1].units[0] = null;
    f = resolve(f);
    expect(f.players[0].energy).toBe(7);
    expect(f.players[1].core).toBe(25);
  });
  it('counters a pending Technique with Null Seal', () => {
    let s = position({ hand: ['n_insight'] }, { hand: ['n_null'] });
    s = play(s, 0, 'n_insight');
    s = play(s, 1, 'n_null', [`s:${s.stack[0].id}`]);
    s = resolve(s);
    expect(s.players[0].hand.length).toBe(0);
    expect(s.players[0].energy).toBe(8);
  });
  it('holds at most six pending Techniques and refuses deliberate cards in a window', () => {
    let s = position(
      { units: ['n_walker'], hand: ['n_mend', 'n_mend', 'n_mend', 'n_insight'] },
      { units: ['n_walker'], hand: Array(4).fill('n_mend') },
    );
    s = play(s, 0, 'n_insight');
    for (let i = 0; i < 5; i++) {
      const side = s.priority;
      s = play(s, side, 'n_mend', [ref(s, side, 0)]);
    }
    expect(s.stack.length).toBe(6);
    expect(legalActions(s, s.priority).map(a => a.type)).toEqual(['pass']);
  });
  it('lets Barrier stop one hit including the brand bonus, and Ward only a single-target hostile Technique', () => {
    let s = position(
      { hand: ['n_spark', 'n_spark'] },
      {
        units: [
          ['n_walker', { keywords: { barrier: 'permanent' }, marks: { brand: 1 } }],
          ['n_mimic', { keywords: { ward: 'permanent' } }],
        ],
      },
    );
    s = resolve(play(s, 0, 'n_spark', [ref(s, 1, 0), ref(s, 1, 1)]));
    expect(unit(s, 1, 0)!.damage).toBe(0);
    expect(unit(s, 1, 1)!.damage).toBe(1);
    expect(unit(s, 1, 1)!.keywords.ward).toBe('permanent');
    s = pass(s);
    s = resolve(play(s, 0, 'n_spark', [ref(s, 1, 1)]));
    expect(unit(s, 1, 1)!.damage).toBe(1);
    expect(unit(s, 1, 1)!.keywords.ward).toBeUndefined();
  });
  it('deals Core damage when the Lance defeats, and keeps auras and temporary health honest', () => {
    let s = position({ hand: ['kai_lance'] }, { units: ['n_walker'] });
    s = resolve(play(s, 0, 'kai_lance', [ref(s, 1, 0)]));
    expect(s.players[1].core).toBe(24);
    let c = position({ units: ['n_cantor', ['n_walker', { damage: 2 }]], hand: ['n_recall'] });
    expect(stats(c, unit(c, 0, 1)!).health).toBe(1);
    c = resolve(play(c, 0, 'n_recall', [ref(c, 0, 0)]));
    expect(unit(c, 0, 1)).toBeNull();
    expect(c.players[0].hand.map(x => x.card)).toEqual(['n_cantor']);
  });
  it('gives Kai momentum at most twice a round', () => {
    let s = position({ units: ['kai_champion'], hand: ['n_insight', 'n_insight', 'n_insight'] });
    for (let i = 0; i < 3; i++) {
      s = resolve(play(s, 0, 'n_insight'));
      s = pass(s);
    }
    expect(stats(s, unit(s, 0, 0)!).attack).toBe(5);
  });
  it('stops a runaway trigger chain without changing anything', () => {
    CARD.n_walker.triggers!.push(...Array.from({ length: 65 }, () => ({ when: 'roundEnd' as const, effects: [] })));
    try {
      const s = pass(position({ units: ['n_walker'] })),
        was = JSON.stringify(s),
        r = applyAction(s, { type: 'pass', side: s.priority });
      expect(r).toEqual({ ok: false, error: 'Trigger limit exceeded' });
      expect(JSON.stringify(s)).toBe(was);
    } finally {
      CARD.n_walker.triggers!.length = 1;
    }
  });
});

describe('hidden information', () => {
  it('shows a player nothing of the other hand, either deck order or the random state', () => {
    let s = createMatch({ seed: 3, decks: decks() }).state;
    s = act(s, { type: 'mulligan', side: 0, cards: [] });
    const r = applyAction(s, { type: 'mulligan', side: 1, cards: [] });
    if (!r.ok) throw new Error(r.error);
    s = r.state;
    const v = viewFor(s, 0),
      text = JSON.stringify(v);
    expect(v.players[1].hand).toEqual([]);
    expect(v.players[1].handCount).toBe(4);
    expect(text).not.toMatch(/"rng"|"deck"|"pick"/);
    for (const c of [...s.players[1].hand, ...s.players[1].deck, ...s.players[0].deck]) expect(text).not.toContain(`"iid":${c.iid},`);
    const later = applyAction(pass(s), { type: 'pass', side: s.priority === 0 ? 1 : 0 });
    if (!later.ok) throw new Error(later.error);
    const seen = eventsFor(later.events, 0).filter(e => e.type === 'draw');
    expect(seen.length).toBe(2);
    expect(seen.filter(e => 'inst' in e).length).toBe(1);
    expect(JSON.stringify(eventsFor(later.events, 0))).not.toContain(`"iid":${later.state.players[1].hand.at(-1)!.iid},`);
  });
});

describe('rejected actions', () => {
  it('change nothing and consume no randomness, however malformed', () => {
    const s = position({ units: ['n_walker'], hand: ['n_walker', 'n_spark'] }, { units: ['n_aegis'] }),
      was = JSON.stringify(s);
    const junk = [
      null,
      5,
      {},
      { type: 'play' },
      { type: 'play', side: 2 },
      { type: 'play', side: 0, card: -4 },
      { type: 'play', side: 0, card: s.players[0].hand[0].iid, slot: 0.5 },
      { type: 'play', side: 0, card: s.players[0].hand[1].iid, targets: ['u:1', 'u:1'] },
      { type: 'play', side: 0, card: s.players[0].hand[1].iid, targets: 'u:1' },
      { type: 'attack', side: 0, attackers: [] },
      { type: 'attack', side: 0, attackers: 'all' },
      { type: 'attack', side: 1, attackers: [unit(s, 1, 0)!.iid] },
      { type: 'block', side: 0, blocks: [] },
      { type: 'mulligan', side: 0, cards: [] },
      { type: 'dance', side: 0 },
      { type: 'pass', side: 1 },
    ];
    for (const a of junk) expect(applyAction(s, a as unknown as Action).ok, JSON.stringify(a)).toBe(false);
    let seed = 1;
    const roll = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const ids = [...s.players.flatMap(p => [...p.hand.map(c => c.iid), ...p.units.flatMap(u => (u ? [u.iid] : []))]), 0, -1, 9999];
    let accepted = 0;
    for (let i = 0; i < 3000; i++) {
      const pick = () => ids[roll(ids.length)],
        side = roll(2) as 0 | 1;
      const a = [
        { type: 'play', side, card: pick(), slot: roll(7) - 1, targets: roll(2) ? [] : [`u:${pick()}`] },
        { type: 'attack', side, attackers: [pick(), pick()].slice(0, roll(3)) },
        { type: 'block', side, blocks: [[pick(), pick()]] },
        { type: 'mulligan', side, cards: [pick()] },
      ][roll(4)] as Action;
      const r = applyAction(s, a);
      if (r.ok) {
        accepted++;
        expect(problem(s, a)).toBeNull();
      } else expect(r.error.length).toBeGreaterThan(0);
    }
    expect(accepted).toBeLessThan(300);
    expect(JSON.stringify(s)).toBe(was);
  });
});
