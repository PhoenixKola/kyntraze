/** Small shared labels for the progression screens. */
import { ASSET_BASE } from '../../app/assetBase';
import { PERKS, type Bonus, type ItemDef } from '../content/items';

export const icon = (n: string) => `${ASSET_BASE}ui/icons/${n}.png`;
export const art = (n: string) => `${ASSET_BASE}art/tactics/${n}`;
export const STAT_NAME: Record<keyof Bonus, string> = { hp: 'HP', atk: 'ATK', pow: 'POW', def: 'DEF', spd: 'SPD', crit: 'Crit' };
/** what a piece gives, in words */
export function itemEffects(it: ItemDef): string {
  const parts = (Object.entries(it.bonus) as [keyof Bonus, number][]).map(([k, v]) => `${STAT_NAME[k]} +${Math.round(v * 100)}%`);
  if (it.perk) parts.push(PERKS[it.perk]);
  return parts.join(' · ');
}
