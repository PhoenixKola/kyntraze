import { DT, type PlayerS } from './types';

/** seconds as simulation ticks, at least one */
export const T = (s: number) => Math.max(1, Math.round(s / DT));
export const hyp = Math.hypot;
export const unit = (x: number, y: number, fx = 1, fy = 0): [number, number] => {
  const l = hyp(x, y);
  return l > 1e-6 ? [x / l, y / l] : [fx, fy];
};
/** where an athlete aims: the pointer, else the way they run, else the way they face */
export const aimOf = (p: PlayerS): [number, number] => {
  const i = p.inp;
  if (hyp(i.ax, i.ay) > 0.01) return unit(i.ax, i.ay);
  if (hyp(i.mx, i.my) > 0.01) return unit(i.mx, i.my);
  return [p.fx, p.fy];
};
