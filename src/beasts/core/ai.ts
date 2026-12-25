/** Opponent AI. Skill 0 = wild (random legal technique), 1 = trainer (prefers advantage and affordable damage), 2 = guardian (also braces to regain energy, heals, avoids bad matchups), 3 = duel bot. */
import { MOVE } from '../content/moves';
import { SPECIES_BY_ID } from '../content/species';
import { matchup } from './stats';
import { activeOf, bestReplacement, forecast, legalCommands, type BattleState, type Command } from './battle';
import { Rng } from './rng';

export function chooseCommand(state: BattleState, side: 0 | 1, seed: number): Command {
  const rng = new Rng(seed),
    legal = legalCommands(state, side),
    sd = state.sides[side],
    skill = sd.skill;
  const moves = legal.filter((c): c is Extract<Command, { t: 'move' }> => c.t === 'move');
  if (moves.length === 1 && legal.length && activeOf(state, side).charging) return moves[0];
  const f = activeOf(state, side),
    foe = activeOf(state, side === 0 ? 1 : 0);
  if (skill === 0) return rng.chance(0.12) ? { t: 'brace' } : moves.length ? rng.pick(moves) : { t: 'brace' };
  let best: Command = { t: 'brace' },
    bestScore = f.energy < 40 ? 6 : 1;
  const foeAff = SPECIES_BY_ID[foe.species].aff,
    myAff = SPECIES_BY_ID[f.species].aff;
  for (const c of moves) {
    const fc = forecast(state, side, c.slot);
    if (!fc) continue;
    const mv = MOVE[f.moves[c.slot]];
    let score = ((fc.min + fc.max) / 2) * (fc.acc / 100);
    if (mv.cat === 'status')
      score =
        14 +
        (mv.effects.some(e => e.k === 'heal') && f.hp / f.max.hp < 0.5 ? 40 : 0) +
        (mv.effects.some(e => e.k === 'inflict' && e.to === 'foe') && skill >= 1 ? 12 : 0);
    if (foe.hp <= fc.min) score += 80;
    else if (foe.hp <= fc.max) score += 30;
    if (mv.signature) score += 6;
    if (mv.charge) score *= 0.85;
    if (fc.cost > f.energy - 10) score -= 4;
    if (skill >= 2 && mv.prio > 0 && foe.hp <= fc.max) score += 25;
    score += rng.range(0, skill >= 2 ? 3 : 10);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  if (skill >= 1) {
    const heal = legal.find(
      (c): c is Extract<Command, { t: 'item' }> =>
        c.t === 'item' && c.target === sd.active && f.hp / f.max.hp < 0.3 && (c.item === 'tonic' || c.item === 'draught'),
    );
    if (heal && rng.chance(0.7)) return heal;
  }
  if (skill >= 2) {
    const bad = matchup(foeAff, myAff) === 'advantage' && matchup(myAff, foeAff) !== 'advantage';
    if (bad && bestScore < 40) {
      const idx = bestReplacement(state, side);
      const sw = legal.find(c => c.t === 'switch' && c.to === idx);
      if (sw && rng.chance(0.5)) return sw;
    }
  }
  return best;
}
export const chooseReplacement = (state: BattleState, side: 0 | 1): number => bestReplacement(state, side);
