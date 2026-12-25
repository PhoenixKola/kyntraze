import { baselineAction } from '../../legends/ai/baseline';
import { think, type Decision, type Mind } from '../../legends/ai/brain';
import { CARD } from '../../legends/content/cards';
import { TOP } from '../../legends/content/champions';
import { ALL_DECKS, deckCards } from '../../legends/content/decks';
import { legalActions } from '../../legends/core/board';
import { applyAction, createMatch } from '../../legends/core/engine';
import { RULES, type Action, type Side, type State } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';

/** a player: the B44 baseline, or a tier */
export type Player = 'baseline' | Mind['tier'] | `${Mind['tier']}|${string}`;
export interface Tally {
  seed: number;
  winner: Side | null;
  first: Side;
  rounds: number;
  illegal: number;
  steps: number;
  nodes: number[];
  ms: number[];
  forms: [number, number];
  fused: [boolean, boolean];
  reason: string;
  over: boolean;
}
/** One whole duel, each side deciding only from its own view. Counts every refused action, node and millisecond. */
export function playDuel(seed: number, a: number, b: number, players: [Player, Player] = ['adept', 'adept']): Tally {
  const decks = [deckCards(ALL_DECKS[a]), deckCards(ALL_DECKS[b])] as [string[], string[]],
    t: Tally = {
      seed,
      winner: null,
      first: 0,
      rounds: 0,
      illegal: 0,
      steps: 0,
      nodes: [],
      ms: [],
      forms: [0, 0],
      fused: [false, false],
      reason: '',
      over: false,
    };
  let s: State = createMatch({ seed, decks }).state;
  t.first = s.first;
  for (let i = 0; i < 1200 && s.phase !== 'over'; i++) {
    const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority,
      who = players[side],
      v = viewFor(s, side),
      t0 = performance.now();
    let act: Action,
      d: Decision | null = null;
    if (who === 'baseline') act = baselineAction(v);
    else {
      const [tier, tune] = who.split('|') as [Mind['tier'], string | undefined];
      d = think(v, { tier, seed: seed * 7 + side, deck: decks[side], tune: tune ? JSON.parse(tune) : undefined });
      act = d.action;
    }
    t.ms.push(performance.now() - t0);
    if (d) t.nodes.push(d.nodes);
    if (!legalActions(s, side).length) {
      t.illegal++;
      break;
    }
    const r = applyAction(s, act);
    if (!r.ok) {
      t.illegal++;
      const p = applyAction(s, { type: 'pass', side });
      if (!p.ok) break;
      s = p.state;
      continue;
    }
    for (const e of r.events) {
      if (e.type === 'awaken') t.forms[e.side] = Math.max(t.forms[e.side], CARD[e.card].stage!);
      if (e.type === 'fuse') t.fused[e.side] = true;
    }
    s = r.state;
    t.steps++;
    for (const p of s.players) if (p.hand.length > RULES.handMax) t.illegal++;
  }
  t.over = s.phase === 'over';
  t.winner = s.outcome?.winner ?? null;
  t.rounds = s.round;
  t.reason = s.outcome?.reason ?? '';
  return t;
}
export const topOf = (deck: number) => TOP[ALL_DECKS[deck].heroes[0]];
