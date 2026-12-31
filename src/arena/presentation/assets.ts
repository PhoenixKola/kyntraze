/** Runtime art for Fracture Arena: URLs under ASSET_BASE, a tiny image cache, hero sprite sheets (reused read-only from the shipped Rush rigs) and familiar sheets. */
import { growthSheet, viewerLook } from '../../bonds/cosmetic';
import { ASSET_BASE } from '../../app/assetBase';
import { HEROES } from '../content/kits';
import type { HeroId } from '../core/types';
import { activeRegistry } from '../../characters/resolve';

export const arenaArt = (p: string) => `${ASSET_BASE}art/arena/${p}`;
const imgs = new Map<string, Promise<HTMLImageElement | null>>(),
  done = new Map<string, HTMLImageElement>();
export function loadImg(url: string): Promise<HTMLImageElement | null> {
  let p = imgs.get(url);
  if (p) return p;
  p = new Promise(res => {
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => {
      done.set(url, i);
      res(i);
    };
    i.onerror = () => res(null);
    i.src = url;
  });
  imgs.set(url, p);
  return p;
}
export const imgNow = (url: string) => done.get(url) ?? null;
const jsonCache = new Map<string, Promise<unknown>>();
export function loadJson<T>(url: string): Promise<T | null> {
  let p = jsonCache.get(url);
  if (!p) {
    p = fetch(url)
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
    jsonCache.set(url, p);
  }
  return p as Promise<T | null>;
}

export type Dir = 'east' | 'west' | 'north' | 'south';
export interface ClipInfo {
  sheet: string;
  frames: number;
  fps: number;
  loop: boolean;
  frame_width: number;
  frame_height: number;
  origin_px: [number, number];
  events?: Record<string, number>;
}
export interface Manifest {
  animations: Record<string, ClipInfo>;
}
/** Clips the sport uses; any missing clip falls back to Idle. */
export const CLIPS = [
  'Idle',
  'Run',
  'BasicPunch',
  'Dash',
  'Hurt',
  'Beam',
  'Sphere',
  'TxGuard',
  'TxWindup',
  'Lunge',
  'Victory',
  'Transform',
  'Slide',
  'Down',
  'Rise',
  'Hover',
  'Soar',
  'Fall',
  'Plunge',
  'Slam',
] as const;
export type Clip = (typeof CLIPS)[number];
const DIRS: Dir[] = ['east', 'west', 'north', 'south'];

export interface HeroPack {
  art: string;
  manifests: Partial<Record<Dir, Manifest>>;
  sheets: Map<string, HTMLImageElement>;
  ready: boolean;
}
const packs = new Map<string, HeroPack>(),
  packLoads = new Map<string, Promise<HeroPack>>();
const packKey = (hero: HeroId, form: number) => `${hero}:${form}`;
const artFolder = (hero: HeroId, form: number) => HEROES[hero].forms[Math.min(form, HEROES[hero].forms.length - 1)].art;
export function heroPack(hero: HeroId, form: number): HeroPack | null {
  const p = packs.get(packKey(hero, form));
  return p?.ready ? p : null;
}
export function loadHeroPack(hero: HeroId, form: number): Promise<HeroPack> {
  const k = packKey(hero, form),
    have = packLoads.get(k);
  if (have) return have;
  const art = artFolder(hero, form),
    pack: HeroPack = { art, manifests: {}, sheets: new Map(), ready: false };
  const job = (async () => {
    await Promise.all(
      DIRS.map(async d => {
        const m = await loadJson<Manifest>(`${ASSET_BASE}art/${art}/${d}/manifest.json`);
        if (!m) return;
        pack.manifests[d] = m;
        await Promise.all(
          [...CLIPS, ...ALIAS_NAMES].map(async c => {
            const info = m.animations[c];
            if (!info) return;
            const im = await loadImg(`${ASSET_BASE}art/${art}/${d}/${info.sheet}`);
            if (im) pack.sheets.set(`${d}:${c}`, im);
          }),
        );
      }),
    );
    pack.ready = true;
    packs.set(k, pack);
    return pack;
  })();
  packLoads.set(k, job);
  return job;
}
/** A hero authored after the Kai-family rigs names its clips for the Rush runtime (Strike, CastQ ...): the sport asks for the Kai names and falls back through these before it falls back to Idle. */
export const CLIP_ALIAS: Partial<Record<Clip, readonly string[]>> = {
  BasicPunch: ['Strike'],
  Beam: ['CastE'],
  Sphere: ['CastR', 'CastQ'],
  TxGuard: ['CastQ'],
  TxWindup: ['CastQ'],
  Lunge: ['Dash'],
  Slide: ['ArSlide', 'Dash'],
  Down: ['ArDown', 'Hurt'],
  Rise: ['ArRise', 'FlyRise', 'Dash'],
  Hover: ['ArHover', 'FlyHover'],
  Soar: ['ArFly', 'FlyCruise', 'Glide', 'Dash'],
  Fall: ['ArFall', 'FlyDescend'],
  Plunge: ['ArDive', 'FlyDive', 'FlySlam', 'Dash'],
  Slam: ['ArSlam', 'FlySlam'],
};
const ALIAS_NAMES = [...new Set(Object.values(CLIP_ALIAS).flat())];
export function clipOf(pack: HeroPack, dir: Dir, clip: Clip): { info: ClipInfo; img: HTMLImageElement; clip: Clip } | null {
  const m = pack.manifests[dir];
  if (!m) return null;
  for (const c of [clip, ...(CLIP_ALIAS[clip] ?? []), 'Idle'] as string[]) {
    const info = m.animations[c],
      img = pack.sheets.get(`${dir}:${c}`);
    if (info && img) return { info, img, clip: clip === c ? clip : (c as Clip) };
  }
  return null;
}
export const hasClip = (pack: HeroPack, dir: Dir, clip: Clip) =>
  [clip, ...(CLIP_ALIAS[clip] ?? [])].some(c => !!pack.manifests[dir]?.animations[c] && pack.sheets.has(`${dir}:${c}`));

export interface FamSheet {
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  px: number;
  py: number;
}
/** the companion sheet key is the canonical companion id of the hero (dragon, fox, phoenix, guardian, orvath ...) */
const FAM_KEYS = new Proxy({} as Record<HeroId, string>, { get: (_t, k) => activeRegistry().get(String(k))?.companion.id ?? 'dragon' });
/** The familiar sheet drawn beside a player: P02 uses this device's chosen growth body for that companion (viewer-local and cosmetic: no hitbox, vision,
 *  physics or rule reads it, and nothing is sent to the other players). The caller caches one result per hero and form for the match. */
export async function loadFam(hero: HeroId, form: number): Promise<{ img: HTMLImageElement; meta: FamSheet } | null> {
  const id = FAM_KEYS[hero],
    f = Math.min(form, (activeRegistry().get(hero)?.forms.length ?? 3) - 1),
    g = growthSheet(id, viewerLook(id), f);
  if (g) {
    const img = await loadImg(`${ASSET_BASE}${g.path}`);
    if (img) return { img, meta: { fw: g.fw, fh: g.fh, cols: g.cols, rows: g.rows, px: g.px, py: g.py } };
  }
  const meta = (await loadJson<Record<string, FamSheet>>(`${ASSET_BASE}art/fam/manifest.json`))?.[id];
  if (!meta) return null;
  const img = await loadImg(`${ASSET_BASE}art/fam/${id}_f${f}.webp`);
  return img ? { img, meta } : null;
}

export interface ArenaImages {
  plate: HTMLImageElement | null;
  rect: [number, number, number, number];
  pitch: HTMLImageElement | null;
  goal: HTMLImageElement | null;
  cores: (HTMLImageElement | null)[];
  trails: (HTMLImageElement | null)[];
  burst: HTMLImageElement | null;
  /** the Sky Arena: its clouds, a goal ring and the launch pad on the pitch */ sky: HTMLImageElement | null;
  ring: HTMLImageElement | null;
  pad: HTMLImageElement | null;
}
export async function loadArenaImages(arena: string): Promise<ArenaImages> {
  const plates = await loadJson<Record<string, [number, number, number, number]>>(arenaArt('plates.json')),
    four = (n: string) => Promise.all([0, 1, 2, 3].map(i => loadImg(arenaArt(`cosm/${n}${i}.webp`))));
  const [plate, pitch, goal, burst, sky, ring, pad, cores, trails] = await Promise.all([
    loadImg(arenaArt(`stad/${arena}.webp`)),
    loadImg(arenaArt(`pitch/${arena}.webp`)),
    loadImg(arenaArt('goal.webp')),
    loadImg(arenaArt('fx/goalburst.webp')),
    loadImg(arenaArt(`sky/${arena}.webp`)),
    loadImg(arenaArt('sky/ring.webp')),
    loadImg(arenaArt('sky/pad.webp')),
    four('core'),
    four('trail'),
  ]);
  return { plate, rect: plates?.[arena] ?? [0.206, 0.216, 0.79, 0.785], pitch, goal, cores, trails, burst, sky, ring, pad };
}
