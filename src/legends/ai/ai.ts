/** The opponent's public face: the B44 baseline for comparison, and the three tiers a duel can be played against. */
import type { Action, View } from '../core/types';
import { think, type Mind } from './brain';
export { baselineAction, imagine, score } from './baseline';
export { PROFILE, TIERS, TIER_INFO, heroesOf, think, type Decision, type Mind, type Tier } from './brain';
/** One chosen action (Adept unless told otherwise). */
export const chooseAction = (v: View, mind: Mind = { tier: 'adept', seed: 0 }): Action => think(v, mind).action;
