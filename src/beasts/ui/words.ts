/** Words the Beasts pages share. */
import type { Role } from '../core/types';
export const STAT_NAMES = [
  ['hp', 'Health'],
  ['pow', 'Power'],
  ['grd', 'Guard'],
  ['spi', 'Spirit'],
  ['spd', 'Speed'],
] as const;
export const ROLE_SAY: Record<Role, string> = {
  assault: 'Attacker',
  bulwark: 'Defender',
  support: 'Supporter',
  control: 'Trickster',
  swift: 'Fast',
};
