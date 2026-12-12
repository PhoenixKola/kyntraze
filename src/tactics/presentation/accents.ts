/** Hero accents: each hero's Phase 03 core elements (public/art/fx/p03/core-<hero>[-fN]/) laid on the shared move styles at their real beats, so a Kai jab, a Ren claw, a Sora shard, a Vex cut and an Astra blade read as five families even where a move shares its staging. Presentation only; the texture of a form follows the Rush core set's form map. */
import { CORE_SETS, coreFxFolder } from '../../game/render/coreFx';
import type { BattleScene } from './BattleScene';
import type { HeroView } from './views';

export type Beat = 'contact' | 'heavy' | 'finish' | 'cast' | 'gather' | 'ground';
const PICK: Record<string, Record<Beat, string>> = {
  kai: { contact: 'spark', heavy: 'nova', finish: 'head', cast: 'muzzle', gather: 'gather', ground: 'nova' },
  ren: { contact: 'claw', heavy: 'smash', finish: 'flare', cast: 'jab', gather: 'embers', ground: 'shock' },
  sora: { contact: 'shards', heavy: 'star', finish: 'pillar', cast: 'feather', gather: 'sigil', ground: 'ring' },
  vex: { contact: 'cut', heavy: 'flash', finish: 'shards', cast: 'wisp', gather: 'sigil', ground: 'ripple' },
  astra: { contact: 'blade', heavy: 'implode', finish: 'burst', cast: 'streak', gather: 'inflow', ground: 'vortex' },
};
/** elements drawn flat on the floor (their art is already a ground ellipse) */
const FLAT = new Set(['nova', 'shock', 'ring', 'ripple', 'vortex', 'sigil', 'cyclone', 'halo']);
/** elements that rise from the floor (bottom pivot) */
const RISE = new Set(['pillar', 'flare']);

export const coreKey = (hero: string, form: number, name: string) => `p3/${coreFxFolder(hero, form)}.${name}`;
/** every accent texture a hero needs for the forms it may take this battle */
export function accentKeys(hero: string, forms: number[]): string[] {
  const set = CORE_SETS[hero]; if (!set) return []; const folders = new Set(forms.map(f => coreFxFolder(hero, f)));
  return [...folders].flatMap(folder => set.names.map(n => `p3/${folder}.${n}`));
}
export const hasAccents = (hero: string) => !!PICK[hero];
/** the element a hero lays on a beat, and how it sits (other stages read the same families) */
export function accentLook(hero: string, beat: Beat): { name: string; flat: boolean; rise: boolean } | null { const name = PICK[hero]?.[beat]; return name ? { name, flat: FLAT.has(name), rise: RISE.has(name) } : null; }
/** One accent at a point: `size` is its on-screen width; flat ones sit on the floor at `p`, rising ones grow up from it. Fades on its own. */
export function accent(sc: BattleScene, h: HeroView, beat: Beat, p: { x: number; y: number }, size: number, o: { rot?: number; ms?: number; a?: number; flip?: boolean; name?: string } = {}) {
  const name = o.name ?? PICK[h.hero]?.[beat]; if (!name || (beat === 'gather' && sc.reducedEffects)) return;
  const key = coreKey(h.hero, h.form, name); if (!sc.textures.exists(key)) return;
  const flat = FLAT.has(name), rise = RISE.has(name), ms = o.ms ?? (beat === 'contact' ? 240 : beat === 'cast' ? 260 : 420);
  const w0 = beat === 'gather' ? size * 1.5 : size * (beat === 'contact' ? 0.7 : 0.5), w1 = beat === 'gather' ? size * 0.35 : size;
  const im = sc.img(key, p.x, p.y, { w: w0, a: o.a ?? 0.92, rot: o.rot ?? 0, oy: rise ? 0.92 : 0.5, depth: flat ? 5 : 36 }); if (flat) im.scaleY *= 0.5; if (o.flip) im.setFlipX(true);
  const k = w1 / w0; sc.tweens.add({ targets: im, scaleX: im.scaleX * k, scaleY: im.scaleY * (rise ? k * 1.15 : k), alpha: 0, duration: sc.T(ms), ease: beat === 'gather' ? 'Cubic.easeIn' : 'Cubic.easeOut', onComplete: () => im.destroy() });
}
