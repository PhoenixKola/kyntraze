/** Authored positions for lessons and practice scenarios. Each starts from a real match (so every rule applies as usual) and then places exactly the cards the lesson needs. */
import { DECKS, deckCards } from '../content/decks';
import { applyAction, createMatch } from '../core/engine';
import { RULES, type Side, type State, type Unit } from '../core/types';
import { CARD } from '../content/cards';

export interface Spec {
  hand?: string[] /** the next cards drawn, first listed is drawn first */;
  top?: string[];
  units?: (string | [string, Partial<Unit>] | null)[];
  energy?: number;
  reserve?: number;
  core?: number;
  field?: string;
}
export interface Layout {
  you?: Spec;
  foe?: Spec /** `round` sets energy to match unless overridden */;
  round?: number;
  token?: Side;
  phase?: 'mulligan' | 'main';
  yourDeck?: number;
  foeDeck?: number /** explicit deck lists, instead of two starters */;
  decks?: [string[], string[]];
  seed?: number;
}
export interface Fixture {
  state: State;
  decks: [string[], string[]];
}

/** Builds a position with you to act (or the foe, if it holds the token) and every card an ordinary card. */
export function stage(l: Layout = {}): Fixture {
  const decks: [string[], string[]] = l.decks ?? [deckCards(DECKS[l.yourDeck ?? 0]), deckCards(DECKS[l.foeDeck ?? 1])];
  let s = createMatch({ seed: l.seed ?? 11, decks }).state;
  s.first = 0;
  s.token = 0;
  s.priority = 0;
  s.initiator = 0;
  const place = (i: Side, spec: Spec) => {
    const p = s.players[i];
    if (spec.top)
      for (const c of [...spec.top].reverse()) {
        const at = p.deck.findIndex(x => x.card === c);
        if (at >= 0) p.deck.splice(at, 1);
        p.deck.push({ iid: ++s.nextId, card: c });
      }
    if (spec.hand) {
      p.deck = p.deck.concat(p.hand);
      p.hand = spec.hand.map(card => ({ iid: ++s.nextId, card }));
    }
  };
  place(0, l.you ?? {});
  place(1, l.foe ?? {});
  if (l.phase !== 'mulligan')
    for (const side of [0, 1] as Side[]) {
      const r = applyAction(s, { type: 'mulligan', side, cards: [] });
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
  const round = l.round ?? 1;
  s.round = round;
  s.token = l.token ?? 0;
  [l.you ?? {}, l.foe ?? {}].forEach((spec, i) => {
    const p = s.players[i],
      max = Math.min(RULES.energyMax, round);
    if (l.phase !== 'mulligan') {
      p.maxEnergy = max;
      p.energy = spec.energy ?? max;
      p.reserve = spec.reserve ?? 0;
      p.core = spec.core ?? RULES.core;
    }
    p.field = spec.field ? { iid: ++s.nextId, card: spec.field } : null;
    p.units = [0, 1, 2, 3, 4].map(slot => {
      const u = spec.units?.[slot];
      if (!u) return null;
      const [card, over] = typeof u === 'string' ? [u, {}] : u;
      if (!CARD[card]) throw new Error(`unknown card ${card}`);
      return {
        iid: ++s.nextId,
        card,
        owner: i as Side,
        slot,
        damage: 0,
        atk: 0,
        hp: 0,
        roundAtk: 0,
        roundHp: 0,
        keywords: Object.fromEntries((CARD[card].keywords ?? []).map(k => [k, 'permanent'])),
        exhausted: false,
        relic: null,
        marks: {},
        guard: 0,
        form: 0,
        overdrive: false,
        progress: {},
        hurtBy: [],
        uses: {},
        ...over,
      } as Unit;
    });
  });
  if (l.phase !== 'mulligan')
    Object.assign(s, {
      phase: 'main',
      priority: s.token,
      initiator: s.token,
      tokenUsed: false,
      mainPasses: 0,
      windowPasses: 0,
      attack: null,
      stack: [],
    });
  return { state: s, decks };
}
