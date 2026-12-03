/** Art adapter: reads the approved Rush hero manifests and the Tactics foe strips without altering them, and describes how each Convergence unit is drawn. */
import { ASSET_BASE } from '../../app/assetBase';
import { FOE_ART, type FoeArt } from '../../tactics/presentation/foeArt';
import { UNIT, UNITS, type UnitDef } from '../content/units';

export interface Clip { key: string; url: string; frames: number; fps: number; fw: number; fh: number; ox: number; oy: number; release: number; loop: boolean }
export type HeroClips = Partial<Record<'Idle' | 'Run' | 'BasicPunch' | 'Hurt' | 'Death' | 'Cast', Clip>>;
/** which authored clip carries each hero's signature (its release frame lands on the core's effect tick) */
const CAST_CLIP: Record<string, string> = { kai: 'Slam', ren: 'Sphere', sora: 'Beam', vex: 'Riposte' };
const NEED = ['Idle', 'Run', 'BasicPunch', 'Hurt', 'Death'] as const;
export const artBase = ASSET_BASE;
export const heroUrl = (hero: string, p: string) => `${ASSET_BASE}art/${hero}/east/${p}`;
export const foeUrl = (key: string) => `${ASSET_BASE}art/tactics/foe/${key}.webp`;
export const portraitUrl = (def: UnitDef): string => def.hero ? (def.hero === 'kai' ? `${ASSET_BASE}ui/kai-portrait-base.png` : `${ASSET_BASE}ui/heroes/${def.hero}-portrait-base.webp`) : foeUrl(def.foe!);
/** display height of each unit in cell widths (feet to top of head) */
export const HEIGHT: Record<string, number> = { aegis: 1.12, lancer: 1.02, cantor: 1.02, scribe: 1.02, kai: 1.06, ren: 1.1, sora: 1.06, vex: 1.06 };

export interface ArtTables { heroes: Record<string, HeroClips>; foes: Record<string, FoeArt> }
export async function loadArtTables(fetcher: typeof fetch = fetch): Promise<ArtTables> {
  const heroes: Record<string, HeroClips> = {};
  for (const h of ['kai', 'ren', 'sora', 'vex']) {
    const m = await (await fetcher(heroUrl(h, 'manifest.json'))).json() as { frame_width: number; frame_height: number; origin_px: [number, number]; animations: Record<string, { sheet: string; frames: number; fps: number; loop: boolean; events?: Record<string, number>; frame_width?: number; frame_height?: number; origin_px?: [number, number] }> };
    const clip = (name: string, as: string): Clip | undefined => {
      const a = m.animations[name]; if (!a) return undefined; const fw = a.frame_width ?? m.frame_width, fh = a.frame_height ?? m.frame_height, o = a.origin_px ?? m.origin_px, ev = a.events ?? {};
      return { key: `cv-${h}-${as}`, url: heroUrl(h, a.sheet), frames: a.frames, fps: a.fps, fw, fh, ox: o[0] / fw, oy: o[1] / fh, release: ev.release ?? ev.impact ?? Math.floor(a.frames / 3), loop: a.loop };
    };
    const set: HeroClips = {}; for (const n of NEED) { const c = clip(n, n); if (c) set[n] = c; }
    const cast = clip(CAST_CLIP[h], 'Cast'); if (cast) set.Cast = cast; heroes[h] = set;
  }
  return { heroes, foes: FOE_ART };
}
export const defsUsed = (ids: Iterable<string>): UnitDef[] => [...new Set(ids)].map(id => UNIT[id]).filter(Boolean);
export const ALL_DEFS = UNITS;
