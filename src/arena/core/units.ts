import { DT } from './types';

/** seconds as simulation ticks, at least one */
export const T = (s: number) => Math.max(1, Math.round(s / DT));
export const hyp = Math.hypot;
export const unit = (x: number, y: number, fx = 1, fy = 0): [number, number] => {
  const l = hyp(x, y);
  return l > 1e-6 ? [x / l, y / l] : [fx, fy];
};
