/** Bounded image/JSON cache for the city: everything is keyed by URL, loads are shared, failures resolve to null (the caller draws a fallback), and `prune` drops whatever the current space no longer needs so repeated travel never accumulates textures. */
import { ASSET_BASE } from '../../app/assetBase';

export const nexusArt = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
export const artUrl = (p: string) => `${ASSET_BASE}art/${p}`;
const images = new Map<string, Promise<HTMLImageElement | null>>(), json = new Map<string, Promise<unknown>>();
export function loadImage(url: string): Promise<HTMLImageElement | null> {
  let p = images.get(url);
  if (!p) {
    p = new Promise<HTMLImageElement | null>(resolve => {
      const im = new Image(); im.decoding = 'async'; im.onload = () => resolve(im); im.onerror = () => resolve(null); im.src = url;
    });
    images.set(url, p);
  }
  return p;
}
export function loadJson<T>(url: string): Promise<T | null> {
  let p = json.get(url);
  if (!p) { p = fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null); json.set(url, p); }
  return p as Promise<T | null>;
}
/** Keep only the listed URLs (images and JSON); the rest are released to the browser's GC. */
export function prune(keep: ReadonlySet<string>) { for (const k of [...images.keys()]) if (!keep.has(k)) images.delete(k); for (const k of [...json.keys()]) if (!keep.has(k)) json.delete(k); }
export const cacheSize = () => images.size + json.size;
export const imageCount = () => images.size;
export function preload(urls: string[]) { for (const u of urls) void loadImage(u); }
