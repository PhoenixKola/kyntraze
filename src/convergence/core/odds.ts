/** Practice fights: how your formation does against the next opponent's as both stand now. The seeds never touch the match seed, so nothing here can foretell the real fight. */
import { simulate } from './battle';
import type { BattleSpec } from './battle/shared';
import { hash32 } from './rng';

export const BOUTS = 12;
export interface Odds {
  fought: number;
  won: number;
  /** the enemy unit that hurts you most */ threat: string | null;
  /** your unit that most often falls first */ weak: string | null;
}
export type Verdict = 'favoured' | 'even' | 'behind';
export const verdictOf = (o: Odds): Verdict => (o.won / o.fought >= 0.67 ? 'favoured' : o.won / o.fought >= 0.34 ? 'even' : 'behind');

/** One practice fight per step, so a caller can spread them over time; the last value is the full count. */
export function* practise(specs: readonly BattleSpec[], bouts = BOUTS): Generator<Odds> {
  const dealt: Record<string, number> = {},
    first: Record<string, number> = {},
    of = new Map(specs.map(s => [s.uid, s])),
    top = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  let won = 0;
  if (![0, 1].every(side => specs.some(s => s.side === side))) return;
  for (let i = 0; i < bouts; i++) {
    const r = simulate(specs, hash32('practice', i));
    if (r.winner === 0) won++;
    for (const s of specs) if (s.side === 1) dealt[s.def] = (dealt[s.def] ?? 0) + (r.tally[s.uid]?.dealt ?? 0);
    const down = r.events.find(e => e.kind === 'death' && of.get(e.actor)?.side === 0);
    if (down) {
      const def = of.get(down.actor)!.def;
      first[def] = (first[def] ?? 0) + 1;
    }
    yield { fought: i + 1, won, threat: top(dealt), weak: top(first) };
  }
}
