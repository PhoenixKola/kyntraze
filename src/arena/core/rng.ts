/** Small deterministic generator with exportable state (bot choices and tie order only; physics never uses randomness). */
export class Rng {
  constructor(public s: number) {
    this.s = s >>> 0 || 1;
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(n: number) {
    return Math.floor(this.next() * n);
  }
  pick<T>(a: readonly T[]): T {
    return a[this.int(a.length)];
  }
  chance(p: number) {
    return this.next() < p;
  }
  /** unbiased Fisher-Yates over a copy; a random sort comparator is biased and its result depends on the engine's sort algorithm */
  shuffle<T>(a: readonly T[]): T[] {
    const o = [...a];
    for (let i = o.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [o[i], o[j]] = [o[j], o[i]];
    }
    return o;
  }
}
