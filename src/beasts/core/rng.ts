import { Rng as Base, fnv1a, seedState } from '../../core/random';
export { nextRng, seedState } from '../../core/random';
/** A generator for code that owns its state (world spawns, AI choices). */
export class Rng extends Base {
  constructor(seed: number) {
    super(seedState(seed));
  }
}
/** Stable 32-bit hash for deriving seeds from ids. */
export const hash32 = (...parts: (string | number)[]): number => fnv1a(parts.join('|'));
