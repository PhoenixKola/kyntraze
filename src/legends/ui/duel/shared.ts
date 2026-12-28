/** Selection, drag and placement helpers of the duel screen. */
import type { Action, SnapUnit } from '../../core/types';
import type { Pt } from '../tableMath';
import type { CSSProperties } from 'react';

export type Sel =
  | null
  | { kind: 'card'; iid: number; slot: number | null; targets: string[] }
  | { kind: 'attack'; ids: number[] }
  | { kind: 'block'; pairs: [number, number][]; pick: number | null }
  | { kind: 'grow'; action: Extract<Action, { type: 'awaken' | 'fuse' }> };
export type CardSel = Extract<Sel, { kind: 'card' }>;
/** a card being read: where it was found decides where the large copy may stand without covering the table */
export interface Inspect {
  card: string;
  unit?: SnapUnit;
  at?: 'hand' | 'field' | 'stack';
  x?: number;
  iid?: number;
  /** the waiting card being read, by its place in the stack */ item?: number;
}
/** a card opened to its full size, among the cards it was found with */
export interface Look {
  id: string;
  unit?: SnapUnit;
  list?: string[];
}
export interface Grab {
  kind: 'card' | 'unit';
  iid: number;
  from: Pt;
  live: boolean;
}
export const u = (n: number) => `calc(${Math.round(n * 10) / 10} * var(--u))`;
export const box = (x: number, y: number, w: number, h: number): CSSProperties => ({
  left: u(x - w / 2),
  top: u(y - h / 2),
  width: u(w),
  height: u(h),
});
