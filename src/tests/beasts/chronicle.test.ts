import { describe, expect, it } from 'vitest';
import { learnset } from '../../beasts/content/species';
import { MILESTONES, QUESTS } from '../../beasts/content/quests';
import { chooseCommand } from '../../beasts/core/ai';
import { defaultRules, fighterFromCreature, newBattle, resolveTurn, type Ev } from '../../beasts/core/battle';
import { completionPct, fixtureJournal, refreshFixture } from '../../beasts/core/session';
import type { Creature, SpeciesId } from '../../beasts/core/types';
import { chronicle, type LogRow } from '../../beasts/ui/battle/chronicle';

const one = (species: SpeciesId, nick: string, level = 20): Creature => {
  const moves = learnset(species)
    .filter(l => l.level <= level)
    .slice(-4)
    .map(l => l.move);
  return {
    uid: nick,
    species,
    nick,
    level,
    xp: 0,
    bond: 0,
    hp: 9999,
    moves,
    known: moves,
    fav: false,
    lock: false,
    caught: 'haven',
    evoReady: false,
    deferred: false,
  };
};
const start = () => {
  const side = (c: Creature) => ({ name: c.nick, fighters: [fighterFromCreature(c)], items: {}, kind: 'trainer' as const, skill: 1 });
  return newBattle(side(one('cinderling', 'Ash')), side(one('dewfin', 'Brook')), defaultRules(), 11);
};
const write = (evs: Omit<Ev, never>[], state = start()) =>
  evs.reduce<LogRow[]>((rows, e) => chronicle(rows, e as Ev, state, [[0], [0]], 1), []);
const ev = (e: object) => e as unknown as Ev;

describe('the Beasts battle log', () => {
  const move = one('cinderling', 'Ash').moves[0];
  it('puts a move and all of its blows on one line, with the total health lost', () => {
    const hit = (n: number, hp: number) =>
      ev({ k: 'hit', side: 1, i: 0, by: 0, amount: 10, absorbed: 0, hp, max: 90, mul: 'advantage', crit: n === 2, n, of: 2, move });
    const rows = write([ev({ k: 'use', side: 0, i: 0, move, free: false, to: [0], toSide: 1 }), hit(1, 80), hit(2, 70)]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ side: 0, name: 'Ash', verb: 'used' });
    expect(rows[0].blows).toEqual([expect.objectContaining({ side: 1, name: 'Brook', change: -20, left: 70 })]);
    expect(rows[0].tags.map(t => t.text)).toEqual(['Super effective', 'Critical hit', '2 hits']);
  });
  it('gives a fall its own line, and nothing that follows is written onto it', () => {
    const rows = write([
      ev({ k: 'use', side: 0, i: 0, move, free: false, to: [0], toSide: 1 }),
      ev({ k: 'faint', side: 1, i: 0 }),
      ev({ k: 'heal', side: 0, i: 0, amount: 5, hp: 50 }),
    ]);
    expect(rows.map(r => r.verb)).toEqual(['used', 'fainted', 'recovers']);
    expect(rows[1].fell).toBe(true);
  });
  it('writes every event of whole battles without losing the order', () => {
    let s = start(),
      rows: LogRow[] = [];
    for (let i = 0; i < 40 && s.phase !== 'over'; i++) {
      const r = resolveTurn(s, [chooseCommand(s, 0, 1), chooseCommand(s, 1, 1)]);
      for (const e of r.events) rows = chronicle(rows, e, r.state, [[0], [0]], i + 1);
      s = r.state;
    }
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.map(r => r.id)).toEqual(rows.map((_, i) => i + 1));
    expect(rows.at(-1)!.fell).toBe(true);
  });
});
describe('?unlock=all in Beasts', () => {
  it('is complete, also when the stored journal is an older one', () => {
    expect(completionPct(fixtureJournal())).toBe(100);
    const old = fixtureJournal();
    old.quests = {};
    old.secrets = [];
    old.beaten = [];
    old.milestones = [];
    const j = refreshFixture(old);
    expect(completionPct(j)).toBe(100);
    expect(Object.keys(j.quests)).toHaveLength(QUESTS.length);
    expect(j.milestones).toHaveLength(MILESTONES.length);
  });
});
