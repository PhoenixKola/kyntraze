/** Every seeded generator and text hash in the project. Mulberry32 keeps its whole state in one uint32, so a saved match restores the exact future; rules never call Math.random or read a clock. Changing anything here changes recorded matches, seeds and the online content checks. */
const STEP = 0x6d2b79f5,
  UINT32 = 4294967296;
const advance = (state: number): number => (state + STEP) >>> 0;
const fractionOf = (state: number): number => {
  let t = Math.imul(state ^ (state >>> 15), state | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / UINT32;
};
/** A usable start state for any seed. */
export const seedState = (seed: number): number => Math.floor(seed) >>> 0 || 0x9e3779b9;
/** For state kept by the caller: returns [value in [0,1), next state]. */
export function nextRng(state: number): [value: number, state: number] {
  const s = advance(state);
  return [fractionOf(s), s];
}
/** A generator that owns its state; `state` can be saved and put back. */
export class Rng {
  state: number;
  constructor(seed: number) {
    this.state = seed >>> 0;
  }
  next(): number {
    this.state = advance(this.state);
    return fractionOf(this.state);
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(a: readonly T[]): T {
    return a[this.int(a.length)];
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

const FNV_START = 0x811c9dc5,
  FNV_PRIME = 0x01000193;
/** One step of FNV-1a, for hashing numbers without building text. */
export const fnvStep = (h: number, value: number): number => Math.imul(h ^ value, FNV_PRIME) >>> 0;
export const FNV_SEED = FNV_START;
/** FNV-1a over UTF-16 units: a stable 32-bit number for a text. */
export function fnv1a(text: string, from = FNV_START): number {
  let h = from;
  for (let i = 0; i < text.length; i++) h = fnvStep(h, text.charCodeAt(i));
  return h;
}
/** The same as eight hex digits: how both ends of a connection compare their rules and content. */
export const fnvHex = (text: string): string => fnv1a(text).toString(16).padStart(8, '0');

/** `?seed=`: digits are used as they are, anything else is hashed, nothing means a fresh seed. */
export function parseSeed(input: string | null): number {
  if (!input) return Date.now() >>> 0;
  if (/^\d+$/.test(input)) return Number(BigInt(input) % BigInt(UINT32));
  return fnv1a(input);
}
