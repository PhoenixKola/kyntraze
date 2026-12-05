import { defineCharacter } from '../model';
/** DRAFT: not in the catalog, invisible to players. Fill every TODO with real, original content, then follow docs/project/NEW-CHARACTER-GUIDE.md. */
export default defineCharacter({
  id: 'astra', name: 'ASTRA', title: 'TODO TITLE', role: 'TODO role line', weapon: 'TODO weapon', quote: 'TODO quote.', accent: '#888888', crest: 'TODO/astra-crest.webp', portrait: 'TODO/astra-portrait-base.webp', status: 'draft', order: 100,
  forms: [
    { id: 'astra.base', name: 'TODO base name', tier: 'base', stage: 0, animFolder: 'TODO-astra', portrait: 'TODO/astra-portrait-base.webp', accent: '#888888' },
    { id: 'astra.first', name: 'TODO normal name', tier: 'normal', stage: 1, animFolder: 'TODO-astra-f1', portrait: 'TODO/astra-portrait-f1.webp', accent: '#888888' },
    { id: 'astra.final', name: 'TODO epic name', tier: 'epic', stage: 2, animFolder: 'TODO-astra-f2', portrait: 'TODO/astra-portrait-f2.webp', accent: '#888888' },
  ],
  companion: { id: 'orvath', name: 'TODO companion', title: 'TODO companion title', appearances: [
    { form: 'astra.base', sheet: 'TODO_orvath_f0', accent: 0x888888, edge: 0xffffff },
    { form: 'astra.first', sheet: 'TODO_orvath_f1', accent: 0x888888, edge: 0xffffff },
    { form: 'astra.final', sheet: 'TODO_orvath_f2', accent: 0x888888, edge: 0xffffff },
  ] },
  fusion: { id: 'orvath-fusion', name: 'TODO fusion', forms: [], art: 'fam/fuse_orvath' },
  abilities: ['astra.signature'],
  modes: { rush: { role: 'action-hero' }, tactics: { role: 'party-recruit' }, legends: { role: 'champion' }, convergence: { role: 'recruit-unit' }, beasts: { role: 'echo-link' }, arena: { role: 'athlete' }, nexus: { role: 'avatar' } },
});
