#!/usr/bin/env node
/** Scaffold a DRAFT character: node scripts/new-character.mjs <id> --name NAME --companion <id> [--forms N] [--root DIR] [--write]
 *  Default is a dry run that prints the files it would create. Never edits catalog.ts, never creates art, refuses to overwrite, keeps every path inside --root, output is deterministic. */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const argv = process.argv.slice(2),
  flag = n => {
    const i = argv.indexOf(`--${n}`);
    return i >= 0 ? argv[i + 1] : undefined;
  },
  has = n => argv.includes(`--${n}`);
const id = argv[0],
  ID = /^[a-z][a-z0-9-]{1,23}$/,
  RESERVED = new Set(['__proto__', 'constructor', 'prototype', 'default', 'none', 'random']);
const fail = m => {
  console.error(`new-character: ${m}`);
  process.exit(1);
};
if (!id || id.startsWith('--') || !ID.test(id) || RESERVED.has(id))
  fail(
    'usage: new-character <id> --name NAME --companion <id> [--forms N] [--root DIR] [--write]   (id: lowercase letters, digits, hyphens; 2-24 chars)',
  );
const root = resolve(flag('root') ?? '.'),
  name = (flag('name') ?? id).toUpperCase().slice(0, 40),
  comp = flag('companion') ?? `${id}-companion`,
  nForms = Number(flag('forms') ?? 2);
if (!ID.test(comp)) fail('--companion must match the id format');
if (!Number.isInteger(nForms) || nForms < 0 || nForms > 8)
  fail('--forms must be an integer 0-8 (the default authoring standard is 2: a normal and an epic ascension)');
const inside = p => {
  const r = resolve(p);
  if (r !== root && !r.startsWith(root + sep)) fail(`path escapes the root: ${p}`);
  return r;
};
const pkgDir = join(root, 'src/characters/packages');
if (existsSync(pkgDir)) for (const f of readdirSync(pkgDir)) if (f === `${id}.ts`) fail(`"${id}" is already a published package`);
const tiers =
  nForms === 2 ? ['normal', 'epic'] : Array.from({ length: nForms }, (_, i) => (i === nForms - 1 && nForms > 1 ? 'epic' : 'special'));
const formNames = tiers.map((t, i) => `${t === 'epic' ? 'final' : nForms === 2 ? 'first' : `stage${i + 1}`}`);
const forms = [
  `    { id: '${id}.base', name: 'TODO base name', tier: 'base', stage: 0, animFolder: 'TODO-${id}', portrait: 'TODO/${id}-portrait-base.webp', accent: '#888888' },`,
  ...formNames.map(
    (n, i) =>
      `    { id: '${id}.${n}', name: 'TODO ${tiers[i]} name', tier: '${tiers[i]}', stage: ${i + 1}, animFolder: 'TODO-${id}-f${i + 1}', portrait: 'TODO/${id}-portrait-f${i + 1}.webp', accent: '#888888' },`,
  ),
];
const apps = [
  `    { form: '${id}.base', sheet: 'TODO_${comp}_f0', accent: 0x888888, edge: 0xffffff },`,
  ...formNames.map((n, i) => `    { form: '${id}.${n}', sheet: 'TODO_${comp}_f${i + 1}', accent: 0x888888, edge: 0xffffff },`),
];
const draft = `import { defineCharacter } from '../model';
/** DRAFT: not in the catalog, invisible to players. Fill every TODO with real, original content, then follow docs/project/NEW-CHARACTER-GUIDE.md. */
export default defineCharacter({
  id: '${id}', name: '${name}', title: 'TODO TITLE', role: 'TODO role line', weapon: 'TODO weapon', quote: 'TODO quote.', accent: '#888888', crest: 'TODO/${id}-crest.webp', portrait: 'TODO/${id}-portrait-base.webp', status: 'draft', order: 100,
  forms: [
${forms.join('\n')}
  ],
  companion: { id: '${comp}', name: 'TODO companion', title: 'TODO companion title', appearances: [
${apps.join('\n')}
  ] },
  fusion: { id: '${comp}-fusion', name: 'TODO fusion', forms: [], art: 'fam/fuse_${comp}' },
  abilities: ['${id}.signature'],
  modes: { rush: { role: 'action-hero' }, tactics: { role: 'party-recruit' }, legends: { role: 'champion' }, convergence: { role: 'recruit-unit' }, beasts: { role: 'echo-link' }, arena: { role: 'athlete' }, nexus: { role: 'avatar' } },
});
`;
const brief = `# ${name} - design brief (draft)\n\nID: \`${id}\`   Companion: \`${comp}\`   Transformations: ${nForms} (${tiers.join(' / ') || 'none'})\n\n## Identity\n- Role fantasy, lore, quote, palette (check contrast): TODO\n- Silhouette, hair, clothing, weapon/power motif, posture, motion style per form (must be distinct, never a recolor): TODO\n\n## Art (genuine ImageGen via scripts/gen-image.py, then the pose pipeline)\n- Turnaround + key poses, four directions, Idle/Run per form, portraits, crest, cards, creature art: TODO\n- Companion appearances per form + fusion layers (wrap/crest/flare): TODO\n- Provenance recorded in the art folder PROVENANCE.md: TODO\n`;
const checklist =
  JSON.stringify(
    {
      character: id,
      standard: 'base + normal ascension + epic ascension + one companion + a distinct Overdrive/fusion',
      declaredTransformations: nForms,
      automated: [
        'catalog validation (npm run characters:check)',
        'asset files and manifests exist (verifyAssets)',
        'every mode adapter registered',
        'legacy compatibility map entries',
        'fingerprint changed and handler versions bumped',
        'save compatibility tests',
        'online registry agreement',
      ],
      humanReviewed: [
        'original silhouette per form',
        'final form exceptional with VFX off',
        'companion personality and motion',
        'balance and playtest in all six games',
        'responsive UI screenshots',
        'normal-speed animation review',
      ],
    },
    null,
    2,
  ) + '\n';
const files = [
  [`src/characters/drafts/${id}.ts`, draft],
  [`art/characters/${id}/BRIEF.md`, brief],
  [`art/characters/${id}/release-checklist.json`, checklist],
].map(([p, c]) => [inside(join(root, p)), c, p]);
for (const [abs, , rel] of files) if (existsSync(abs)) fail(`refusing to overwrite ${rel}`);
console.log(`${has('write') ? 'Creating' : 'Dry run: would create'} (root ${root}):`);
for (const [, , rel] of files) console.log(`  ${rel}`);
if (!has('write')) {
  console.log('Nothing written. Add --write to create the files. The catalog is never edited by this script.');
  process.exit(0);
}
for (const [abs, c] of files) {
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, c, { flag: 'wx' });
}
console.log('Done. Next: fill the TODOs, run `npm run characters:check`, follow docs/project/NEW-CHARACTER-GUIDE.md.');
