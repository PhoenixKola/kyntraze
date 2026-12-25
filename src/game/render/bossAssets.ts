import { B17_NAMES } from './bossPresentation';
import type { BossKind } from '../../content/enemies';
import type { EnemyView } from '../../presentation/rush/enemyMotion';

export const BOSS_FX_NAMES = [
  'cone-warn',
  'cone-strike',
  'rupture-burst',
  'rupture-crater',
  'shock-ring',
  'boss-burst',
  'warning-glyph',
  'emblem-warden',
  'prism-bolt',
  'prism-hit',
  'orb-bolt',
  'blink-sigil',
  'blink-flash',
  'shield-block',
  'aura-ring',
  'emblem-seraph',
  ...B17_NAMES.map(n => `b17/${n}`),
] as const;
export const bossSheetKey = (k: BossKind, v: EnemyView) => `boss-sheet-${k}-${v}`;
export const BOSS_VIEWS: EnemyView[] = ['east', 'south', 'north'];
export const bossSheetUrl = (k: BossKind, v: EnemyView) => `/art/bosses/${k}-${v}.webp`;
export const bossAtlasUrl = (k: BossKind, v: EnemyView) => `/art/bosses/${k}-${v}.json`;
export const bossManifestKey = (k: BossKind) => `boss-manifest-${k}`;
export const bossManifestUrl = (k: BossKind) => `/art/bosses/${k}.json`;
export const bossFxKey = (n: string) => `boss-fx-${n}`;
export const bossFxUrl = (n: string) => `/art/bosses/fx/${n}.png`;
