import { FNV_SEED, fnv1a, fnvStep } from '../../core/random';
export { Rng } from '../../core/random';
/** Names a derived stream: every Convergence rule draws from its own. Numbers and texts never collide. */
export const hash32 = (...parts: (number | string)[]): number =>
  parts.reduce<number>((h, p) => fnvStep(fnv1a(typeof p === 'number' ? `n${p}` : `s${p}`, h), 0x9e), FNV_SEED);
