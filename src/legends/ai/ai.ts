/** The opponent's public face: the B44 baseline for comparison, and the three tiers a duel can be played against. */
import type { Action, View } from '../core/types';
import { think, type Mind } from './brain';
export type { Mind } from './brain';
/** One chosen action (Adept unless told otherwise). */
export const chooseAction = (v: View, mind: Mind = { tier: 'adept', seed: 0 }): Action => think(v, mind).action;
