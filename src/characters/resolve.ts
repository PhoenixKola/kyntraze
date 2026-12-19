/** Shared runtime asset resolution: every mode asks this module for a character's art paths instead of building `art/<hero>-f1` strings itself. It
 * resolves by canonical id, form stage and role against the ACTIVE registry (the production catalog unless an isolated composition provides its own),
 * and fails with an actionable error instead of falling back to another hero. Pure: no loading, DOM or engine imports; each renderer keeps its own
 * loader and caches. */
import { characters } from './catalog';
import type { Registry } from './registry';
import type { CharacterDef, ModeId } from './model';

export type AssetRole = 'anim' | 'portrait' | 'crest' | 'companion' | 'fusion';
export class AssetResolveError extends Error {
  constructor(readonly hero: string, readonly role: AssetRole, readonly detail: string, readonly mode?: ModeId) { super(`character asset: ${hero} / ${role}${mode ? ` / ${mode}` : ''}: ${detail}`); this.name = 'AssetResolveError'; }
}
let active: Registry = characters as unknown as Registry;
/** An isolated composition (a test entry or an authoring tool) supplies its own registry here; the production app never calls this. Returns a restore function. */
export function provideRegistry(r: Registry): () => void { const prev = active; active = r; return () => { active = prev; }; }
export const activeRegistry = (): Registry => active;

const need = (hero: string, role: AssetRole, mode?: ModeId): CharacterDef => { const d = active.get(hero); if (!d || d.status === 'draft') throw new AssetResolveError(hero, role, 'not a registered character', mode); return d; };
const stageForm = (d: CharacterDef, stage: number, role: AssetRole, mode?: ModeId) => { const f = d.forms.find(x => x.stage === stage); if (!f) throw new AssetResolveError(d.id, role, `no form at stage ${stage} (has ${d.forms.map(x => x.stage).join(', ')})`, mode); return f; };
export const DIRS = ['south', 'north', 'east', 'west'] as const;
export type Dir = (typeof DIRS)[number];

/** `art/<folder>` of one animation set (relative to the public root, no leading slash) */
export const animFolder = (hero: string, stage: number, mode?: ModeId) => stageForm(need(hero, 'anim', mode), stage, 'anim', mode).animFolder;
export const animManifest = (hero: string, stage: number, dir: Dir, mode?: ModeId) => `art/${animFolder(hero, stage, mode)}/${dir}/manifest.json`;
export const portraitPath = (hero: string, stage = 0, mode?: ModeId) => stageForm(need(hero, 'portrait', mode), stage, 'portrait', mode).portrait;
export const crestPath = (hero: string, mode?: ModeId) => need(hero, 'crest', mode).crest;
/** the companion sheet shown with a hero form (the last appearance if the companion has fewer looks than the hero has forms) */
export function companionSheetPath(hero: string, stage = 0, mode?: ModeId) {
  const d = need(hero, 'companion', mode), a = d.companion.appearances, f = d.forms.find(x => x.stage === stage); if (!f) throw new AssetResolveError(hero, 'companion', `no form at stage ${stage}`, mode);
  const own = a.find(x => x.form === f.id) ?? a[Math.min(d.forms.indexOf(f), a.length - 1)]; if (!own) throw new AssetResolveError(hero, 'companion', 'no appearance', mode); return `art/fam/${own.sheet}.webp`;
}
/** a companion's combat effect sheet (shot / burst / sigil) for the n-th form, named after the appearance sheet the registry declares for it */
export function companionFxPath(hero: string, formIndex: number, kind: string, mode?: ModeId) {
  const a = need(hero, 'companion', mode).companion.appearances, own = a[Math.min(Math.max(0, formIndex), a.length - 1)]; if (!own) throw new AssetResolveError(hero, 'companion', 'no appearance', mode); return `art/fam/fx_${own.sheet}_${kind}.webp`;
}
/** a companion's body sheet for the n-th form, and the frame-size entry it shares in art/fam/manifest.json (the sheet name without its _f<n> suffix) */
export function companionBody(hero: string, formIndex: number, mode?: ModeId) {
  const a = need(hero, 'companion', mode).companion.appearances, own = a[Math.min(Math.max(0, formIndex), a.length - 1)]; if (!own) throw new AssetResolveError(hero, 'companion', 'no appearance', mode);
  return { url: `art/fam/${own.sheet}.webp`, manifest: own.sheet.replace(/_f\d+$/, '') };
}
export const fusionArtPath = (hero: string, kind: 'wrap' | 'crest' | 'flare', mode?: ModeId) => `art/${need(hero, 'fusion', mode).fusion.art}_${kind}.webp`;
/** an optional cosmetic role: a missing character gives null (the caller draws its explicit neutral placeholder), never another hero's art */
export const optionalAsset = <T>(f: () => T): T | null => { try { return f(); } catch (e) { if (e instanceof AssetResolveError) return null; throw e; } };
