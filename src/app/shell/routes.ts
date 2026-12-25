/** Every screen of the app and how the six games are reached. */
import { loadSave } from '../../sim/SaveSystem';
import type { GameId } from '../../nexus/registry';

export type View =
  | 'title'
  | 'select'
  | 'arena'
  | 'progress'
  | 'game'
  | 'mode'
  | 'online'
  | 'archives'
  | 'nexus'
  | 'chronicles'
  | 'tactics'
  | 'legends'
  | 'convergence'
  | 'beasts'
  | 'fracturearena'
  | 'city';
/** Rush's own screens: one crash screen covers them all, so a failure never blanks the whole app */
export const RUSH_VIEWS: ReadonlySet<View> = new Set<View>([
  'nexus',
  'chronicles',
  'mode',
  'archives',
  'online',
  'select',
  'progress',
  'arena',
  'game',
]);
export const initialSave = loadSave();
export const themeOf = (view: string) =>
  ({
    title: 'hub',
    city: 'hub',
    fracturearena: 'arena',
    tactics: 'tactics',
    legends: 'legends',
    convergence: 'convergence',
    beasts: 'beasts',
  })[view] ?? 'rush';
/** where a game was opened from: its exit returns there */
export type Origin = { kind: 'title'; via: 'quick' | 'compat' | 'archives' } | { kind: 'city'; via: 'portal' | 'quick' | 'map' };
export const VIEW_OF: Record<Exclude<GameId, 'rush'>, View> = {
  tactics: 'tactics',
  legends: 'legends',
  convergence: 'convergence',
  beasts: 'beasts',
  arena: 'fracturearena',
};
export const GAME_CODE: Partial<Record<GameId, () => Promise<unknown>>> = {
  tactics: () => import('../../tactics/ui/TacticsRoot'),
  legends: () => import('../../legends/ui/LegendsRoot'),
  convergence: () => import('../../convergence/ui/ConvergenceRoot'),
  beasts: () => import('../../beasts/ui/BeastsRoot'),
  arena: () => import('../../arena/ui/ArenaRoot'),
};
