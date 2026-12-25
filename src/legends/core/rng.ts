import { nextRng } from '../../core/random';
/** The state lives in the match, so it can be saved and replayed exactly. */
export function shuffle<T>(state: number, list: readonly T[]): [number, T[]] {
  const out = [...list];
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    const [r, n] = nextRng(s);
    s = n;
    const j = Math.floor(r * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [s, out];
}
