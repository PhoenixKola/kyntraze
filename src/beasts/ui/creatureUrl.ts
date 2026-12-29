import { ASSET_BASE } from '../../app/assetBase';
import { SPECIES_BY_ID } from '../content/species';

export const bArt = (p: string) => `${ASSET_BASE}art/beasts/${p}`;
export const GD = new Set([
  'moss_golem',
  'briar_sentinel',
  'ember_warden',
  'cinder_colossus',
  'brine_leviathan',
  'tide_oracle',
  'nimbus_hawk',
  'tempest_roc',
  'obsidian_titan',
  'gloom_weaver',
  'aegis_hound',
  'fracture_avatar',
  'fold_seraph',
]);
/** a species draws the frame art it declares (a registered species may reuse an existing body) */
export const creatureUrl = (id: string) => {
  const art = SPECIES_BY_ID[id]?.art ?? id;
  return bArt(`${GD.has(art) ? 'gd' : 'sp'}/${art}.webp`);
};
