/** Experience and level arithmetic. Pure: no content imports, so content may derive recommended levels from it. */
export const LEVEL_CAP = 20;
/** cumulative XP needed to be level `l`: L1 0, L2 100, L3 300 ... */
export const xpFor = (level: number): number =>
  50 * (Math.max(1, Math.min(LEVEL_CAP, level)) - 1) * Math.max(1, Math.min(LEVEL_CAP, level));
export function levelFor(xp: number): number {
  let l = 1;
  while (l < LEVEL_CAP && xp >= xpFor(l + 1)) l++;
  return l;
}
/** growth per level, as a share of the level 1 value */
export const GROWTH = { hp: 0.05, atk: 0.04, pow: 0.04, def: 0.03, spd: 0.01 } as const;
/** XP shares: active heroes get the whole fixed encounter XP, the knocked out half, heroes left in reserve 60% */
export const XP_SHARE = { active: 1, down: 0.5, reserve: 0.6 } as const;
