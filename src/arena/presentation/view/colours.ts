import type { GuestKind } from '../../core/guests';
import type { Team } from '../../core/types';
import { HEROES } from '../../content/kits';

export const TEAM_COL = (t: Team, cb: boolean) => (cb ? (t === 0 ? '#3b8dff' : '#ffa31a') : t === 0 ? '#2fe3d1' : '#ff4f9a');
export const heroCol = (h: string) => HEROES[h]?.accent ?? '#ffffff';
/** what the core burns with after an awakened athlete or an ability has touched it: [outer, inner] */
export const HEAT_COLS: Record<string, [string, string]> = {
  kai: ['#ff7a1f', '#ffe08a'],
  ren: ['#ff2f3f', '#ffb09a'],
  sora: ['#3fa8ff', '#d8f2ff'],
  vex: ['#8a4bff', '#e2c8ff'],
  astra: ['#e0a52e', '#fff3c4'],
};
export const CORE_COLS = ['#ffc24a', '#ff5a2e', '#4ec8ff', '#a56bff'];
/** the visitors of the special rule for them */
export const GUEST_COL: Record<GuestKind, string> = {
  shard_brood: '#ff6fae',
  cinder_mortar: '#ffa04a',
  rift_burrower: '#4fe3ff',
  pulse_mender: '#ff9fd0',
  chain_warden: '#ff5a48',
  null_herald: '#b49cff',
};
