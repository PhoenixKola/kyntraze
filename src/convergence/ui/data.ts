/** Shared presentation data for the strategic UI: icon URLs per content id and the tier materials. */
import { cvArt } from './kit';
import type { TraitId } from '../content/synergy';

export const relicIcon = (id: string) => cvArt(`relics/${id}.webp`);
export const doctrineIcon = (id: string) => cvArt(`doctrines/${id}.webp`);
export const traitIcon = (id: TraitId) => cvArt(`traits/${id}.webp`);
export const abilityIcon = (d: { id: string; icon?: string }) => cvArt(`abilities/${d.icon ?? d.id}.webp`);
export const neutralIcon = (id: string) => cvArt(`neutrals/${id}.webp`);
/** the metal of a trait hex: 0 unlit, 1 bronze, 2 silver, 3 gold, 4 prismatic; the last tier of a long trait is prismatic */
export const metalOf = (tier: number, of: number) => (tier < 0 ? 0 : of > 2 ? (tier >= of - 1 ? 4 : tier ? 3 : 1) : tier ? 3 : 2);
export const hexArt = (metal: number) => cvArt(`ui/hex-${metal}.webp`);
/** the material of each tier: border, glow and a short name used by assistive text */
export const TIER = [
  { name: '', c: '#555' },
  { name: 'Iron', c: '#b9c2cf' },
  { name: 'Jade', c: '#7fd6a0' },
  { name: 'Sky', c: '#6fb2ff' },
  { name: 'Amethyst', c: '#c58bff' },
  { name: 'Sun gold', c: '#ffc65a' },
] as const;
