import type { Team } from '../../core/types';
import { HEROES } from '../../content/kits';

export const TEAM_COL = (t: Team, cb: boolean) => (cb ? (t === 0 ? '#3b8dff' : '#ffa31a') : t === 0 ? '#2fe3d1' : '#ff4f9a');
export const heroCol = (h: string) => HEROES[h]?.accent ?? '#ffffff';
export const CORE_COLS = ['#ffc24a', '#ff5a2e', '#4ec8ff', '#a56bff'];
