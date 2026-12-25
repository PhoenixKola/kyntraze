import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { echoOfHero, echoHeroes } from '../../beasts/content/echoes';
import { ECHOES, SPECIES_BY_ID, learnset } from '../../beasts/content/species';
import { MOVE, SIGNATURES } from '../../beasts/content/moves';
import { wildTable, ZONE_INFO } from '../../beasts/content/campaign';
import { OPPONENT_BY_ID } from '../../beasts/content/opponents';
import { applyBattle, availableOpponent, fixtureJournal, trainerBattle, setFlag } from '../../beasts/core/session';
import {
  defaultRules,
  fighterFromCreature,
  legalCommands,
  newBattle,
  replaceFainted,
  resolveTurn,
  type BattleState,
} from '../../beasts/core/battle';
import { chooseCommand, chooseReplacement } from '../../beasts/core/ai';
import { makeCreature } from '../../beasts/core/progress';
import { parseJournal } from '../../beasts/save/save';

const play = (s: BattleState, seed: number): BattleState => {
  for (let i = 0; i < 300 && s.phase !== 'over'; i++) {
    if (s.phase === 'replace') {
      for (const sd of [0, 1] as const) if (s.need[sd]) s = replaceFainted(s, sd, chooseReplacement(s, sd)).state;
      continue;
    }
    s = resolveTurn(s, [chooseCommand(s, 0, seed + i), chooseCommand(s, 1, seed + i + 1)]).state;
  }
  return s;
};

describe('B66 Beasts: Orvath, Celestial Leviathan Echo (production content)', () => {
  it('is linked to the canonical companion, legendary, stone, with a unique signature and three authored moves', () => {
    expect(echoOfHero('astra')).toEqual({ companion: 'orvath', species: 'orvath_echo', trial: 'trial_weight' });
    expect(echoHeroes()).toContain('astra');
    expect(ECHOES).toContain('orvath_echo');
    const sp = SPECIES_BY_ID.orvath_echo;
    expect(sp.rarity).toBe('legend');
    expect(sp.aff).toBe('stone');
    expect(sp.signature).toBe('leviathan_coil');
    expect(SIGNATURES.map(m => m.id)).toContain('leviathan_coil');
    for (const m of ['leviathan_coil', 'gravitic_anchor', 'horizon_break']) expect(MOVE[m], m).toBeTruthy();
    expect(learnset('orvath_echo').map(l => l.move)).toEqual(expect.arrayContaining(['gravitic_anchor', 'horizon_break']));
    const bs = Object.values(sp.base).reduce((a, b) => a + b, 0);
    expect(bs).toBeGreaterThanOrEqual(395);
    expect(bs).toBeLessThanOrEqual(425); // peer legendary envelope
    expect(MOVE.horizon_break.charge).toBe(true);
    expect(MOVE.horizon_break.effects.some(e => e.k === 'recoil')).toBe(true); // the explicit trade-off
    expect(MOVE.leviathan_coil.effects.map(e => e.k).sort()).toEqual(['inflict', 'ward']); // pressure + guard, not another drain
  });
  it('is never wild: only the trial grants it', () => {
    for (const z of ZONE_INFO) expect(wildTable(z.id).some(w => w.species === 'orvath_echo')).toBe(false);
  });
  it('the trial is gated, won through a real battle, binds the echo exactly once and survives a save round trip', () => {
    const j = fixtureJournal();
    j.team = j.team.slice(0, 4);
    j.beaten = [];
    j.flags = {};
    j.storage = [];
    const o = OPPONENT_BY_ID.trial_weight;
    expect(availableOpponent(j, o).ok).toBe(false);
    setFlag(j, 'seal_spire');
    expect(availableOpponent(j, o).ok).toBe(true);
    for (const c of j.team) {
      c.level = 70;
      c.hp = 99999;
    }
    const state = play(trainerBattle(j, o, 7), 7);
    expect(state.result?.winner).toBe(0);
    const out = applyBattle(j, state, { zone: 'quarry', opponent: o });
    expect(out.won).toBe(true);
    expect(out.bound?.species).toBe('orvath_echo');
    expect(j.flags.trial_weight).toBe(1);
    expect([...j.team, ...j.storage].filter(c => c.species === 'orvath_echo').length).toBe(1);
    const again = trainerBattle(j, o, 8);
    void again;
    expect(availableOpponent(j, o).ok).toBe(false); // already beaten: no second reward
    const back = parseJournal(JSON.stringify(j));
    expect(back.ok).toBe(true);
    if (back.ok) expect([...back.journal.team, ...back.journal.storage].some(c => c.species === 'orvath_echo')).toBe(true);
  });
  it('fights with its own moves in a real battle: Leviathan Coil snares the foe and wards the echo, then the duel settles', () => {
    const j = fixtureJournal();
    const echo = makeCreature(j, 'orvath_echo', 30, 'trial', 50);
    echo.hp = 9999;
    const foe = makeCreature(j, 'solcrest', 30, 'gift', 30);
    foe.hp = 9999;
    let s = newBattle(
      { name: 'Me', fighters: [fighterFromCreature(echo)], items: {}, kind: 'trainer', skill: 1 } as never,
      { name: 'Foe', fighters: [fighterFromCreature(foe)], items: {}, kind: 'trainer', skill: 1 } as never,
      defaultRules(),
      3,
    );
    const slot = s.sides[0].fighters[0].moves.indexOf('leviathan_coil');
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(legalCommands(s, 0).some(c => c.t === 'move' && c.slot === slot)).toBe(true);
    const foeBefore = s.sides[1].fighters[0].hp;
    s = resolveTurn(s, [{ t: 'move', slot }, { t: 'brace' }]).state;
    expect(s.sides[1].fighters[0].hp).toBeLessThan(foeBefore);
    s = play(s, 5);
    expect(s.phase).toBe('over');
  });
  it('ships its art: creature render and Astra mentor portrait', () => {
    expect(existsSync('public/art/beasts/sp/orvath_echo.webp')).toBe(true);
    expect(existsSync('public/art/beasts/npc/astra.webp')).toBe(true);
    expect(OPPONENT_BY_ID.trial_weight.portrait).toBe('astra');
  });
});
