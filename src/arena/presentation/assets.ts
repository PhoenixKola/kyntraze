/** Runtime art for Fracture Arena: URLs under ASSET_BASE, a tiny image cache, hero sprite sheets (reused read-only from the shipped Rush rigs) and familiar sheets. */
import { ASSET_BASE } from '../../app/assetBase';
import { HEROES } from '../content/kits';
import type { HeroId } from '../core/types';

export const arenaArt = (p: string) => `${ASSET_BASE}art/arena/${p}`;
const imgs = new Map<string, Promise<HTMLImageElement | null>>(), done = new Map<string, HTMLImageElement>();
export function loadImg(url: string): Promise<HTMLImageElement | null> {
  let p = imgs.get(url); if (p) return p;
  p = new Promise(res => { const i = new Image(); i.decoding = 'async'; i.onload = () => { done.set(url, i); res(i); }; i.onerror = () => res(null); i.src = url; });
  imgs.set(url, p); return p;
}
export const imgNow = (url: string) => done.get(url) ?? null;
export const jsonCache = new Map<string, Promise<unknown>>();
export function loadJson<T>(url: string): Promise<T | null> {
  let p = jsonCache.get(url); if (!p) { p = fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null); jsonCache.set(url, p); } return p as Promise<T | null>;
}

export type Dir = 'east' | 'west' | 'north' | 'south';
export interface ClipInfo { sheet: string; frames: number; fps: number; loop: boolean; frame_width: number; frame_height: number; origin_px: [number, number]; events?: Record<string, number> }
export interface Manifest { animations: Record<string, ClipInfo> }
/** Clips the sport uses; any missing clip falls back to Idle. */
export const CLIPS = ['Idle', 'Run', 'BasicPunch', 'Dash', 'Hurt', 'Beam', 'Sphere', 'TxGuard', 'TxWindup', 'Lunge', 'Victory', 'Transform'] as const;
export type Clip = (typeof CLIPS)[number];
const DIRS: Dir[] = ['east', 'west', 'north', 'south'];

export interface HeroPack { art: string; manifests: Partial<Record<Dir, Manifest>>; sheets: Map<string, HTMLImageElement>; ready: boolean }
const packs = new Map<string, HeroPack>(), packLoads = new Map<string, Promise<HeroPack>>();
const packKey = (hero: HeroId, form: number) => `${hero}:${form}`;
export const artFolder = (hero: HeroId, form: number) => HEROES[hero].forms[Math.min(form, HEROES[hero].forms.length - 1)].art;
export function heroPack(hero: HeroId, form: number): HeroPack | null { const p = packs.get(packKey(hero, form)); return p?.ready ? p : null; }
export function loadHeroPack(hero: HeroId, form: number): Promise<HeroPack> {
  const k = packKey(hero, form), have = packLoads.get(k); if (have) return have;
  const art = artFolder(hero, form), pack: HeroPack = { art, manifests: {}, sheets: new Map(), ready: false };
  const job = (async () => {
    await Promise.all(DIRS.map(async d => {
      const m = await loadJson<Manifest>(`${ASSET_BASE}art/${art}/${d}/manifest.json`); if (!m) return; pack.manifests[d] = m;
      await Promise.all(CLIPS.map(async c => { const info = m.animations[c]; if (!info) return; const im = await loadImg(`${ASSET_BASE}art/${art}/${d}/${info.sheet}`); if (im) pack.sheets.set(`${d}:${c}`, im); }));
    }));
    pack.ready = true; packs.set(k, pack); return pack;
  })();
  packLoads.set(k, job); return job;
}
export function clipOf(pack: HeroPack, dir: Dir, clip: Clip): { info: ClipInfo; img: HTMLImageElement; clip: Clip } | null {
  const m = pack.manifests[dir]; if (!m) return null;
  for (const c of [clip, 'Idle'] as Clip[]) { const info = m.animations[c], img = pack.sheets.get(`${dir}:${c}`); if (info && img) return { info, img, clip: c }; }
  return null;
}
export const hasClip = (pack: HeroPack, dir: Dir, clip: Clip) => !!pack.manifests[dir]?.animations[clip] && pack.sheets.has(`${dir}:${clip}`);

export interface FamSheet { fw: number; fh: number; cols: number; rows: number; px: number; py: number }
export const FAM_KEYS: Record<HeroId, string> = { kai: 'dragon', ren: 'fox', sora: 'phoenix', vex: 'guardian' };
export async function loadFam(hero: HeroId, form: number): Promise<{ img: HTMLImageElement; meta: FamSheet } | null> {
  const meta = (await loadJson<Record<string, FamSheet>>(`${ASSET_BASE}art/fam/manifest.json`))?.[FAM_KEYS[hero]]; if (!meta) return null;
  const f = Math.min(form, hero === 'kai' ? 3 : 2), img = await loadImg(`${ASSET_BASE}art/fam/${FAM_KEYS[hero]}_f${f}.webp`); return img ? { img, meta } : null;
}

export interface ArenaImages { plate: HTMLImageElement | null; rect: [number, number, number, number]; core: HTMLImageElement | null; burst: HTMLImageElement | null }
export async function loadArenaImages(arena: string): Promise<ArenaImages> {
  const plates = await loadJson<Record<string, [number, number, number, number]>>(arenaArt('plates.json'));
  const [plate, core, burst] = await Promise.all([loadImg(arenaArt(`stad/${arena}.webp`)), loadImg(arenaArt('fx/core.webp')), loadImg(arenaArt('fx/goalburst.webp'))]);
  return { plate, rect: plates?.[arena] ?? [0.206, 0.216, 0.79, 0.785], core, burst };
}
