/** Known positions for the practice lab: each drops you into the moment you want to rehearse, using your own deck and champion. */
import { CARD } from '../content/cards';
import { TOP } from '../content/champions';
import { deckCards, type Deck } from '../content/decks';
import type { HeroId } from '../core/types';
import { stage, type Fixture, type Layout } from './fixtures';

export interface Scenario {
  id: string;
  name: string;
  blurb: string;
  build?: (you: Deck, foe: Deck) => Fixture;
}
const heroOf = (d: Deck): HeroId => d.heroes[0];
/** cheap, distinct cards from a deck for a rehearsal hand */
const handOf = (d: Deck): string[] => {
  const ids = d.list.map(([id]) => id).filter(id => !['champion', 'familiar'].includes(CARD[id].kind) && CARD[id].cost <= 3),
    out: string[] = [];
  for (const k of ['unit', 'technique', 'relic', 'fracture']) {
    const c = ids.find(id => CARD[id].kind === k && !out.includes(id));
    if (c) out.push(c);
  }
  for (const id of ids) {
    if (out.length >= 4) break;
    if (!out.includes(id)) out.push(id);
  }
  return out;
};
const board = (d: Deck, n: number): string[] =>
  d.list
    .map(([id]) => id)
    .filter(id => CARD[id].kind === 'unit')
    .slice(0, n);
const layout = (you: Deck, foe: Deck, l: Layout): Fixture => stage({ decks: [deckCards(you), deckCards(foe)], ...l });

export const SCENARIOS: readonly Scenario[] = [
  { id: 'duel', name: 'A full duel', blurb: 'Start from the opening hand, as usual.' },
  {
    id: 'awaken',
    name: 'Ready to awaken',
    blurb: 'Your champion has met its condition. Awaken, then press on.',
    build: (you, foe) => {
      const c = `${heroOf(you)}_champion`;
      return layout(you, foe, {
        round: 6,
        token: 0,
        you: {
          hand: handOf(you),
          units: [
            [
              c,
              {
                progress: Object.fromEntries((CARD[c].goals ?? []).map(g => [g.on, Array.from({ length: g.need }, (_, i) => `seed${i}`)])),
              },
            ],
          ],
        },
        foe: { units: board(foe, 2), hand: handOf(foe) },
      });
    },
  },
  {
    id: 'fusion',
    name: 'Fusion window',
    blurb: 'Your champion stands in its highest form beside its familiar. Fuse, and use the Overdrive well.',
    build: (you, foe) => {
      const h = heroOf(you);
      return layout(you, foe, {
        round: 8,
        token: 0,
        you: { hand: handOf(you), units: [[`${h}_champion`, { form: TOP[h] }], `${h}_beast`] },
        foe: { units: board(foe, 3), hand: handOf(foe) },
      });
    },
  },
  {
    id: 'pressure',
    name: 'Under pressure',
    blurb: 'Low on Core against a wide board. Find the blocks that keep you alive.',
    build: (you, foe) =>
      layout(you, foe, {
        round: 7,
        token: 1,
        you: { core: 9, energy: 3, hand: handOf(you), units: board(you, 2) },
        foe: { units: board(foe, 4), hand: handOf(foe) },
      }),
  },
  {
    id: 'board',
    name: 'A crowded board',
    blurb: 'Five units each, mid-game, with the attack token in your hand.',
    build: (you, foe) =>
      layout(you, foe, {
        round: 9,
        token: 0,
        you: { energy: 9, hand: handOf(you), units: board(you, 4), core: 20 },
        foe: { units: board(foe, 5), hand: handOf(foe), core: 20 },
      }),
  },
  {
    id: 'sprint',
    name: 'Last stretch',
    blurb: 'The enemy Core is nearly broken. Can you finish it before they recover?',
    build: (you, foe) =>
      layout(you, foe, {
        round: 10,
        token: 0,
        you: { hand: handOf(you), units: board(you, 3) },
        foe: { core: 5, units: board(foe, 2), hand: handOf(foe) },
      }),
  },
];
export const scenarioById = (id: string) => SCENARIOS.find(s => s.id === id) ?? SCENARIOS[0];
