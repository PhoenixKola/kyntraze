/** Mulberry32 with its state held by the caller, so a match can be saved and replayed exactly. */
export function next(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [s, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}
export function shuffle<T>(state: number, list: readonly T[]): [number, T[]] {
  const out = [...list];
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    const [n, r] = next(s);
    s = n;
    const j = Math.floor(r * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [s, out];
}
