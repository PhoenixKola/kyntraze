/** Small readers for data that came from storage, a file or the network: whatever arrives, the answer has the right type. */
export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const recordOr = (x: unknown): Record<string, unknown> => (isRecord(x) ? x : {});
export const boolOr = (x: unknown, fallback: boolean): boolean => (typeof x === 'boolean' ? x : fallback);
export const isIntIn = (x: unknown, lo = 0, hi = 1_000_000): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
/** a finite number pulled into the range, or the fallback */
export const numberOr = (x: unknown, lo: number, hi: number, fallback: number): number =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback;
/** a whole count from 0 up to the limit */
export const countOr0 = (x: unknown, hi = 1e7): number => Math.floor(numberOr(x, 0, hi, 0));
export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};
