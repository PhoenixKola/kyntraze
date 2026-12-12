import { defineCharacter } from '../model';
export const kai = defineCharacter({
  id: 'kai', name: 'KAI', title: 'KINETIC VANGUARD', role: 'Close-range impact · momentum', weapon: 'Comet Fists', quote: 'Momentum is a promise you keep.', accent: '#eeb56c', crest: 'ui/crests/crest_flarebound.png', portrait: 'ui/kai-portrait-base.png', status: 'published', order: 0,
  forms: [
    { id: 'kai.base', name: 'Comet Fists', tier: 'base', stage: 0, animFolder: 'kai', portrait: 'ui/kai-portrait-base.png', accent: '#eeb56c' },
    { id: 'kai.flarebound', name: 'Flarebound', tier: 'normal', stage: 1, animFolder: 'kai-f1', portrait: 'ui/kai-portrait-f1.png', accent: '#ff9a2e' },
    { id: 'kai.cometheart', name: 'Cometheart', tier: 'special', stage: 2, animFolder: 'kai-f2', portrait: 'ui/kai-portrait-f2.png', accent: '#ffd12a' },
    { id: 'kai.stillfire', name: 'Stillfire Apex', tier: 'epic', stage: 3, animFolder: 'kai-f3', portrait: 'ui/kai-portrait-f3.png', accent: '#c9d6ee' },
  ],
  companion: { id: 'dragon', name: 'Solar Wyrmling', title: 'Kai’s Dragon Familiar', appearances: [
    { form: 'kai.base', sheet: 'dragon_f0', accent: 0x3ab4ff, edge: 0xcdeeff }, { form: 'kai.flarebound', sheet: 'dragon_f1', accent: 0xff9a2e, edge: 0xffe3a0 },
    { form: 'kai.cometheart', sheet: 'dragon_f2', accent: 0xffd12a, edge: 0xfff2a0 }, { form: 'kai.stillfire', sheet: 'dragon_f3', accent: 0xc9d6ee, edge: 0xffffff }] },
  fusion: { id: 'dragon-fusion', name: 'Wyrm Fusion', forms: [], art: 'fam/fuse_dragon' },
  abilities: ['kai.comet-fist', 'kai.lance', 'kai.guard', 'kai.dragon-bite'],
  presentation: { accents: { folders: ['core-kai', 'core-kai-f1', 'core-kai-f3'], byForm: [0, 1, 1, 2], names: ['lance', 'head', 'muzzle', 'orb', 'sphere', 'nova', 'gather', 'spark'], beats: { contact: 'spark', heavy: 'nova', finish: 'head', cast: 'muzzle', gather: 'gather', ground: 'nova' }, flat: ['nova'], rise: [] } },
  modes: { rush: { role: 'action-hero' }, tactics: { role: 'party-recruit' }, legends: { role: 'champion' }, convergence: { role: 'recruit-unit' }, beasts: { role: 'echo-link' }, arena: { role: 'athlete' }, nexus: { role: 'avatar' } },
});
