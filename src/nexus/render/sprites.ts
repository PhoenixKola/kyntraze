/** Hero and familiar sprite access for the city: the shipped four-direction Idle/Run strips (manifest-driven, foot-anchored) and the side-view familiar sheets. */
import { lookOf } from '../../bonds/runtime';
import type { Dir } from '../content';
import type { AvatarId } from '../save/profile';
import { activeRegistry as reg, animFolder, companionBody } from '../../characters/resolve';
import { artUrl, loadImage, loadJson } from './assets';

export interface Clip {
  img: HTMLImageElement;
  frames: number;
  fps: number;
  fw: number;
  fh: number;
  ox: number;
  oy: number;
}
/** Idle and Run are required; Walk (the city gait) and Greet (Victory, where a form has one) are optional and fall back inside Locomotion. */
export type HeroSet = Record<Dir, { Idle: Clip | null; Run: Clip | null; Walk: Clip | null; Greet: Clip | null }>;
interface Manifest {
  frame_width: number;
  frame_height: number;
  origin_px: [number, number];
  animations: Record<
    string,
    { sheet: string; frames: number; fps: number; frame_width?: number; frame_height?: number; origin_px?: [number, number] }
  >;
}
const DIRS: Dir[] = ['south', 'west', 'north', 'east'];
/** animation folders come from the canonical catalog (form order); an out-of-range appearance falls back to the last real form, never to another hero */
export const formCount = (h: AvatarId) => reg().forms(h).length;
export const heroFolder = (h: AvatarId, form: number) => {
  const f = reg().forms(h);
  return animFolder(h, f[Math.min(Math.max(0, form), f.length - 1)].stage, 'nexus');
};
export const heroUrls = (h: AvatarId, form: number): string[] => {
  const f = heroFolder(h, form);
  return DIRS.flatMap(d => [artUrl(`${f}/${d}/manifest.json`)]);
};

async function clip(folder: string, dir: Dir, m: Manifest, name: string): Promise<Clip | null> {
  const a = m.animations[name];
  if (!a) return null;
  const img = await loadImage(artUrl(`${folder}/${dir}/${a.sheet}`));
  if (!img) return null;
  const fw = a.frame_width ?? m.frame_width,
    fh = a.frame_height ?? m.frame_height,
    o = a.origin_px ?? m.origin_px;
  return { img, frames: a.frames, fps: a.fps, fw, fh, ox: o[0], oy: o[1] };
}
/** All four facings of Idle and Run for one hero form; a form folder that fails to load falls back to the base hero. */
export async function loadHero(h: AvatarId, form: number): Promise<HeroSet> {
  const tryLoad = async (folder: string): Promise<HeroSet | null> => {
    const set = {} as HeroSet;
    for (const d of DIRS) {
      const m = await loadJson<Manifest>(artUrl(`${folder}/${d}/manifest.json`));
      if (!m) return null;
      const [Idle, Run, Walk, Greet] = await Promise.all([
        clip(folder, d, m, 'Idle'),
        clip(folder, d, m, 'Run'),
        clip(folder, d, m, 'Walk'),
        clip(folder, d, m, 'Victory'),
      ]);
      if (!Idle || !Run) return null;
      set[d] = { Idle, Run, Walk, Greet };
    }
    return set;
  };
  return (await tryLoad(heroFolder(h, form))) ?? (await tryLoad(h)) ?? ({} as HeroSet);
}
export function drawClip(ctx: CanvasRenderingContext2D, c: Clip, t: number, x: number, y: number, s: number, rate = 1) {
  drawFrame(ctx, c, Math.floor(t * c.fps * rate) % c.frames, x, y, s);
}
export function drawFrame(ctx: CanvasRenderingContext2D, c: Clip, f: number, x: number, y: number, s: number) {
  ctx.drawImage(c.img, f * c.fw, 0, c.fw, c.fh, x - c.ox * s, y - c.oy * s, c.fw * s, c.fh * s);
}

export interface FamSheet {
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  px: number;
  py: number;
}
/** the companion's entry in public/art/fam/manifest.json: the sheet family its registry appearance names (the companion id for the shipped five) */
export const famArt = (h: AvatarId) => companionBody(h, 0, 'nexus').manifest;
/** Nexus-local presentation of each companion (drawn width of a 256 px frame, hover height); a companion without an entry gets the neutral default */
const FAM_LOOK: Record<string, { size: number; hover: number }> = {
  dragon: { size: 128, hover: 56 },
  fox: { size: 124, hover: 4 },
  phoenix: { size: 156, hover: 66 },
  guardian: { size: 128, hover: 44 },
  orvath: { size: 142, hover: 54 },
};
const FAM_DEFAULT = { size: 128, hover: 50 };
const famSize = (art: string) => (FAM_LOOK[art] ?? FAM_DEFAULT).size;
export const famHover = (art: string) => (FAM_LOOK[art] ?? FAM_DEFAULT).hover;
/** How each companion species carries itself in the city: hover bob (amplitude px, rate), bank into its travel, a ground trot instead of a bob,
 *  and how fast its move frames cycle. A species without an entry gets the neutral float. */
export interface FamMotion {
  bob: number;
  rate: number;
  bank: number;
  trot: boolean;
  flap: number;
  ember: boolean;
}
const FAM_MOTION: Record<string, FamMotion> = {
  dragon: { bob: 7, rate: 3.4, bank: 0.16, trot: false, flap: 14, ember: false },
  fox: { bob: 0, rate: 0, bank: 0.05, trot: true, flap: 13, ember: false },
  phoenix: { bob: 9, rate: 1.6, bank: 0.22, trot: false, flap: 9, ember: true },
  guardian: { bob: 3, rate: 1.1, bank: 0.04, trot: false, flap: 7, ember: false },
  orvath: { bob: 5, rate: 1.4, bank: 0.1, trot: false, flap: 8, ember: false },
};
const FAM_MOTION_DEFAULT: FamMotion = { bob: 5, rate: 3.1, bank: 0.08, trot: false, flap: 12, ember: false };
export const famMotion = (art: string) => FAM_MOTION[art] ?? FAM_MOTION_DEFAULT;
export const FAM_FRAMES = { idle: [0, 1, 2, 3], move: [4, 5, 6, 7], react: [8, 9, 10] } as const;
export async function loadFamiliar(h: AvatarId, form: number): Promise<{ img: HTMLImageElement; sheet: FamSheet } | null> {
  const art = famArt(h),
    man = await loadJson<Record<string, FamSheet>>(artUrl('fam/manifest.json')),
    sheet = man?.[art];
  if (!sheet) return null;
  const ap = reg().companion(h).appearances,
    pick = ap[Math.min(Math.max(0, form), ap.length - 1)];
  const stage = lookOf(h),
    fm = /_f(\d)$/.exec(pick.sheet),
    grown = stage > 1 && fm ? man?.[`${art}_s${stage}`] : undefined;
  if (grown && fm) {
    const g = await loadImage(artUrl(`fam/${art}_s${stage}_f${fm[1]}.webp`));
    if (g) return { img: g, sheet: grown };
  }
  const img = (await loadImage(artUrl(`fam/${pick.sheet}.webp`))) ?? (await loadImage(artUrl(`fam/${ap[0].sheet}.webp`)));
  return img ? { img, sheet } : null;
}
export function drawFamiliar(
  ctx: CanvasRenderingContext2D,
  f: { img: HTMLImageElement; sheet: FamSheet },
  art: string,
  frame: number,
  x: number,
  y: number,
  scale: number,
  flip: boolean,
) {
  const { sheet: s, img } = f,
    col = frame % s.cols,
    row = Math.floor(frame / s.cols),
    k = (famSize(art) / s.fw) * scale;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, col * s.fw, row * s.fh, s.fw, s.fh, -s.px * k, -s.py * k, s.fw * k, s.fh * k);
  ctx.restore();
}
