import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry, activeRegistry } from '../../characters/resolve';
import { fixtureHero } from './fixtures';
import { beastsFixture } from './modeFixtures';
import { registerBeastsEcho, validateBeastsBundle } from '../../beasts/content/register';
import { ECHO_LINKS, echoOfHero, echoHeroes } from '../../beasts/content/echoes';
import { ECHOES, SPECIES, learnset } from '../../beasts/content/species';
import { MOVE, MOVES } from '../../beasts/content/moves';
import { wildTable, ZONE_INFO } from '../../beasts/content/campaign';
import { OPPONENTS, OPPONENT_BY_ID } from '../../beasts/content/opponents';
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
import { contentHash } from '../../beasts/net/protocol';
import { AREAS } from '../../beasts/world/areaData';

const H = 'fixture-hero';
let undo: () => void,
  restoreReg: () => void,
  hashBefore = '';
beforeAll(() => {
  hashBefore = contentHash();
  restoreReg = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
  undo = registerBeastsEcho(beastsFixture(), activeRegistry() as never);
});
afterAll(() => {
  undo();
  restoreReg();
});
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

describe('B64.2 fixture companion echo through the real Beasts engine', () => {
  it('registration is validated and all-or-nothing', () => {
    const noSig = beastsFixture();
    noSig.species = { ...noSig.species, id: 'x_echo', signature: 'nope' };
    noSig.trial = { ...noSig.trial, id: 'x_trial', team: [{ species: 'x_echo', level: 26 }] };
    expect(validateBeastsBundle({ ...noSig, hero: H }, activeRegistry() as never).join()).toMatch(/already has an echo/);
    const b2 = beastsFixture();
    b2.hero = 'nobody';
    expect(() => registerBeastsEcho(b2, activeRegistry() as never)).toThrow(/not a Beasts-linked/);
    const n = [SPECIES.length, MOVES.length, OPPONENTS.length, ECHO_LINKS.length];
    expect(() => registerBeastsEcho(beastsFixture(), activeRegistry() as never)).toThrow(/already/);
    expect([SPECIES.length, MOVES.length, OPPONENTS.length, ECHO_LINKS.length]).toEqual(n);
  });
  it('the echo link, species, move and trial are discoverable without editing generic tables; shipped inventory is intact', () => {
    expect(echoOfHero(H)?.species).toBe('fixture_sprite_echo');
    expect(echoHeroes()).toContain(H);
    expect(SPECIES.filter(s => s.id !== 'fixture_sprite_echo').length).toBe(39);
    expect(ECHOES.length).toBe(6);
    expect(OPPONENTS.filter(o => o.kind === 'trial').length).toBe(6);
    expect(learnset('fixture_sprite_echo').map(l => l.move)).toContain('fixture_prism');
    expect(contentHash()).not.toBe(hashBefore);
    for (const z of ZONE_INFO) expect(wildTable(z.id).some(w => w.species === 'fixture_sprite_echo')).toBe(false); // only the trial grants it
  });
  it('the trial is gated, fought with the real trainer battle, and acquisition adds the echo to the journal, which survives a save round trip', () => {
    const j = fixtureJournal();
    j.team = j.team.slice(0, 4);
    j.beaten = [];
    j.flags = {};
    j.storage = [];
    setFlag(j, 'seal_spire');
    const o = OPPONENT_BY_ID.trial_fixture;
    expect(availableOpponent(j, o).ok).toBe(true);
    const locked = fixtureJournal();
    locked.flags = {};
    expect(availableOpponent(locked, o).ok).toBe(false);
    for (const c of j.team) {
      c.level = 70;
      c.hp = 99999;
    }
    const start = trainerBattle(j, o, 7);
    start.sides[0].skill = 2; // the player chooses with care; the default side 0 only picks at random
    const state = play(start, 7);
    expect(state.result?.reason, JSON.stringify(state.result)).not.toBe('timeout');
    expect(state.result?.winner).toBe(0);
    const out = applyBattle(j, state, { zone: 'heart', opponent: o });
    expect(out.won).toBe(true);
    expect(out.bound?.species).toBe('fixture_sprite_echo');
    expect(j.beaten).toContain('trial_fixture');
    expect(j.flags.trial_fixture).toBe(1);
    const mine = [...j.team, ...j.storage].filter(c => c.species === 'fixture_sprite_echo');
    expect(mine.length).toBe(1);
    expect(mine[0].caught).toBe('trial');
    const back = parseJournal(JSON.stringify(j));
    expect(back.ok).toBe(true);
    if (back.ok) expect([...back.journal.team, ...back.journal.storage].some(c => c.species === 'fixture_sprite_echo')).toBe(true);
    void state;
  });
  it('the echo fights with its authored signature in a real battle: drain heals it and silences the foe, then settlement happens', () => {
    const j = fixtureJournal();
    const echo = makeCreature(j, 'fixture_sprite_echo', 30, 'trial', 50);
    echo.hp = 9999;
    const foe = makeCreature(j, 'solcrest', 30, 'gift', 30);
    foe.hp = 9999;
    let s = newBattle(
      { name: 'Me', fighters: [fighterFromCreature(echo)], items: {}, kind: 'trainer', skill: 1 } as never,
      { name: 'Foe', fighters: [fighterFromCreature(foe)], items: {}, kind: 'trainer', skill: 1 } as never,
      defaultRules(),
      3,
    );
    const slot = s.sides[0].fighters[0].moves.indexOf('fixture_prism');
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(legalCommands(s, 0).some(c => c.t === 'move' && c.slot === slot)).toBe(true);
    s.sides[0].fighters[0].hp = Math.floor(s.sides[0].fighters[0].max.hp * 0.5);
    const before = s.sides[0].fighters[0].hp,
      foeBefore = s.sides[1].fighters[0].hp;
    s = resolveTurn(s, [{ t: 'move', slot }, { t: 'brace' }]).state;
    expect(s.sides[1].fighters[0].hp).toBeLessThan(foeBefore);
    expect(s.sides[0].fighters[0].hp).toBeGreaterThan(before);
    expect(JSON.stringify(s.sides[1].fighters[0].st)).toContain('silence');
    s = play(s, 5);
    expect(s.phase).toBe('over');
    expect(s.result).toBeTruthy();
  });
  it("the trial stands on its zone's world screen as a reachable spot; a spot off the ground or crowding another is refused, and undo removes it", () => {
    const spot = AREAS.heart!.spots.find(x => x.id === 'trial_fixture');
    expect(spot).toMatchObject({ kind: 'trial', opponent: 'trial_fixture', at: { x: 680, y: 760 } });
    const probe = (at: { x: number; y: number }) => {
      const b = beastsFixture();
      b.hero = 'nobody';
      return validateBeastsBundle({ ...b, hero: H, spot: { ...b.spot, at } }, activeRegistry() as never).join();
    };
    expect(probe({ x: 5, y: 5 })).toMatch(/off the walkable ground/);
    expect(probe({ x: 1300, y: 410 })).toMatch(/crowds another spot/);
    const n = AREAS.heart!.spots.length;
    undo();
    expect(AREAS.heart!.spots.length).toBe(n - 1);
    expect(AREAS.heart!.spots.some(x => x.id === 'trial_fixture')).toBe(false);
    undo = registerBeastsEcho(beastsFixture(), activeRegistry() as never);
  });
  it('undo restores the shipped tables and the content hash', () => {
    undo();
    restoreReg();
    expect(SPECIES.length).toBe(39);
    expect(MOVE.fixture_prism).toBeUndefined();
    expect(OPPONENTS.length).toBe(OPPONENTS.filter(o => o.id !== 'trial_fixture').length);
    expect(ECHOES.length).toBe(5);
    expect(echoOfHero(H)).toBeUndefined();
    expect(contentHash()).toBe(hashBefore);
    restoreReg = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
    undo = registerBeastsEcho(beastsFixture(), activeRegistry() as never);
  });
});
