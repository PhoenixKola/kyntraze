/** How your decks do, and how you do against each champion: counted for ordinary duels against the computer, beside the overall record. */
import { recordOr as obj, countOr0 as n } from '../../core/valid';
import { LEGENDS_HEROES, type HeroId } from '../core/types';

export interface Rate {
  won: number;
  played: number;
}
export interface Rates {
  decks: Record<string, Rate & { name: string }>;
  foes: Partial<Record<HeroId, Rate>>;
}
const CAP = 40;
export const blankRates = (): Rates => ({ decks: {}, foes: {} });
export const percent = (r: Rate) => (r.played ? Math.round((r.won / r.played) * 100) : 0);

export function noteDuel(r: Rates, deck: { id: string; name: string }, against: readonly HeroId[], won: boolean): Rates {
  const up = (x: Rate | undefined): Rate => ({ won: (x?.won ?? 0) + (won ? 1 : 0), played: (x?.played ?? 0) + 1 }),
    { [deck.id]: old, ...rest } = r.decks,
    kept = Object.entries(rest).slice(-(CAP - 1));
  return {
    // the deck last played stands last, so the one not touched for longest is the first to go
    decks: { ...Object.fromEntries(kept), [deck.id]: { ...up(old), name: deck.name } },
    foes: { ...r.foes, ...Object.fromEntries(against.map(h => [h, up(r.foes[h])])) },
  };
}
export function validateRates(raw: unknown): Rates {
  const rate = (x: unknown): Rate | null => {
    const o = obj(x),
      played = n(o.played);
    return played ? { played, won: Math.min(played, n(o.won)) } : null;
  };
  const o = obj(raw),
    out = blankRates();
  for (const [id, x] of Object.entries(obj(o.decks)).slice(-CAP)) {
    const r = rate(x),
      name = obj(x).name;
    if (r && id.length < 40) out.decks[id] = { ...r, name: typeof name === 'string' && name ? name.slice(0, 40) : 'Deck' };
  }
  for (const h of LEGENDS_HEROES) {
    const r = rate(obj(o.foes)[h]);
    if (r) out.foes[h] = r;
  }
  return out;
}
