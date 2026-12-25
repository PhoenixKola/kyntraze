import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry, activeRegistry } from '../../characters/resolve';
import { fixtureHero } from './fixtures';
import { legendsFixture } from './legendsFixture';
import { CARD, CARDS, isStandard } from '../../legends/content/cards';
import { FORMS, TOP } from '../../legends/content/champions';
import { deckProblem } from '../../legends/content/decks';
import { registerLegendsHero, validateLegendsBundle } from '../../legends/content/register';
import { LEGENDS_HEROES, type Unit } from '../../legends/core/types';
import { applyAction, createMatch } from '../../legends/core/engine';
import { awakenProblem, defId, nextForm } from '../../legends/core/board';
import { viewFor } from '../../legends/core/view';
import { contentHash } from '../../legends/net/protocol';
import { act, awaken, fuse, pass, play, position, unit, resolve, held } from './../legends/kit';

const H = 'fixture-hero';
let undo: () => void,
  restoreReg: () => void,
  hashBefore = '';
beforeAll(() => {
  hashBefore = contentHash();
  restoreReg = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
  undo = registerLegendsHero(legendsFixture(), activeRegistry() as never);
});
afterAll(() => {
  undo();
  restoreReg();
});
const deck = () => legendsFixture().starter.flatMap(([id, n]) => Array<string>(n).fill(id));

describe('B64.1/2 fixture champion through the real Legends engine', () => {
  it('registration is all-or-nothing: incomplete, duplicate and mis-owned bundles are refused with named problems and leave the catalogs unchanged', () => {
    const n = [CARDS.length, FORMS.length, Object.keys(CARD).length, LEGENDS_HEROES.length];
    const missing = legendsFixture();
    missing.states = missing.states.filter(s => s.id !== `${H}_f2`);
    expect(validateLegendsBundle(missing, activeRegistry() as never).join()).toMatch(/already registered/);
    const probe = (mut: (b: ReturnType<typeof legendsFixture>) => void) => {
      const b = legendsFixture();
      b.hero = 'fixture-solo';
      mut(b);
      return validateLegendsBundle(b, activeRegistry() as never);
    };
    expect(probe(() => undefined).join()).toMatch(/not a Legends champion|forms/);
    expect(() => registerLegendsHero(legendsFixture(), activeRegistry() as never)).toThrow(/already registered/);
    expect([CARDS.length, FORMS.length, Object.keys(CARD).length, LEGENDS_HEROES.length]).toEqual(n);
  });
  it('is discoverable without editing generic filters, its starter deck is legal, shipped inventory is intact, and the fixture changes the content hash only while registered', () => {
    expect(LEGENDS_HEROES as string[]).toContain(H);
    expect(deckProblem(deck())).toBeNull();
    expect(CARDS.filter(c => (c.allegiance as string) !== H).length).toBe(144);
    expect(FORMS.filter(f => (f.allegiance as string) !== H).length).toBe(16);
    expect(isStandard(`${H}_prism`)).toBe(true);
    expect(TOP[H]).toBe(2);
    expect(contentHash()).not.toBe(hashBefore);
    expect(CARDS.filter(c => (c.allegiance as string) === H).every(c => c.kind !== 'form' && c.kind !== 'overdrive')).toBe(true);
    const bad = deck();
    bad[0] = 'fixture-draft_champion';
    expect(deckProblem(bad)).toMatch(/Unknown card/);
  });
  it('assembles a real duel from the fixture deck: opening hand, champion call, and the opponent sees no fixture hand cards', () => {
    let s = createMatch({ seed: 5, decks: [deck(), deck()] }).state;
    s = act(s, { type: 'mulligan', side: 0, cards: [] });
    s = act(s, { type: 'mulligan', side: 1, cards: [] });
    const mine = s.players[0].hand.map(c => c.card);
    expect(mine.length).toBe(4);
    const v = viewFor(s, 1);
    expect(JSON.stringify(v.players[0].hand)).not.toContain(H);
    expect((v.players[0] as { handCount?: number }).handCount ?? v.players[0].hand.length).toBe(4);
    expect(mine).toContain(`${H}_champion`); // champion call: the fixture champion is in the opening hand
    const pub = viewFor(s, 0);
    expect(pub.players[0].hand.map(c => c.card)).toEqual(mine);
  });
  it('plays champion, companion and the unique technique, awakens through both forms, fuses into Overdrive and settles the duel', () => {
    const ready = (stage: number): Unit['progress'] =>
      Object.fromEntries(
        (CARD[stage ? `${H}_f${stage}` : `${H}_champion`].goals ?? []).map(g => [g.on, Array.from({ length: g.need }, (_, i) => `k${i}`)]),
      );
    let s = position(
      { units: [`${H}_champion`, `${H}_beast`], hand: [`${H}_prism`, `${H}_bolt`], energy: 10 },
      { units: [['n_walker', { hp: 20 }]], core: 4 },
    );
    const handBefore = s.players[0].hand.length;
    s = resolve(play(s, 0, `${H}_prism`));
    expect(s.players[0].hand.length).toBeGreaterThanOrEqual(handBefore + 1); // the unique technique draws 2 (and the card itself leaves)
    expect(unit(s, 0, 0)!.progress.impact?.length).toBe(1); // the unique technique's damage counted as real goal progress (1 of 2)
    expect(awakenProblem(s, 0, unit(s, 0, 0)!.iid)).toMatch(/conditions/);
    for (let stage = 1; stage <= 2; stage++) {
      const u = unit(s, 0, 0)!;
      expect(nextForm(u)!.id).toBe(`${H}_f${stage}`);
      u.progress = ready(stage - 1);
      s.priority = 0;
      s.phase = 'main';
      s.players[0].energy = 10;
      u.hurtBy = [];
      s = awaken(s, 0, 0);
      expect(defId(unit(s, 0, 0)!)).toBe(`${H}_f${stage}`);
      s = pass(pass(s));
      s.priority = 0;
      s.phase = 'main';
    }
    expect(nextForm(unit(s, 0, 0)!)).toBeNull();
    s.priority = 0;
    s.phase = 'main';
    s.players[0].energy = 10;
    s = fuse(s, 0, 0, 1);
    expect(defId(unit(s, 0, 0)!)).toBe(`${H}_od`);
    expect(s.players[0].fused?.beast.card).toBe(`${H}_beast`);
    s.priority = 0;
    s.phase = 'main';
    s.token = 0;
    s.tokenUsed = false;
    const champ = unit(s, 0, 0)!;
    champ.exhausted = false;
    s.players[1].units = [null, null, null, null, null];
    const r = applyAction(s, { type: 'attack', side: 0, attackers: [champ.iid] });
    expect(r.ok).toBe(true);
    let t = r.ok ? r.state : s;
    t = act(t, { type: 'block', side: t.priority, blocks: [] });
    for (let i = 0; i < 6 && !t.outcome; i++) t = act(t, { type: 'pass', side: t.priority });
    expect(t.outcome).not.toBeNull();
    expect(t.outcome!.winner).toBe(0);
    void held;
  });
  it('undo removes every trace; the production inventory is exactly the shipped 144 + 16', () => {
    undo();
    restoreReg();
    expect(LEGENDS_HEROES as string[]).not.toContain(H);
    expect(CARDS.length).toBe(144);
    expect(FORMS.length).toBe(16);
    expect(CARD[`${H}_champion`]).toBeUndefined();
    expect(contentHash()).toBe(hashBefore);
    restoreReg = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
    undo = registerLegendsHero(legendsFixture(), activeRegistry() as never);
  });
});
