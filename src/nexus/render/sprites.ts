/** Hero and familiar sprite access for the city: the shipped four-direction Idle/Run strips (manifest-driven, foot-anchored) and the side-view familiar sheets. */
import type { Dir } from '../content';
import type { AvatarId } from '../save/profile';
import { artUrl, loadImage, loadJson } from './assets';

export interface Clip { img: HTMLImageElement; frames: number; fps: number; fw: number; fh: number; ox: number; oy: number }
export type HeroSet = Record<Dir, { Idle: Clip | null; Run: Clip | null }>;
interface Manifest { frame_width: number; frame_height: number; origin_px: [number, number]; animations: Record<string, { sheet: string; frames: number; fps: number; frame_width?: number; frame_height?: number; origin_px?: [number, number] }> }
const DIRS: Dir[] = ['south', 'west', 'north', 'east'];
const FORM_DIR: Record<AvatarId, string[]> = { kai: ['kai', 'kai-f1', 'kai-f2', 'kai-f3'], ren: ['ren', 'ren-f1', 'ren-f2'], sora: ['sora', 'sora-f1', 'sora-f2'], vex: ['vex', 'vex-f1', 'vex-f2'] };
export const formCount = (h: AvatarId) => FORM_DIR[h].length;
export const heroFolder = (h: AvatarId, form: number) => FORM_DIR[h][Math.min(Math.max(0, form), FORM_DIR[h].length - 1)];
export const heroUrls = (h: AvatarId, form: number): string[] => { const f = heroFolder(h, form); return DIRS.flatMap(d => [artUrl(`${f}/${d}/manifest.json`)]); };

async function clip(folder: string, dir: Dir, m: Manifest, name: 'Idle' | 'Run'): Promise<Clip | null> {
  const a = m.animations[name]; if (!a) return null;
  const img = await loadImage(artUrl(`${folder}/${dir}/${a.sheet}`)); if (!img) return null;
  const fw = a.frame_width ?? m.frame_width, fh = a.frame_height ?? m.frame_height, o = a.origin_px ?? m.origin_px;
  return { img, frames: a.frames, fps: a.fps, fw, fh, ox: o[0], oy: o[1] };
}
/** All four facings of Idle and Run for one hero form; a form folder that fails to load falls back to the base hero. */
export async function loadHero(h: AvatarId, form: number): Promise<HeroSet> {
  const tryLoad = async (folder: string): Promise<HeroSet | null> => {
    const set = {} as HeroSet;
    for (const d of DIRS) {
      const m = await loadJson<Manifest>(artUrl(`${folder}/${d}/manifest.json`)); if (!m) return null;
      const [Idle, Run] = await Promise.all([clip(folder, d, m, 'Idle'), clip(folder, d, m, 'Run')]); if (!Idle || !Run) return null; set[d] = { Idle, Run };
    }
    return set;
  };
  return (await tryLoad(heroFolder(h, form))) ?? (await tryLoad(h)) ?? ({} as HeroSet);
}
export function drawClip(ctx: CanvasRenderingContext2D, c: Clip, t: number, x: number, y: number, s: number, rate = 1) {
  const f = Math.floor(t * c.fps * rate) % c.frames; ctx.drawImage(c.img, f * c.fw, 0, c.fw, c.fh, x - c.ox * s, y - c.oy * s, c.fw * s, c.fh * s);
}

export interface FamSheet { fw: number; fh: number; cols: number; rows: number; px: number; py: number }
export const FAM_ART: Record<AvatarId, 'dragon' | 'fox' | 'phoenix' | 'guardian'> = { kai: 'dragon', ren: 'fox', sora: 'phoenix', vex: 'guardian' };
export const FAM_SIZE: Record<string, number> = { dragon: 128, fox: 124, phoenix: 156, guardian: 128 };
export const FAM_HOVER: Record<string, number> = { dragon: 56, fox: 4, phoenix: 66, guardian: 44 };
export const FAM_FRAMES = { idle: [0, 1, 2, 3], move: [4, 5, 6, 7], react: [8, 9, 10] } as const;
export async function loadFamiliar(h: AvatarId, form: number): Promise<{ img: HTMLImageElement; sheet: FamSheet } | null> {
  const art = FAM_ART[h], man = await loadJson<Record<string, FamSheet>>(artUrl('fam/manifest.json')), sheet = man?.[art]; if (!sheet) return null;
  const img = (await loadImage(artUrl(`fam/${art}_f${Math.min(form, h === 'kai' ? 3 : 2)}.webp`))) ?? (await loadImage(artUrl(`fam/${art}_f0.webp`))); return img ? { img, sheet } : null;
}
export function drawFamiliar(ctx: CanvasRenderingContext2D, f: { img: HTMLImageElement; sheet: FamSheet }, art: string, frame: number, x: number, y: number, scale: number, flip: boolean) {
  const { sheet: s, img } = f, col = frame % s.cols, row = Math.floor(frame / s.cols), k = (FAM_SIZE[art] / s.fw) * scale;
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1); ctx.drawImage(img, col * s.fw, row * s.fh, s.fw, s.fh, -s.px * k, -s.py * k, s.fw * k, s.fh * k); ctx.restore();
}
