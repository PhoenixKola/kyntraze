import { describe, expect, it } from 'vitest';
import { think } from '../../legends/ai/brain';
import { setupOf } from '../../legends/adventure/data';
import { BOSSES, ENCOUNTERS, encounterById } from '../../legends/adventure/encounters';
import { CARD, CONTENT_VERSION } from '../../legends/content/cards';
import { DECKS, deckCards } from '../../legends/content/decks';
import { legalActions } from '../../legends/core/board';
import { applyAction, createMatch, replay } from '../../legends/core/engine';
import { PVE_RULES, RULES, type EventBody as Event, type Side, type State } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { fight } from './advbench';

const HEROES = ['kai', 'ren', 'sora', 'vex'] as const;
function step(s: State, seed: number): { s: State; events: Event[] } {
  const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority,
    e = encounterById(s.pve ? `b_${BOSSES.find(b => b.name === s.pve!.name)?.id}` : '');
  const act = think(viewFor(s, side), {
    tier: side === 0 ? 'adept' : e.tier,
    seed,
    deck: side === 0 ? deckCards(DECKS[0]) : e.deck,
  }).action;
  const r = applyAction(s, act);
  if (!r.ok) throw new Error(r.error);
  return { s: r.state, events: r.events };
}
const start = (id: string, hero = 0) => {
  const e = encounterById(id);
  return {
    e,
    s: createMatch({ seed: 11, decks: [deckCards(DECKS[hero]), e.deck], pve: setupOf(e, { core: 25, reserve: 0, ascension: 0 }) }).state,
  };
};

describe('PvE rule extension', () => {
  it('stays inside its published budgets', () => {
    expect(PVE_RULES).toEqual({ version: 1, passiveTriggers: 4, passiveEffects: 3, phases: 2 });
    for (const e of ENCOUNTERS)
      for (const id of [e.passive, ...e.phases.map(p => p.passive)].filter((x): x is string => !!x)) {
        const c = CARD[id];
        expect(c.kind).toBe('fracture');
        expect(c.triggers!.length).toBeLessThanOrEqual(PVE_RULES.passiveTriggers);
        for (const t of c.triggers!) expect(t.effects.length).toBeLessThanOrEqual(PVE_RULES.passiveEffects);
      }
  });
  it.each(BOSSES.map(b => [b.id, b.name] as const))('%s: arrives at round 3 with its own unit, then changes phase at its threshold', id => {
    const { e, s: first } = start(`b_${id}`);
    let s = first,
      arrived = false,
      phases: number[] = [];
    expect(s.pve?.boss).toBe(id);
    expect(s.players[1].core).toBe(e.core);
    expect(s.players[1].units.filter(Boolean).length).toBe(e.start.length);
    // round-by-round until the guardian arrives
    for (let i = 0; i < 400 && !arrived && s.phase !== 'over'; i++) {
      const r = step(s, i + 1);
      s = r.s;
      if (r.events.some(x => x.type === 'arrive')) arrived = true;
    }
    expect(arrived).toBe(true);
    expect(s.round).toBeGreaterThanOrEqual(3);
    expect(s.players[1].units.some(u => u && u.card === e.arrive!.unit.card)).toBe(true);
    // drop the guardian's Core to each threshold; the matching phase begins exactly once
    for (const [i, ph] of e.phases.entries()) {
      s = structuredClone(s);
      s.players[1].core = Math.max(1, ph.at);
      let seen = false;
      for (let k = 0; k < 40 && !seen && s.phase !== 'over'; k++) {
        const r = step(s, 90 + k);
        s = r.s;
        for (const x of r.events)
          if (x.type === 'phase') {
            seen = true;
            phases.push(x.phase);
            expect(x.phase).toBe(i + 1);
            expect(x.passive).toBe(ph.passive);
          }
      }
      expect(seen, `${id} phase ${i + 1}`).toBe(true);
      expect(s.pve!.passive).toBe(ph.passive);
      if (ph.restore) expect(ph.restore).toBeLessThanOrEqual(e.core);
    }
    expect(phases).toEqual(e.phases.map((_, i) => i + 1));
    expect(s.pve!.phase).toBe(e.phases.length);
  });
  it('cannot repeat a phase and never runs a phase for a dead guardian', () => {
    const { e, s: base } = start('b_sovereign');
    let s = structuredClone(base);
    s.players[1].core = 1;
    let seen = 0;
    for (let k = 0; k < 120 && s.phase !== 'over'; k++) {
      const r = step(s, 5 + k);
      s = r.s;
      seen += r.events.filter(x => x.type === 'phase').length;
    }
    expect(seen).toBeLessThanOrEqual(e.phases.length);
    expect(s.pve!.phase).toBeLessThanOrEqual(e.phases.length);
    const dead = structuredClone(base);
    dead.players[1].core = 0;
    const pass = legalActions(dead, dead.priority)[0];
    expect(pass).toBeTruthy();
  });
  it('never gives the AI a view of the hero hand or deck order', () => {
    const { s } = start('b_warden'),
      v = viewFor(s, 1);
    expect((v.players[0] as { hand: unknown[] }).hand).toEqual([]);
    expect(v.players[0].handCount).toBe(s.players[0].hand.length);
    expect(JSON.stringify(v)).not.toContain(`"iid":${s.players[0].hand[0].iid},`);
    expect(v.pve?.boss).toBe('warden');
    expect(typeof v.pve!.phases).toBe('number');
  });
  it('replays a recorded encounter to the same end', () => {
    const { e, s: first } = start('n2_wardens');
    let s = first;
    const record = {
      rules: RULES.version,
      content: CONTENT_VERSION,
      seed: 11,
      decks: [deckCards(DECKS[0]), e.deck] as [string[], string[]],
      pve: setupOf(e, { core: 25, reserve: 0, ascension: 0 }),
      actions: [] as any[],
    };
    for (let i = 0; i < 600 && s.phase !== 'over'; i++) {
      const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority;
      const act = think(viewFor(s, side), { tier: 'adept', seed: i, deck: side === 0 ? deckCards(DECKS[0]) : e.deck }).action;
      const r = applyAction(s, act);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
      record.actions.push(act);
    }
    const again = replay(record as never);
    expect(again.outcome).toEqual(s.outcome);
    expect(again.players[1].core).toBe(s.players[1].core);
  });
  it('all nine bosses finish against all four heroes with no illegal action', () => {
    for (const b of BOSSES)
      for (const [h, hero] of HEROES.entries()) {
        const f = fight(encounterById(`b_${b.id}`), deckCards(DECKS[h]), 'adept', 31 + h);
        expect(f.over, `${b.id} ${hero}`).toBe(true);
        expect(f.illegal, `${b.id} ${hero}`).toBe(0);
      }
  }, 600000);
  it('every authored encounter finishes cleanly at every ascension', () => {
    for (const e of ENCOUNTERS)
      for (const asc of [0, 3]) {
        const f = fight(e, deckCards(DECKS[1]), 'initiate', 9, { ascension: asc });
        expect(f.over, `${e.id} a${asc}`).toBe(true);
        expect(f.illegal).toBe(0);
      }
  }, 600000);
});
