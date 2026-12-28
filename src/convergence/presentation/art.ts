/** Art adapter: reads the approved Rush hero manifests and the Tactics foe strips without altering them, and describes how each Convergence unit is drawn. */
import { activeRegistry, animFolder, portraitPath } from '../../characters/resolve';
import { ASSET_BASE } from '../../app/assetBase';
import { FOE_ART, type FoeArt, type FoeFrames } from '../../tactics/presentation/foeArt';
import type { UnitDef } from '../content/units';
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
/** where each companion stands in its frame, by growth: the point between its feet (or under its coils) and the top of its body, in frame px */
const STAND: Record<string, readonly [x: number, y: number, top: number][]> = {
  'fam-dragon': [
    [138, 176, 58],
    [150, 186, 32],
    [150, 160, 7],
  ],
  'fam-fox': [
    [146, 190, 59],
    [138, 164, 18],
    [145, 163, 9],
  ],
  'fam-phoenix': [
    [150, 166, 20],
    [146, 144, 3],
    [146, 140, 4],
  ],
  'fam-guardian': [
    [140, 184, 37],
    [142, 160, 14],
    [150, 156, 1],
  ],
  'fam-orvath': [
    [134, 190, 60],
    [126, 158, 17],
    [122, 162, 2],
  ],
};
/** drawn body height for one unit of standing height */
const FAM_TALL = 0.96;
const stand = (key: string, growth: number, fw: number, fh: number) => {
  const [x, y, top] = STAND[key][growth];
  return { ox: x / fw, oy: y / fh, scale: (FAM_TALL * y) / (y - top) };
};
/** celestial familiar grid sheets (4 columns, 12 frames); a walker stands on its ring, a flyer bobs just above it */
const fam = (key: string, fw: number, fh: number, hover: boolean): FoeArt => ({
  fw,
  fh,
  count: 12,
  hpTop: 0,
  w: 0,
  hover,
  frames: FAMF,
  ...stand(key, 0, fw, fh),
});
export const FAM_ART: Record<string, FoeArt> = {
  'fam-dragon': fam('fam-dragon', 256, 256, true),
  'fam-fox': fam('fam-fox', 256, 256, false),
  'fam-phoenix': fam('fam-phoenix', 256, 192, true),
  'fam-guardian': fam('fam-guardian', 256, 256, false),
  'fam-orvath': fam('fam-orvath', 256, 256, true),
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
 *  stars, traits, ranks and the drawn size are unchanged; only the sheet and the point it stands on differ). Familiars without a chosen growth keep Stage I. */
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
    foes[key] = { ...base, fw: g.fw, fh: g.fh, ...stand(key, g.stage - 1, g.fw, g.fh) };
    paths.set(key, form => `${ASSET_BASE}${growthSheet(id, looks[id] ?? 1, form)!.path}`);
  }
  return { art: { ...t, foes }, famUrl: (foe, form) => paths.get(foe)?.(form) ?? (form ? famSheetUrl(foe, form) : foeUrl(foe)) };
}
