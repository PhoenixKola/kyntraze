/** The two lengths of a tournament. A short one packs the same steps into twelve rounds: levels and Aether arrive faster, blows cost more, and encounters and doctrines come sooner. Offline only; everything else is the same game. */
import { DOCTRINE_ROUNDS } from '../content/doctrines';
import { NEUTRALS, NEUTRAL_ROUNDS, RIFT_NEUTRALS, type Neutral } from '../content/neutrals';

export const SHORT = {
  rounds: 12,
  prepSeconds: 30,
  xp: 5,
  income: 3,
  neutrals: [1, 4, 8],
  doctrines: [2, 5, 9],
  /** how many ordinary rounds one round stands for: in what a loss costs, and in how the rivals plan */ loss: 4,
  plan: 1.8,
} as const;
export interface Paced {
  round: number;
  short?: true;
  /** one bit for each of the six encounters: set, the Rift host stands there */ rift?: number;
}
export const neutralAt = (m: Paced, round = m.round): Neutral | null => {
  const i = ((m.short ? SHORT.neutrals : NEUTRAL_ROUNDS) as readonly number[]).indexOf(round);
  return i < 0 ? null : (((m.rift ?? 0) >> i) & 1 ? RIFT_NEUTRALS : NEUTRALS)[i];
};
export const doctrineAfter = (m: Paced, round: number) =>
  ((m.short ? SHORT.doctrines : DOCTRINE_ROUNDS) as readonly number[]).includes(round);
export const lossRound = (m: Paced) => (m.short ? m.round * SHORT.loss : m.round);
export const planRound = (m: Paced) => (m.short ? Math.round(m.round * SHORT.plan) : m.round);
