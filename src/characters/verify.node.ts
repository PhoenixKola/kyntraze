/** Node-only filesystem verifier (tests and `npm run characters:check`; never imported by the game). Reads real files and manifests: existence with exact case, no traversal, manifest geometry, sheet frame bounds. Issues read `hero / what: path - expected / observed`. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { CharacterDef } from './model';
import { requiredPaths } from './assets';
import type { Issue } from './validate';

/** the ground-contact point of shipped sprites may sit a few pixels below the last row (Kai Stillfire Apex: 2 px); more than this is a real anchor error */
export const FOOT_SLACK = 4;
function exactCase(root: string, rel: string): boolean {
  let cur = root; for (const part of rel.split('/')) { let names: string[]; try { names = readdirSync(cur); } catch { return false; } if (!names.includes(part)) return false; cur = join(cur, part); } return existsSync(cur);
}
const pngSize = (file: string): [number, number] | null => { try { const b = readFileSync(file); if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]; } catch { /* not a png */ } return null; };
export function verifyAssets(defs: readonly CharacterDef[], publicRoot = 'public'): Issue[] {
  const out: Issue[] = [], push = (hero: string, where: string, message: string) => out.push({ hero, where, message });
  for (const c of defs) for (const { path, what } of requiredPaths(c)) {
    if (path.includes('..') || path.startsWith('/')) { push(c.id, what, `unsafe path ${path}`); continue; }
    if (!exactCase(publicRoot, path)) { push(c.id, what, `${path} - expected an existing file with exact case, observed missing`); continue; }
    if (!path.endsWith('manifest.json')) continue;
    let m: { frame_width?: number; frame_height?: number; origin_px?: number[]; animations?: Record<string, { sheet?: string; frames?: number; fps?: number; frame_width?: number; frame_height?: number; origin_px?: number[] }> };
    try { m = JSON.parse(readFileSync(join(publicRoot, path), 'utf8')); } catch { push(c.id, what, `${path} - expected valid JSON`); continue; }
    for (const role of ['Idle', 'Run']) {
      const a = m.animations?.[role]; if (!a) { push(c.id, what, `${path} - expected clip ${role}, observed none`); continue; }
      const fw = a.frame_width ?? m.frame_width, fh = a.frame_height ?? m.frame_height, o = a.origin_px ?? m.origin_px;   // per-clip geometry wins (the B60 Tactics crash)
      if (!fw || !fh || fw <= 0 || fh <= 0) push(c.id, what, `${path} ${role} - expected positive frame size, observed ${fw}x${fh}`);
      if (!a.frames || a.frames < 1 || !a.fps || a.fps <= 0) push(c.id, what, `${path} ${role} - expected frames >= 1 and fps > 0, observed ${a.frames}/${a.fps}`);
      if (!o || o[0] < 0 || o[1] < 0 || (fw && o[0] > fw) || (fh && o[1] > fh + FOOT_SLACK)) push(c.id, what, `${path} ${role} - origin outside the frame (${o})`);
      const sheet = join(publicRoot, dirname(path), a.sheet ?? ''); const sz = a.sheet ? pngSize(sheet) : null;
      if (!a.sheet || !existsSync(sheet)) push(c.id, what, `${path} ${role} - sheet ${a.sheet} missing`);
      else if (sz && fw && fh && a.frames && (sz[0] < fw * a.frames || sz[1] < fh)) push(c.id, what, `${path} ${role} - sheet ${sz[0]}x${sz[1]} is smaller than ${a.frames} frames of ${fw}x${fh}`);
      void statSync;
    }
  }
  return out;
}
