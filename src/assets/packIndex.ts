/** P06 M6: the Rush load-pack index (`public/art/packs/index.json`, written by `scripts/art/packs.py`). Pure: parses the
 *  index and answers "which page and rectangle holds this loose file". A malformed index packs nothing; a malformed record (unsafe
 *  page or folder path, bad rectangle, a file listed twice) is skipped, so that file loads loose. */
export const PACK_INDEX_URL = 'art/packs/index.json';
export const PACK_INDEX_KEY = 'p06-pack-index';

export type PackSlice = { page: string; x: number; y: number; w: number; h: number };
export type PackLookup = (url: string) => PackSlice | null;

type RawPack = { dir?: unknown; pages?: unknown; entries?: unknown };
/** largest page side a browser decodes reliably; the packer's ordinary pages are 4096, a single oversized sheet gets its own page */
const MAX_SIDE = 16384;
const PAGE = /^art\/packs\/[a-z0-9][a-z0-9._-]*\.webp$/;
const DIR = /^art\/(?:[A-Za-z0-9_][A-Za-z0-9._-]*\/)+$/;
const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;

/** Relative asset path of a loader URL: query dropped, the asset base or a leading slash removed. */
export function packPath(url: string, base: string): string {
  const u = url.split(/[?#]/)[0];
  if (base && u.startsWith(base)) return u.slice(base.length);
  return u.replace(/^\.?\//, '');
}

export function parsePackIndex(raw: unknown): PackLookup {
  const map = new Map<string, PackSlice>();
  const packs = (raw as { version?: unknown; packs?: unknown } | null)?.packs;
  if ((raw as { version?: unknown } | null)?.version !== 1 || !packs || typeof packs !== 'object') return () => null;
  const twice = new Set<string>();
  for (const p of Object.values(packs as Record<string, RawPack>)) {
    if (
      typeof p?.dir !== 'string' ||
      !DIR.test(p.dir) ||
      p.dir.includes('..') ||
      !Array.isArray(p.pages) ||
      !p.entries ||
      typeof p.entries !== 'object'
    )
      continue;
    const pages = p.pages as unknown[];
    for (const [name, e] of Object.entries(p.entries as Record<string, unknown>)) {
      if (!NAME.test(name) || name.includes('..') || !Array.isArray(e) || e.length !== 5 || !e.every(n => Number.isInteger(n) && n >= 0))
        continue;
      const [i, x, y, w, h] = e as number[],
        page = pages[i];
      if (typeof page !== 'string' || !PAGE.test(page) || !w || !h || x + w > MAX_SIDE || y + h > MAX_SIDE) continue;
      const key = p.dir + name;
      if (map.has(key) || twice.has(key)) {
        map.delete(key);
        twice.add(key);
        continue;
      } // ambiguous: neither copy is trusted
      map.set(key, { page, x, y, w, h });
    }
  }
  return url => map.get(url) ?? null;
}
