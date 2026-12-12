import { defineCharacter } from '../model';
export const vex = defineCharacter({
  id: 'vex', name: 'VEX', title: 'FALLEN VANGUARD', role: 'Counter specialist · timing and marks', weapon: 'Null Blade', quote: 'Every blow tells me where to strike.', accent: '#a070ff', crest: 'ui/heroes/vex-crest-base.webp', portrait: 'ui/heroes/vex-portrait-base.webp', status: 'published', order: 3,
  forms: [
    { id: 'vex.base', name: 'Dimensional Counter', tier: 'base', stage: 0, animFolder: 'vex', portrait: 'ui/heroes/vex-portrait-base.webp', accent: '#a070ff' },
    { id: 'vex.riftbound', name: 'Riftbound', tier: 'normal', stage: 1, animFolder: 'vex-f1', portrait: 'ui/heroes/vex-portrait-f1.webp', accent: '#a06af0' },
    { id: 'vex.exile', name: 'Voidheart Exile', tier: 'epic', stage: 2, animFolder: 'vex-f2', portrait: 'ui/heroes/vex-portrait-f2.webp', accent: '#8a929e' },
  ],
  companion: { id: 'guardian', name: 'Abyssal Warden', title: 'Vex’s Guardian Familiar', appearances: [
    { form: 'vex.base', sheet: 'guardian_f0', accent: 0x8a7be8, edge: 0xdcd6ff }, { form: 'vex.riftbound', sheet: 'guardian_f1', accent: 0xa06af0, edge: 0xe2ccff }, { form: 'vex.exile', sheet: 'guardian_f2', accent: 0x8a929e, edge: 0xd5dae2 }] },
  fusion: { id: 'guardian-fusion', name: 'Warden Fusion', forms: [], art: 'fam/fuse_guardian' },
  abilities: ['vex.riposte', 'vex.blink', 'vex.vortex', 'vex.pulse'],
  presentation: { accents: { folders: ['core-vex', 'core-vex-f1', 'core-vex-f2'], byForm: [0, 1, 2], names: ['halo', 'aegis', 'flash', 'shards', 'sigil', 'wisp', 'cut', 'ripple'], beats: { contact: 'cut', heavy: 'flash', finish: 'shards', cast: 'wisp', gather: 'sigil', ground: 'ripple' }, flat: ['ripple', 'sigil', 'halo'], rise: [] } },
  modes: { rush: { role: 'action-hero' }, tactics: { role: 'party-recruit' }, legends: { role: 'champion' }, convergence: { role: 'recruit-unit' }, beasts: { role: 'echo-link' }, arena: { role: 'athlete' }, nexus: { role: 'avatar' } },
});
