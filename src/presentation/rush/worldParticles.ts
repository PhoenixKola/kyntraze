/** Rush world-feel particles: tuning and per-frame budget, Phaser-free so the counts and colours are unit-tested. */
import type { EnemyKind } from '../../content/enemies';

export type BurstKind = 'spark' | 'heavySpark' | 'debris' | 'heavyDebris' | 'dust' | 'slamDust';
export const PARTICLES = {
  spark: { life: [140, 300], speed: [160, 360], gravity: 260 },
  debris: { life: [380, 650], speed: [90, 230], gravity: 760 },
  dust: { life: [320, 520], speed: [18, 60] },
  count: { spark: 5, heavySpark: 10, debris: 6, heavyDebris: 12, dust: 4, slamDust: 10 } as Record<BurstKind, number>,
  /** particles started per frame across all bursts: a 40-enemy pile-up still costs one bounded burst */ frameBudget: 70,
} as const;

/** How many particles this burst may start, given what this frame already spent. Reduced Effects halves every burst (never below one). */
export function burstCount(kind: BurstKind, reduced: boolean, spent: number): number {
  const want = reduced ? Math.max(1, Math.round(PARTICLES.count[kind] / 2)) : PARTICLES.count[kind];
  return Math.max(0, Math.min(want, PARTICLES.frameBudget - spent));
}

/** Kill debris takes the dead enemy's own shell colour (the Fracture family is gunmetal with crimson seams; the casters lean violet). */
const DEBRIS: Partial<Record<string, number>> = {
  pursuer: 0x6a5a78,
  flanker: 0x5a4a8a,
  bruiser: 0x7a6870,
  ranged: 0x8a52c8,
  aegis: 0x8a98b8,
  cantor: 0x9a5ad0,
};
export const debrisTint = (k: EnemyKind | string): number => DEBRIS[k] ?? 0x7a6a88;
