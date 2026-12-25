/** A tiny serializable RNG (mulberry32): the whole state is one uint32, so a snapshot restores the exact future. No Math.random, no clock. */
export const seedState = (seed: number): number => Math.floor(seed) >>> 0 || 0x9e3779b9;
export function nextRng(state: number): [number, number] {
  const a = (state + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}
/** A stateful wrapper for code that owns its generator (world spawns, AI choices). */
export class Rng {
  state: number;
  constructor(seed: number) {
    this.state = seedState(seed);
  }
  next(): number {
    const [v, s] = nextRng(this.state);
    this.state = s;
    return v;
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(a: readonly T[]): T {
    return a[this.int(a.length)];
  }
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }
}
/** Stable 32-bit string hash for deriving seeds from ids. */
export function hash32(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
