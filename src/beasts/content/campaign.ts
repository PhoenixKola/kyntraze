/** Zones, wild encounter tables, authored opponents, quests, secrets and milestones for the Fracture Beasts story. Positions on the maps are attached by the world layer (world/areas). */
import type { Talent, ZoneId } from '../core/types';
import { SPECIES } from './species';

export interface ZoneInfo {
  id: ZoneId;
  name: string;
  chapter: number;
  blurb: string;
  levels: [number, number];
  mood: string;
  needs?: { flag: string; talent?: Talent; why: string };
}
export const ZONE_INFO: ZoneInfo[] = [
  {
    id: 'haven',
    name: 'Keeper’s Haven',
    chapter: 1,
    blurb: 'A terraced village of lantern-lit stone where Keepers learn the old resonance craft.',
    levels: [2, 6],
    mood: 'warm',
  },
  {
    id: 'canopy',
    name: 'Verdant Canopy',
    chapter: 1,
    blurb: 'A cathedral of living branches. Light arrives in coins.',
    levels: [4, 9],
    mood: 'green',
  },
  {
    id: 'ashen',
    name: 'Ashen Reach',
    chapter: 2,
    blurb: 'Black glass plains and a hundred slow chimneys of old fire.',
    levels: [8, 13],
    mood: 'ember',
  },
  {
    id: 'basin',
    name: 'Tidemirror Basin',
    chapter: 3,
    blurb: 'A still lake that shows the sky more truthfully than the sky does.',
    levels: [11, 16],
    mood: 'blue',
  },
  {
    id: 'spire',
    name: 'Stormspire Terraces',
    chapter: 3,
    blurb: 'Stairways of cloud-cut stone, always a heartbeat from lightning.',
    levels: [14, 19],
    mood: 'storm',
  },
  {
    id: 'quarry',
    name: 'Gloam Quarry',
    chapter: 4,
    blurb: 'A crystal-veined pit where the Fracture first cracked the ground.',
    levels: [17, 22],
    mood: 'dim',
  },
  {
    id: 'rift',
    name: 'Umbral Rift',
    chapter: 4,
    blurb: 'A torn seam of night. Distance is a suggestion here.',
    levels: [20, 25],
    mood: 'violet',
  },
  {
    id: 'heart',
    name: 'Heart of the Fold',
    chapter: 5,
    blurb: 'Where every realm is stitched together, and where the stitching is failing.',
    levels: [24, 28],
    mood: 'dawn',
  },
];
export const ZONE_BY_ID: Record<ZoneId, ZoneInfo> = Object.fromEntries(ZONE_INFO.map(z => [z.id, z])) as Record<ZoneId, ZoneInfo>;
export interface WildEntry {
  species: string;
  weight: number;
  lmin: number;
  lmax: number;
}
const RW = { starter: 6, common: 10, uncommon: 3, rare: 2, legend: 0 } as const;
/** Wild tables come straight from each species' habitat so the dex hints, the encounters and the tests can never disagree. */
export function wildTable(zone: ZoneId): WildEntry[] {
  const [lo, hi] = ZONE_BY_ID[zone].levels;
  return SPECIES.filter(s => s.habitat.includes(zone)).map(s => {
    const late = s.rarity === 'uncommon' || s.rarity === 'rare';
    return { species: s.id, weight: RW[s.rarity], lmin: late ? Math.min(hi, lo + 2) : lo, lmax: hi };
  });
}
/** Whatever lives wild, and what it grows into, can wear its rare colour; echoes never do. */
export const canBeRare = (id: string) => SPECIES.some(s => s.id === id && s.rarity !== 'legend');
export const STORY = {
  title: 'Fracture Beasts',
  chapters: [
    {
      n: 1,
      name: 'The Keeper’s Lantern',
      zones: ['haven', 'canopy'],
      text: 'You graduate into a world where realms are beginning to bleed into each other.',
    },
    { n: 2, name: 'Ash and Memory', zones: ['ashen'], text: 'The Ashen Reach burns with echoes of places that do not exist.' },
    {
      n: 3,
      name: 'Mirror and Storm',
      zones: ['basin', 'spire'],
      text: 'Two guardians, two seals, and the first hint of why the Fold is failing.',
    },
    { n: 4, name: 'Where the Stone Cracked', zones: ['quarry', 'rift'], text: 'The Fracture started here, and so did the reason.' },
    { n: 5, name: 'Heart of the Fold', zones: ['heart'], text: 'Four seals open the way. What waits is not an enemy but a wound.' },
  ],
};
