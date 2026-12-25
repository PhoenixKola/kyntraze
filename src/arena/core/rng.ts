import { Rng as Base } from '../../core/random';
/** Bot choices and tie order only; Arena physics never uses randomness. A zero seed counts as one. */
export class Rng extends Base {
  constructor(seed: number) {
    super(seed >>> 0 || 1);
  }
}
