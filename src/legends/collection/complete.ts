/** Finishes a deck around what is already in it: a champion first, then the costs and kinds a deck of its size is short of, only with cards you own. */
import { CARD, CARDS, isUnitCard } from '../content/cards';
import { maxCopies } from '../content/decks';
import type { HeroId } from '../core/types';

/** share of a deck at each cost, 1 (or less) to 6 (or more) */
const CURVE = [0.16, 0.24, 0.22, 0.17, 0.12, 0.09],
  UNITS = 0.52;
const slot = (id: string) => Math.max(1, Math.min(6, CARD[id].cost)) - 1;
export function completeDeck(cards: Record<string, number>, sides: readonly HeroId[], own: (id: string) => number, size: number) {
  const out = { ...cards },
    room = (id: string) => (out[id] ?? 0) < Math.min(own(id), maxCopies(id)),
    pool = CARDS.filter(c => c.allegiance === 'neutral' || sides.includes(c.allegiance as HeroId)).map(c => c.id);
  let list = Object.entries(out).flatMap(([id, n]) => Array<string>(n).fill(id));
  const take = (id: string) => {
    out[id] = (out[id] ?? 0) + 1;
    list = [...list, id];
  };
  if (list.length < size && !list.some(id => CARD[id].kind === 'champion')) {
    const lead = sides.flatMap(h => pool.filter(id => CARD[id].allegiance === h && CARD[id].kind === 'champion' && room(id)))[0];
    if (lead) take(lead);
  }
  while (list.length < size) {
    const heroes = new Set(list.filter(id => CARD[id].kind === 'champion').map(id => CARD[id].allegiance)),
      units = list.filter(id => isUnitCard(CARD[id])).length,
      count = (h: string) => list.filter(id => CARD[id].allegiance === h).length;
    const score = (id: string) => {
      const c = CARD[id],
        held = out[id] ?? 0,
        at = slot(id);
      return (
        (CURVE[at] * size - list.filter(x => slot(x) === at).length) * 1.5 +
        (isUnitCard(c) ? UNITS * size - units : (1 - UNITS) * size - (list.length - units)) * 0.6 +
        (c.allegiance === 'neutral' ? 0 : 3 - (sides.length > 1 ? count(c.allegiance) * 0.15 : 0)) +
        (c.kind === 'champion' ? 1 : c.kind === 'familiar' ? 4 : 0) +
        (held === 1 ? 1 : held > 1 ? -2 : 0)
      );
    };
    const best = pool
      .filter(id => room(id) && ((CARD[id].kind !== 'champion' && CARD[id].kind !== 'familiar') || heroes.has(CARD[id].allegiance)))
      .map(id => ({ id, v: score(id) }))
      .sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1))[0];
    if (!best) break;
    take(best.id);
  }
  return out;
}
