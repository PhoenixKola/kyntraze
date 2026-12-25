/** TEST-ONLY characters. Never imported by production code; the catalog does not list them. Art paths deliberately reuse existing files, so these are layout and contract fixtures, not original heroes. */
import { defineCharacter, type CharacterDef, type FormDef } from '../../characters/model';
const ALL = {
  rush: { role: 'action-hero' },
  tactics: { role: 'party-recruit' },
  legends: { role: 'champion' },
  convergence: { role: 'recruit-unit' },
  beasts: { role: 'echo-link' },
  arena: { role: 'athlete' },
  nexus: { role: 'avatar' },
} as const;
const form = (hero: string, name: string, tier: FormDef['tier'], stage: number, folder: string): FormDef => ({
  id: `${hero}.${name}`,
  name: name.toUpperCase(),
  tier,
  stage,
  animFolder: folder,
  portrait: 'ui/kai-portrait-base.png',
  accent: '#33ccaa',
});
export const fixtureHero = defineCharacter({
  id: 'fixture-hero',
  name: 'FIXTURE',
  title: 'TEST ONLY',
  role: 'Synthetic extensibility fixture',
  weapon: 'Test Staff',
  quote: 'Not a real hero.',
  accent: '#33ccaa',
  crest: 'ui/crests/crest_flarebound.png',
  portrait: 'ui/kai-portrait-base.png',
  status: 'test-only',
  order: 90,
  /* explicit alternate folders (Sora's real art): a loader that built `art/fixture-hero-f1` itself would 404, so the test catches a hardcoded path builder */
  forms: [
    form('fixture-hero', 'base', 'base', 0, 'sora'),
    form('fixture-hero', 'ascent', 'normal', 1, 'sora-f1'),
    form('fixture-hero', 'zenith', 'epic', 2, 'sora-f2'),
  ],
  companion: {
    id: 'fixture-pet',
    name: 'Test Sprite',
    title: 'A fixture companion',
    appearances: [
      { form: 'fixture-hero.base', sheet: 'phoenix_f0', accent: 0x33ccaa, edge: 0xffffff },
      { form: 'fixture-hero.ascent', sheet: 'phoenix_f1', accent: 0x33ccaa, edge: 0xffffff },
      { form: 'fixture-hero.zenith', sheet: 'phoenix_f2', accent: 0x33ccaa, edge: 0xffffff },
    ],
  },
  fusion: { id: 'fixture-fusion', name: 'Test Fusion', forms: [], art: 'fam/fuse_dragon' },
  abilities: ['fixture-hero.zap', 'fixture-hero.guard'],
  modes: ALL,
});
const bare = (id: string, order: number, forms: FormDef[]): CharacterDef => ({
  ...fixtureHero,
  id,
  order,
  forms,
  companion: {
    id: `${id}-pet`,
    name: 'Pet',
    title: 'Pet',
    appearances: forms.map(f => ({ form: f.id, sheet: 'dragon_f0', accent: 1, edge: 2 })),
  },
  fusion: { id: `${id}-fusion`, name: 'F', forms: [], art: 'fam/fuse_dragon' },
  abilities: [`${id}.one`],
});
/** one base and no transformation, and four transformations: the form list is data, not a fixed three slots */
export const soloHero = bare('fixture-solo', 91, [form('fixture-solo', 'base', 'base', 0, 'kai')]);
export const quadHero = bare('fixture-quad', 92, [
  form('fixture-quad', 'base', 'base', 0, 'kai'),
  form('fixture-quad', 'first', 'normal', 1, 'kai-f1'),
  form('fixture-quad', 'second', 'special', 2, 'kai-f2'),
  form('fixture-quad', 'third', 'special', 3, 'kai-f3'),
  form('fixture-quad', 'fourth', 'epic', 4, 'kai-f3'),
]);
/** n mock identities with long labels, for roster-size stress */
export const crowd = (n: number): CharacterDef[] =>
  Array.from({ length: n }, (_, i) => ({
    ...bare(`crowd-${i}`, 100 + i, [
      form(`crowd-${i}`, 'base', 'base', 0, 'kai'),
      form(`crowd-${i}`, 'up', 'normal', 1, 'kai-f1'),
      form(`crowd-${i}`, 'top', 'epic', 2, 'kai-f2'),
    ]),
    name: `EXTREMELY LONG SYNTHETIC NAME ${i}`,
    status: 'published' as const,
  }));
