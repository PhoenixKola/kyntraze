import { defineCharacter } from '../model';
export const sora = defineCharacter({
  id: 'sora', name: 'SORA', title: 'AZURE FIGHTER', role: 'Ranged controller · spacing and precision', weapon: 'Azure Needle', quote: 'Distance is a kind of grace.', accent: '#59b8ff', crest: 'ui/heroes/sora-crest-base.webp', portrait: 'ui/heroes/sora-portrait-base.webp', status: 'published', order: 2,
  forms: [
    { id: 'sora.base', name: 'Celestial Fighter', tier: 'base', stage: 0, animFolder: 'sora', portrait: 'ui/heroes/sora-portrait-base.webp', accent: '#59b8ff' },
    { id: 'sora.sovereign', name: 'Azure Sovereign', tier: 'normal', stage: 1, animFolder: 'sora-f1', portrait: 'ui/heroes/sora-portrait-f1.webp', accent: '#5a8cff' },
    { id: 'sora.seraph', name: 'Eventide Seraph', tier: 'epic', stage: 2, animFolder: 'sora-f2', portrait: 'ui/heroes/sora-portrait-f2.webp', accent: '#f6c8e2' },
  ],
  companion: { id: 'phoenix', name: 'Dawn Fledgling', title: 'Sora’s Phoenix Familiar', appearances: [
    { form: 'sora.base', sheet: 'phoenix_f0', accent: 0x35c2ff, edge: 0xd6f3ff }, { form: 'sora.sovereign', sheet: 'phoenix_f1', accent: 0x5a8cff, edge: 0xdbe6ff }, { form: 'sora.seraph', sheet: 'phoenix_f2', accent: 0xf6c8e2, edge: 0xfff4d8 }] },
  fusion: { id: 'phoenix-fusion', name: 'Phoenix Fusion', forms: [], art: 'fam/fuse_phoenix' },
  abilities: ['sora.lance', 'sora.charge', 'sora.bolt', 'sora.flare'],
  presentation: { accents: { folders: ['core-sora'], byForm: [0, 0, 0], names: ['sigil', 'shards', 'vortex', 'star', 'pillar', 'ring', 'feather', 'orb'], beats: { contact: 'shards', heavy: 'star', finish: 'pillar', cast: 'feather', gather: 'sigil', ground: 'ring' }, flat: ['ring', 'vortex', 'sigil'], rise: ['pillar'] } },
  modes: { rush: { role: 'action-hero' }, tactics: { role: 'party-recruit' }, legends: { role: 'champion' }, convergence: { role: 'recruit-unit' }, beasts: { role: 'echo-link' }, arena: { role: 'athlete' }, nexus: { role: 'avatar' } },
});
