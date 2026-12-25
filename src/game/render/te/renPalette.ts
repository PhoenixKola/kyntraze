/** sim point -> where its ground mark is drawn, and the body height of a strike on a foe */
export const GY = 12,
  BODY = -10;
export const EDGE = [0xff4434, 0xff9a3a, 0xe08a4c] as const,
  HOT = [0xff9a7a, 0xffc870, 0xf2b880] as const;
export const pre = (f: number) => (f >= 2 ? 'f2_' : f === 1 ? 'f1_' : 'b_');
export const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
