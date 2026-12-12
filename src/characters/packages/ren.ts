import { defineCharacter } from '../model';
export const ren = defineCharacter({
  id: 'ren', name: 'REN', title: 'CRIMSON FIGHTER', role: 'Close-range brawler · risk and momentum', weapon: 'Hammer Chain', quote: 'Pressure is the only plan.', accent: '#ff4a3d', crest: 'ui/heroes/ren-crest-base.webp', portrait: 'ui/heroes/ren-portrait-base.webp', status: 'published', order: 1,
  forms: [
    { id: 'ren.base', name: 'Feral Pressure', tier: 'base', stage: 0, animFolder: 'ren', portrait: 'ui/heroes/ren-portrait-base.webp', accent: '#ff4a3d' },
    { id: 'ren.ascendant', name: 'Crimson Ascendant', tier: 'normal', stage: 1, animFolder: 'ren-f1', portrait: 'ui/heroes/ren-portrait-f1.webp', accent: '#ff3a2a' },
    { id: 'ren.eclipse', name: 'Ashen Eclipse', tier: 'epic', stage: 2, animFolder: 'ren-f2', portrait: 'ui/heroes/ren-portrait-f2.webp', accent: '#c8793a' },
  ],
  companion: { id: 'fox', name: 'Ember Kit', title: 'Ren’s Nine-Tailed Familiar', appearances: [
    { form: 'ren.base', sheet: 'fox_f0', accent: 0xff6a3a, edge: 0xffd2b0 }, { form: 'ren.ascendant', sheet: 'fox_f1', accent: 0xff3a2a, edge: 0xffc4b8 }, { form: 'ren.eclipse', sheet: 'fox_f2', accent: 0xc8793a, edge: 0xf2e6d2 }] },
  fusion: { id: 'fox-fusion', name: 'Nine-Tail Fusion', forms: [], art: 'fam/fuse_fox' },
  abilities: ['ren.rush', 'ren.bloodstar', 'ren.break', 'ren.ember-dart'],
  presentation: { accents: { folders: ['core-ren', 'core-ren-f1', 'core-ren-f2'], byForm: [0, 1, 2], names: ['jab', 'smash', 'claw', 'cyclone', 'twister', 'shock', 'embers', 'flare'], beats: { contact: 'claw', heavy: 'smash', finish: 'flare', cast: 'jab', gather: 'embers', ground: 'shock' }, flat: ['shock', 'cyclone'], rise: ['flare'] } },
  modes: { rush: { role: 'action-hero' }, tactics: { role: 'party-recruit' }, legends: { role: 'champion' }, convergence: { role: 'recruit-unit' }, beasts: { role: 'echo-link' }, arena: { role: 'athlete' }, nexus: { role: 'avatar' } },
});
