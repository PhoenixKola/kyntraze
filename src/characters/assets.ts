/** Logical asset descriptors resolved to the real, unchanged public paths. Metadata only: no image is loaded here. */
import type { CharacterDef, FormDef } from './model';
export const heroFormAnim = (f: FormDef) => f.animFolder;
export const heroPortrait = (c: CharacterDef, formStage = 0) => (c.forms.find(f => f.stage === formStage) ?? c.forms[0]).portrait;
export const companionSheet = (c: CharacterDef, formStage = 0) => (c.companion.appearances.find(a => c.forms.find(f => f.id === a.form)?.stage === formStage) ?? c.companion.appearances[0]).sheet;
export const fusionArt = (c: CharacterDef, kind: 'wrap' | 'crest' | 'flare') => `${c.fusion.art}_${kind}.webp`;
/** every public path (relative to /) a published character requires, for the filesystem verifier */
export function requiredPaths(c: CharacterDef): { path: string; what: string }[] {
  return [
    { path: c.crest, what: 'crest' }, { path: c.portrait, what: 'portrait' },
    ...c.forms.flatMap(f => [{ path: f.portrait, what: `portrait ${f.id}` }, ...(['south', 'north', 'east', 'west'] as const).map(d => ({ path: `art/${f.animFolder}/${d}/manifest.json`, what: `animation manifest ${f.id} ${d}` }))]),
    ...c.companion.appearances.map(a => ({ path: `art/fam/${a.sheet}.webp`, what: `companion ${a.form}` })),
    ...(['wrap', 'crest', 'flare'] as const).map(k => ({ path: `art/${fusionArt(c, k)}`, what: `fusion ${k}` })),
    ...(c.presentation?.accents ? c.presentation.accents.folders.flatMap(f => c.presentation!.accents!.names.map(n => ({ path: `art/fx/p03/${f}/${n}.png`, what: `accent ${f}/${n}` }))) : []),
  ];
}
