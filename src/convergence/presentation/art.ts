/** Art adapter: reads the approved Rush hero manifests and the Tactics foe strips without altering them, and describes how each Convergence unit is drawn. */
import { activeRegistry, animFolder, portraitPath } from '../../characters/resolve';
import { ASSET_BASE } from '../../app/assetBase';
import { FOE_ART, type FoeArt, type FoeFrames } from '../../tactics/presentation/foeArt';
import { type UnitDef } from '../content/units';
import { FORM_COUNT, HERO_FORMS, type FamId, type HeroId } from '../content/forms';
import { growthSheet } from '../../bonds/cosmetic';
import type { BondStage } from '../../bonds/model';

export interface Clip {
  key: string;
  url: string;
  frames: number;
  fps: number;
  fw: number;
  fh: number;
  ox: number;
  oy: number;
  release: number;
  loop: boolean;
}
export type HeroClips = Partial<Record<'Idle' | 'Run' | 'BasicPunch' | 'Hurt' | 'Death' | 'Cast' | 'Transform', Clip>>;
/** which authored clip carries each hero's signature (its release frame lands on the core's effect tick) */
const CAST_CLIP: Record<string, string> = { kai: 'Slam', ren: 'Sphere', sora: 'Beam', vex: 'Riposte', astra: 'CastQ' };
const NEED = ['Idle', 'Run', 'BasicPunch', 'Hurt', 'Death'] as const;
export const artBase = ASSET_BASE;
/** the clip-key prefix of a hero's form: stage 0 keeps the original keys */
const formPrefix = (hero: string, stage: number) => (stage ? `cv-${hero}f${stage}` : `cv-${hero}`);
/** celestial familiar sheets follow their owner's form (silver dragon after Stillfire): stage 0 is the original key */
export const famSheetKey = (foe: string, stage: number) => (stage ? `cv-foe-${foe}-f${stage}` : `cv-foe-${foe}`);
const famSheetUrl = (foe: string, stage: number) => `${ASSET_BASE}art/fam/${foe.slice(4)}_f${stage}.webp`;
export const FAM_HERO = new Proxy({} as Record<FamId, HeroId>, { get: (_t, k) => activeRegistry().heroOfCompanion(String(k))?.id });
export const foeUrl = (key: string) =>
  key.startsWith('fam-') ? `${ASSET_BASE}art/fam/${key.slice(4)}_f0.webp` : `${ASSET_BASE}art/tactics/foe/${key}.webp`;
/** hero portraits come from the shared resolver (canonical descriptors), not a folder convention */
export const portraitUrl = (def: UnitDef): string =>
  def.hero ? `${ASSET_BASE}${portraitPath(def.hero, 0, 'convergence')}` : foeUrl(def.foe!);

const FAMF: FoeFrames = { idle: 0, walk: [4, 5, 6, 7], windup: 8, strike: 9, hurt: 11, death: [11] };
/** celestial familiar grid sheets (4 columns, 12 frames); origin sits `hover` px under the body pivot so the beast floats above its cell */
const fam = (fw: number, fh: number, px: number, py: number, hover: number): FoeArt => ({
  fw,
  fh,
  count: 12,
  ox: px / fw,
  oy: (py + hover) / fh,
  scale: 1,
  hpTop: 0,
  w: 0,
  hover: true,
  frames: FAMF,
});
/** each familiar's Stage I body pivot (py), so a growth sheet keeps the same hover above its cell */
const FAM_PIVOT: Record<string, number> = { 'fam-dragon': 122, 'fam-fox': 128, 'fam-phoenix': 92, 'fam-guardian': 116, 'fam-orvath': 128 };
export const FAM_ART: Record<string, FoeArt> = {
  'fam-dragon': fam(256, 256, 126, 122, 46),
  'fam-fox': fam(256, 256, 120, 128, 26),
  'fam-phoenix': fam(256, 192, 141, 92, 62),
  'fam-guardian': fam(256, 256, 136, 116, 46),
  'fam-orvath': fam(256, 256, 131, 128, 54),
};

export interface ArtTables {
  heroes: Record<string, HeroClips> /** every form of every hero, by stage */;
  forms: Record<string, HeroClips[]>;
  foes: Record<string, FoeArt>;
}
export async function loadArtTables(fetcher: typeof fetch = fetch): Promise<ArtTables> {
  const heroes: Record<string, HeroClips> = {},
    forms: Record<string, HeroClips[]> = {};
  for (const h of Object.keys(HERO_FORMS)) {
    forms[h] = [];
    for (let stage = 0; stage < FORM_COUNT[h]; stage++) {
      const dir = animFolder(h, HERO_FORMS[h][stage].stage, 'convergence'),
        url = (p: string) => `${ASSET_BASE}art/${dir}/east/${p}`;
      const m = (await (await fetcher(url('manifest.json'))).json()) as {
        frame_width: number;
        frame_height: number;
        origin_px: [number, number];
        animations: Record<
          string,
          {
            sheet: string;
            frames: number;
            fps: number;
            loop: boolean;
            events?: Record<string, number>;
            frame_width?: number;
            frame_height?: number;
            origin_px?: [number, number];
          }
        >;
      };
      const clip = (name: string, as: string): Clip | undefined => {
        const a = m.animations[name];
        if (!a) return undefined;
        const fw = a.frame_width ?? m.frame_width,
          fh = a.frame_height ?? m.frame_height,
          o = a.origin_px ?? m.origin_px,
          ev = a.events ?? {};
        return {
          key: `${formPrefix(h, stage)}-${as}`,
          url: url(a.sheet),
          frames: a.frames,
          fps: a.fps,
          fw,
          fh,
          ox: o[0] / fw,
          oy: o[1] / fh,
          release: ev.release ?? ev.impact ?? Math.floor(a.frames / 3),
          loop: a.loop,
        };
      };
      const set: HeroClips = {};
      for (const n of NEED) {
        const c = clip(n, n) ?? (n === 'BasicPunch' ? clip('Strike', n) : undefined);
        if (c) set[n] = c;
      } // a hero authored after the Kai-family rigs names her strike clip Strike
      const cast = clip(CAST_CLIP[h] ?? 'BasicPunch', 'Cast');
      if (cast) set.Cast = cast;
      const tf = clip('Transform', 'Transform');
      if (tf) set.Transform = tf;
      forms[h].push(set);
      if (!stage) heroes[h] = set;
    }
  }
  return { heroes, forms, foes: { ...FOE_ART, ...FAM_ART } };
}
/** P02: the art tables of one match with each celestial familiar drawn in this device's chosen growth body (viewer-local, cosmetic only: unit ids,
 *  stars, traits, ranks and the drawn size are unchanged; only the sheet and its body pivot differ). Familiars without a chosen growth keep Stage I. */
export function withGrowth(
  t: ArtTables,
  looks: Record<string, BondStage>,
): { art: ArtTables; famUrl: (foe: string, form: number) => string } {
  const foes = { ...t.foes },
    paths = new Map<string, (form: number) => string>();
  for (const key of Object.keys(FAM_ART)) {
    const id = key.slice(4),
      g = growthSheet(id, looks[id] ?? 1, 0),
      base = FAM_ART[key];
    if (!g) continue;
    foes[key] = { ...base, fw: g.fw, fh: g.fh, ox: g.px / g.fw, oy: (g.py + (base.oy * base.fh - FAM_PIVOT[key])) / g.fh };
    paths.set(key, form => `${ASSET_BASE}${growthSheet(id, looks[id] ?? 1, form)!.path}`);
  }
  return { art: { ...t, foes }, famUrl: (foe, form) => paths.get(foe)?.(form) ?? (form ? famSheetUrl(foe, form) : foeUrl(foe)) };
}
