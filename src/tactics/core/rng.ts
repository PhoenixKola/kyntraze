/** A tiny serializable RNG (mulberry32). The whole state is one uint32 kept on the battle state, so a snapshot restores the exact future. No Math.random, no clock. */
export const seedState = (seed: number): number => Math.floor(seed) >>> 0 || 0x9e3779b9;
/** Advances `state` and returns [value in [0,1), next state]. */
export function nextRng(state: number): [number, number] {
  let a = (state + 0x6d2b79f5) >>> 0,
    t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}
