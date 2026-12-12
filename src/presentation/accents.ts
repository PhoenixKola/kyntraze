/** Mode-neutral accent resolution: which core element a hero lays on a presentation beat, and where its texture lives. Data comes from each
 *  character's optional `presentation.accents` (src/characters/packages); drawing, tweening and disposal stay in each mode's own renderer.
 *  Pure: imports only the character registry; no Phaser, React, DOM or mode module may be imported here. */
import { activeRegistry } from '../characters/resolve';
import { ACCENT_BEATS, type AccentBeat, type AccentDef } from '../characters/model';

export type Beat = AccentBeat;
export const BEATS = ACCENT_BEATS;
export interface AccentLook { name: string; flat: boolean; rise: boolean }

const def = (hero: string): AccentDef | undefined => activeRegistry().get(hero)?.presentation?.accents;
/** the folder a hero's form (by stage) draws its core elements from; null when the hero has no authored accents */
export function coreFxFolder(hero: string, stage: number): string | null {
  const d = def(hero); if (!d) return null;
  const forms = activeRegistry().get(hero)!.forms, i = forms.findIndex(f => f.stage === stage), at = i < 0 ? (stage <= 0 ? 0 : forms.length - 1) : i;
  return d.folders[d.byForm[at]] ?? null;
}
/** every [folder, name] a hero's accents may need, over all its forms */
export function coreFxFiles(hero: string): [string, string][] { const d = def(hero); return d ? d.folders.flatMap(f => d.names.map(n => [f, n] as [string, string])) : []; }
export const coreFxNames = (hero: string): readonly string[] => def(hero)?.names ?? [];
export const hasAccents = (hero: string) => !!def(hero);
/** how one of a hero's elements sits (flat on the floor, rising from it, or upright) */
export function elementLook(hero: string, name: string): AccentLook | null { const d = def(hero); return d && d.names.includes(name) ? { name, flat: !!d.flat?.includes(name), rise: !!d.rise?.includes(name) } : null; }
/** the element a hero lays on a beat and how it sits; null = this hero has no accent (callers draw nothing extra) */
export function accentLook(hero: string, beat: Beat): AccentLook | null { const name = def(hero)?.beats[beat]; return name ? elementLook(hero, name) : null; }
/** stable texture key of one element: `p3/<folder>.<name>` (the key every mode already uses for Phase 03 core art) */
export function coreKey(hero: string, stage: number, name: string): string | null { const f = coreFxFolder(hero, stage); return f ? `p3/${f}.${name}` : null; }
/** public path (relative to the site root, no leading slash) behind a `p3/<folder>.<name>` key */
export const coreUrl = (key: string) => { const [folder, name] = key.slice(3).split('.'); return `art/fx/p03/${folder}/${name}.png`; };
/** every accent texture key the given forms (stages) of a hero need, de-duplicated across forms that share a folder */
export function accentKeys(hero: string, stages: readonly number[]): string[] {
  const d = def(hero); if (!d) return [];
  const folders = new Set(stages.map(s => coreFxFolder(hero, s)).filter((f): f is string => !!f));
  return [...folders].flatMap(f => d.names.map(n => `p3/${f}.${n}`));
}
/** only the keys a hero's beats actually use for the given stages (what a mode that only draws beats should prewarm) */
export function beatKeys(hero: string, stages: readonly number[]): string[] {
  const out = new Set<string>(); for (const s of stages) for (const b of BEATS) { const l = accentLook(hero, b), k = l && coreKey(hero, s, l.name); if (k) out.add(k); } return [...out];
}
