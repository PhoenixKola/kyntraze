import { defineCharacter } from '../model';
/** Astra, Gravity Sovereign (B65). A former keeper of a collapsing celestial observatory who learned to anchor unstable realms, and found Orvath in a
 * fallen gravitational seam. Base = obsidian-black hair, Astral Dominion = silver-white hair with deep-teal tips, Singularity Empress = molten-gold
 * hair. Published in Rush and the Nexus first; the other five modes are staged for B66 (no cards, units, species, sports kit or tactics bundle exist for
 * her yet). */
export const astra = defineCharacter({
  id: 'astra',
  name: 'ASTRA',
  title: 'GRAVITY SOVEREIGN',
  role: 'Gravity controller · mass, orbit and pressure',
  weapon: 'Crescent Blades',
  quote: 'Even the stars must answer to their weight.',
  accent: '#e0b24a',
  crest: 'ui/heroes/astra-crest-base.webp',
  portrait: 'ui/heroes/astra-portrait-base.webp',
  status: 'published',
  order: 50,
  forms: [
    {
      id: 'astra.base',
      name: 'Gravity Sovereign',
      tier: 'base',
      stage: 0,
      animFolder: 'astra',
      portrait: 'ui/heroes/astra-portrait-base.webp',
      accent: '#e0b24a',
    },
    {
      id: 'astra.dominion',
      name: 'Astral Dominion',
      tier: 'normal',
      stage: 1,
      animFolder: 'astra-f1',
      portrait: 'ui/heroes/astra-portrait-f1.webp',
      accent: '#9fd8d4',
    },
    {
      id: 'astra.empress',
      name: 'Singularity Empress',
      tier: 'epic',
      stage: 2,
      animFolder: 'astra-f2',
      portrait: 'ui/heroes/astra-portrait-f2.webp',
      accent: '#ffc94a',
    },
  ],
  companion: {
    id: 'orvath',
    name: 'Orvath',
    title: 'Celestial Leviathan',
    appearances: [
      { form: 'astra.base', sheet: 'orvath_f0', accent: 0xe0b24a, edge: 0xfff2c8 },
      { form: 'astra.dominion', sheet: 'orvath_f1', accent: 0x6fd0c8, edge: 0xe8fff8 },
      { form: 'astra.empress', sheet: 'orvath_f2', accent: 0xffc94a, edge: 0xfffbe8 },
    ],
  },
  fusion: { id: 'orvath-fusion', name: 'Infinite Horizon', forms: [], art: 'fam/fuse_orvath' },
  abilities: ['astra.orbital-shards', 'astra.gravity-crush', 'astra.orbit-blades', 'astra.event-horizon', 'astra.worldbreaker'],
  presentation: {
    accents: {
      folders: ['core-astra', 'core-astra-f1'],
      byForm: [0, 1, 0],
      names: ['vortex', 'horizon', 'implode', 'sigil', 'blade', 'streak', 'burst', 'inflow'],
      beats: { contact: 'blade', heavy: 'implode', finish: 'burst', cast: 'streak', gather: 'inflow', ground: 'vortex' },
      flat: ['vortex', 'sigil'],
      rise: [],
    },
  },
  modes: {
    rush: { role: 'action-hero' },
    nexus: { role: 'avatar' },
    beasts: { role: 'echo-link' },
    arena: { role: 'athlete' },
    convergence: { role: 'recruit-unit' },
    legends: { role: 'champion' },
    tactics: { role: 'party-recruit' },
  },
});
