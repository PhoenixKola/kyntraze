/** Maps B22 content ids to the ImageGen icon files in public/art/b22 (sliced from icon sheets by scripts/b22-art-process.py). */
import type { CharacterId } from '../characters/catalog';
import { RELICS } from './relics';

const idx = <T extends { id: string }>(list: readonly T[], id: string) =>
  Math.max(
    0,
    list.findIndex(x => x.id === id),
  );
export const relicArt = (id: string) => `relic_${idx(RELICS, id)}`;
export const legendArt = (id: string) => `ic_${id}`;
export const branchArt = (id: string) => `ic_${id}`;
const ULT_ICONS: Record<CharacterId, string> = {
  kai: 'art/b22/ult_0.png',
  ren: 'art/b22/ult_1.png',
  sora: 'art/b22/ult_2.png',
  vex: 'art/b22/ult_3.png',
  astra: 'ui/crests/crest_singularity_empress_s.png',
};
export const ultIcon = (hero: string): string => ULT_ICONS[hero as CharacterId] ?? ULT_ICONS.kai;
export const outfitArt = (id: string) => `outfit_${id}`;
