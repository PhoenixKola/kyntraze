import { describe, expect, it } from 'vitest';
import { BOSS, BOSSES, GREAT_MOVES } from '../../beasts/content/bosses';
import { COMBOS, comboOf } from '../../beasts/content/combos';
import { MOVE, MOVES } from '../../beasts/content/moves';
import { OPPONENT_BY_ID, OPPONENTS } from '../../beasts/content/opponents';
import { CHARMS, FAMILY_PERKS, PERKS, TRAITS, traitOf } from '../../beasts/content/perks';
import { SPECIES, learnset } from '../../beasts/content/species';
import { chooseCommand, chooseReplacement } from '../../beasts/core/ai';
import {
  asBoss,
  at,
  defaultRules,
  fighterFromCreature,
  forecast,
  isAllowed,
  legalCommands,
  newBattle,
  replaceFainted,
  resolveTurn,
  type BattleState,
  type Command,
  type Ev,
  type Grade,
  type Rules,
} from '../../beasts/core/battle';
import { bondTier, charmsFree, makeCreature, newJournal, wearCharm } from '../../beasts/core/progress';
import { intents } from '../../beasts/core/read';
import { trainerBattle, wildBattle } from '../../beasts/core/session';
import type { Affinity, Creature, SpeciesId } from '../../beasts/core/types';
import { exportJournal, parseJournal } from '../../beasts/save/save';

const mk = (species: SpeciesId, uid: string, moves?: string[], level = 22): Creature => {
  const all = learnset(species)
    .filter(l => l.level <= level)
    .slice(-4)
    .map(l => l.move);
  return {
    uid,
    species,
    nick: '',
    level,
    xp: 0,
    bond: 0,
    hp: 9999,
    moves: moves ?? all,
    known: moves ?? all,
    fav: false,
    lock: false,
    caught: 'haven',
    evoReady: false,
    deferred: false,
  };
};
const pairs = (a: Creature[], b: Creature[], seed = 5, over: Partial<Rules> = {}) =>
  newBattle(
    { name: 'A', fighters: a.map(c => fighterFromCreature(c)), items: {}, kind: 'player', skill: 1 },
    { name: 'B', fighters: b.map(c => fighterFromCreature(c)), items: {}, kind: 'trainer', skill: 1 },
    defaultRules({ size: 2, ...over }),
    seed,
  );
const plain = (s: BattleState) => {
  for (const sd of s.sides) for (const f of sd.fighters) f.perks = [];
  return s;
};
const of = <K extends Ev['k']>(ev: Ev[], k: K) => ev.filter(e => e.k === k) as Extract<Ev, { k: K }>[];
const strike = (aff: Affinity | 'neutral') =>
  MOVES.find(m => m.aff === aff && m.cat !== 'status' && !m.charge && !m.delay && !m.spread && !m.hits && m.acc === 100 && m.prio === 0)!
    .id;
const brace: Command = { t: 'brace' };
const four = (): [Creature[], Creature[]] => [
  [mk('cinderling', 'a'), mk('dewfin', 'b'), mk('mossprig', 'c')],
  [mk('shardmole', 'x'), mk('zephyrlet', 'y')],
];

describe('two against two', () => {
  it('puts two on each side only when both sides can', () => {
    const [a, b] = four();
    expect(pairs(a, b).sides.map(s => s.active.length)).toEqual([2, 2]);
    expect(pairs(a, b.slice(0, 1)).sides.map(s => s.active.length)).toEqual([1, 1]);
  });
  it('wants one allowed order for each place and refuses the same reserve twice', () => {
    const s = pairs(...four());
    expect(isAllowed(s, 0, [brace, brace])).toBe(true);
    expect(isAllowed(s, 0, [brace])).toBe(false);
    expect(isAllowed(s, 0, [{ t: 'switch', to: 2 }, brace])).toBe(true);
    expect(
      isAllowed(s, 0, [
        { t: 'switch', to: 2 },
        { t: 'switch', to: 2 },
      ]),
    ).toBe(false);
  });
  it('a partner that protects takes the blow aimed at the other', () => {
    const s = plain(pairs([mk('cinderling', 'a'), mk('dewfin', 'b')], [mk('shardmole', 'x', [strike('stone')]), mk('zephyrlet', 'y')]));
    const { events } = resolveTurn(s, [
      [{ t: 'cover' }, brace],
      [{ t: 'move', slot: 0, at: 1 }, brace],
    ]);
    expect(of(events, 'shield')).toMatchObject([{ side: 0, i: 0, for: 1 }]);
    expect(of(events, 'hit').every(e => e.i === 0)).toBe(true);
  });
  it('a technique that strikes both does less to each', () => {
    const wide = MOVES.find(m => m.spread && m.cat !== 'status' && !m.charge)!,
      two = plain(pairs([mk('cinderling', 'a', [wide.id]), mk('dewfin', 'b')], [mk('shardmole', 'x'), mk('zephyrlet', 'y')])),
      one = plain(pairs([mk('cinderling', 'a', [wide.id])], [mk('shardmole', 'x')]));
    expect(forecast(two, 0, 0)!.max).toBeLessThan(forecast(one, 0, 0)!.max);
    const { events } = resolveTurn(two, [
      [{ t: 'move', slot: 0 }, brace],
      [brace, brace],
    ]);
    expect(new Set(of(events, 'use').flatMap(e => e.to)).size).toBe(2);
  });
  it('two elements on one foe meet, and every pair of elements has its own effect', () => {
    const affs = ['flame', 'tide', 'verdant', 'stone', 'storm', 'umbral'] as const;
    for (const a of affs)
      for (const b of affs) {
        expect(comboOf(a, b).id).not.toBe('follow');
        expect(comboOf(a, b)).toBe(comboOf(b, a));
      }
    expect(new Set(COMBOS.map(c => c.name)).size).toBe(21);
    const s = plain(
      pairs([mk('cinderling', 'a', [strike('flame')]), mk('zephyrlet', 'b', [strike('storm')])], [mk('dewfin', 'x'), mk('mossprig', 'y')]),
    );
    const { events } = resolveTurn(s, [
      [
        { t: 'move', slot: 0, at: 0 },
        { t: 'move', slot: 0, at: 0 },
      ],
      [brace, brace],
    ]);
    expect(of(events, 'combo').map(e => e.combo)).toEqual(['flame_storm']);
    expect(of(events, 'hit').some(e => e.i === 1)).toBe(true); // Wildfire reaches the other foe
  });
  it('a full resonance bar lets both strike as one and is spent', () => {
    const s = plain(pairs(...four()));
    s.sides[0].res = 100;
    expect(legalCommands(s, 0, 0).some(c => c.t === 'joint')).toBe(true);
    const { events, state } = resolveTurn(s, [
      [{ t: 'joint', at: 0 }, { t: 'assist' }],
      [brace, brace],
    ]);
    expect(of(events, 'joint')).toMatchObject([{ side: 0, i: 0, with: 1 }]);
    expect(state.sides[0].res).toBeLessThan(40);
  });
});

describe('timed presses', () => {
  const start = () =>
    plain(pairs([mk('cinderling', 'a', [strike('flame')])], [mk('mossprig', 'x', [strike('verdant')])], 9, { timing: 'on', size: 1 }));
  const go = (beats: Grade[]) =>
    resolveTurn(
      start(),
      [
        { t: 'move', slot: 0 },
        { t: 'move', slot: 0 },
      ],
      beats,
    );
  it('asks at the moment of impact and never changes what was already shown', () => {
    const none = go([]);
    expect(none.awaiting).toBe(0);
    const upTo = (e: Ev[], n: number) => e.slice(0, e.findIndex(x => x.k === 'beat' && x.n === n) + 1);
    const one = go([2]);
    expect(one.awaiting).toBe(1);
    expect(upTo(one.events, 0)).toEqual(upTo(none.events, 0));
    const both = go([2, 1]);
    expect(both.awaiting).toBeNull();
    expect(upTo(both.events, 1)).toEqual(upTo(one.events, 1));
  });
  it('a good press strikes harder, a good guard takes less, a dodge takes nothing', () => {
    const dealt = (b: Grade[], side: 0 | 1) =>
      of(go(b).events, 'hit')
        .filter(e => e.side === side)
        .reduce((n, e) => n + e.amount, 0);
    expect(dealt([2, 0], 1)).toBeGreaterThan(dealt([0, 0], 1));
    expect(dealt([0, 1], 0)).toBeLessThan(dealt([0, 0], 0));
    expect(dealt([0, 2], 0)).toBeLessThan(dealt([0, 1], 0));
    expect(dealt([0, 3], 0)).toBe(0);
  });
});

describe('stance', () => {
  it('breaks after enough blows, costs the next action and mends again', () => {
    let s = plain(pairs([mk('cinderling', 'a', [strike('flame')])], [mk('mossprig', 'x', [strike('verdant')], 30)], 3, { size: 1 }));
    at(s, 1).max.hp = at(s, 1).hp = 9000;
    at(s, 0).max.hp = at(s, 0).hp = 9000;
    const all: Ev[] = [];
    for (let i = 0; i < 6; i++) {
      at(s, 0).energy = 100;
      const r = resolveTurn(s, [{ t: 'move', slot: 0 }, brace]);
      s = r.state;
      all.push(...r.events);
    }
    expect(of(all, 'break').length).toBeGreaterThan(0);
    expect(of(all, 'mended').length).toBeGreaterThan(0);
  });
});

describe('bosses', () => {
  it('every guardian and legend has a boss rule with phases, and great attacks belong to them alone', () => {
    for (const o of OPPONENTS.filter(x => x.kind === 'guardian'))
      expect(
        o.team.some(t => BOSS[t.species]),
        o.id,
      ).toBe(true);
    for (const b of BOSSES) {
      if (b.id !== 'moss_golem') expect(b.phases.length, b.id).toBeGreaterThan(1); // the golem of the first lesson keeps it simple
      for (const p of b.phases)
        for (const k of p.perks)
          expect(
            PERKS.some(x => x.id === k),
            k,
          ).toBe(true);
    }
    const learned = new Set(SPECIES.flatMap(s => learnset(s.id).map(l => l.move)));
    for (const m of GREAT_MOVES) {
      expect(MOVE[m.id]).toBeTruthy();
      expect(learned.has(m.id), m.id).toBe(false);
    }
  });
  it('a boss changes when it is hurt', () => {
    const o = OPPONENT_BY_ID.guardian_canopy,
      j = { ...newJournal('T'), team: [mk('cinderling', 'a', undefined, 30), mk('zephyrlet', 'b', undefined, 30)] },
      s = trainerBattle(j, o, 4),
      i = s.sides[1].fighters.findIndex(f => f.boss),
      f = s.sides[1].fighters[i];
    f.hp = Math.ceil(f.max.hp * 0.1) + 1;
    f.perks = f.perks.filter(p => !PERKS.find(x => x.id === p)?.taken);
    let st = s;
    const seen: Ev[] = [];
    for (let k = 0; k < 6 && !of(seen, 'phase').length && st.phase === 'choose'; k++) {
      const r = resolveTurn(st, [
        chooseCommand({ ...st, sides: [{ ...st.sides[0], skill: 3 }, st.sides[1]] }, 0, k),
        st.sides[1].active.map(() => brace),
      ]);
      st = r.state;
      seen.push(...r.events);
    }
    expect(of(seen, 'phase').length + of(seen, 'faint').filter(e => e.side === 1).length).toBeGreaterThan(0);
    expect(asBoss(fighterFromCreature(mk('cinderling', 'q')), true).boss).toBeUndefined();
  });
});

describe('what makes a creature its own', () => {
  it('every family has a nature, traits are steady for one creature and spread over many', () => {
    for (const s of SPECIES)
      expect(
        FAMILY_PERKS.some(p => p.id === s.family),
        s.id,
      ).toBe(true);
    const c = mk('cinderling', 'b7');
    expect(traitOf(c)).toBe(traitOf({ ...c }));
    expect(new Set(Array.from({ length: 80 }, (_, i) => traitOf(mk('cinderling', `b${i}`)).id)).size).toBeGreaterThan(TRAITS.length / 2);
  });
  it('a charm is worn by one creature at a time', () => {
    const j = newJournal('T'),
      [a, b] = [makeCreature(j, 'cinderling', 9, 'starter'), makeCreature(j, 'dewfin', 9, 'haven')],
      id = CHARMS[0].id;
    j.team = [a, b];
    expect(wearCharm(j, a.uid, id)).toBe(false);
    j.charms[id] = 1;
    expect(wearCharm(j, a.uid, id)).toBe(true);
    expect(charmsFree(j, id)).toBe(0);
    expect(wearCharm(j, b.uid, id)).toBe(false);
    expect(wearCharm(j, a.uid, null)).toBe(true);
    expect(wearCharm(j, b.uid, id)).toBe(true);
    expect(fighterFromCreature(b).perks).toContain(id);
  });
  it('the deepest bond outlasts one felling blow, once', () => {
    const f = fighterFromCreature(mk('cinderling', 'a'), { bond: bondTier(100) });
    expect(f.loyal).toBe(1);
    const s = plain(pairs([mk('cinderling', 'a')], [mk('dewfin', 'x', [strike('tide')])], 2, { size: 1 }));
    at(s, 0).loyal = 1;
    at(s, 0).hp = 1;
    const one = resolveTurn(s, [brace, { t: 'move', slot: 0 }]);
    expect(of(one.events, 'hold').length).toBe(1);
    expect(at(one.state, 0).hp).toBe(1);
    const two = resolveTurn(one.state, [brace, { t: 'move', slot: 0 }]);
    expect(at(two.state, 0).fainted).toBe(true);
  });
  it('a journal from before charms, traits and hunts opens unharmed and comes back the same', () => {
    const j = newJournal('Old');
    j.team = [makeCreature(j, 'cinderling', 12, 'starter')];
    const old = JSON.parse(exportJournal(j));
    delete old.charms;
    delete old.options.timing;
    delete old.team[0].trait;
    const r = parseJournal(JSON.stringify(old));
    if (!r.ok) throw new Error(r.why);
    expect(r.journal.charms).toEqual({});
    expect(r.journal.options.timing).toBe('on');
    expect(r.journal.team[0].species).toBe('cinderling');
    const again = parseJournal(exportJournal(r.journal));
    expect(again.ok && again.journal).toEqual(r.journal);
  });
});

describe('a whole campaign of battles', () => {
  it('every opponent can be fought to an end, with orders that are always allowed and moves that are shown before they come', () => {
    let shown = 0;
    for (const o of OPPONENTS) {
      const j = newJournal('T', 0, o.id.length),
        lvl = Math.max(...o.team.map(t => t.level));
      j.team = ['cinderling', 'dewfin', 'mossprig', 'zephyrlet'].map(s => makeCreature(j, s, lvl, 'haven', 50));
      let s = trainerBattle(j, o, 11);
      for (let k = 0; k < 160 && s.phase !== 'over'; k++) {
        if (s.phase === 'replace') {
          for (const sd of [0, 1] as const) while (s.need[sd].length) s = replaceFainted(s, sd, chooseReplacement(s, sd)).state;
          continue;
        }
        const foe = chooseCommand(s, 1, k * 13 + 1),
          me = chooseCommand(s, 0, k * 7);
        expect(isAllowed(s, 0, me), o.id).toBe(true);
        shown += intents(s, foe).length;
        s = resolveTurn(s, [me, foe], Array(24).fill(1)).state;
      }
      expect(s.phase, o.id).toBe('over');
    }
    expect(shown).toBeGreaterThan(OPPONENTS.length * 3);
  });
  it('wild creatures caught by surprise begin off balance', () => {
    const j = newJournal('T');
    j.team = [makeCreature(j, 'cinderling', 14, 'starter'), makeCreature(j, 'dewfin', 14, 'haven')];
    const foe = mk('mossprig', 'wild', undefined, 14),
      even = wildBattle(j, foe, 3),
      mine = wildBattle(j, foe, 3, { jump: 0 }),
      theirs = wildBattle(j, foe, 3, { jump: 1 });
    expect(at(mine, 1).poise).toBeLessThan(at(even, 1).poise);
    expect([at(theirs, 0).energy, at(theirs, 0).poise]).not.toEqual([at(even, 0).energy, at(even, 0).poise]);
  });
});
