/** Node-only filesystem verifier (tests and `npm run characters:check`; never imported by the game). Reads real files and manifests: existence with exact case, no traversal, manifest geometry, sheet frame bounds. Issues read `hero / what: path - expected / observed`. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { CharacterDef } from './model';
import { requiredPaths } from './assets';
import type { Issue } from './validate';
import { clipGeometry, clipIssues, type ClipManifest } from '../presentation/clipContract';

function exactCase(root: string, rel: string): boolean {
  let cur = root;
  for (const part of rel.split('/')) {
    let names: string[];
    try {
      names = readdirSync(cur);
    } catch {
      return false;
    }
    if (!names.includes(part)) return false;
    cur = join(cur, part);
  }
  return existsSync(cur);
}
const pngSize = (file: string): [number, number] | null => {
  try {
    const b = readFileSync(file);
    if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  } catch {
    /* not a png */
  }
  return null;
};
export function verifyAssets(defs: readonly CharacterDef[], publicRoot = 'public'): Issue[] {
  const out: Issue[] = [],
    push = (hero: string, where: string, message: string) => out.push({ hero, where, message });
  for (const c of defs)
    for (const { path, what } of requiredPaths(c)) {
      if (path.includes('..') || path.startsWith('/')) {
        push(c.id, what, `unsafe path ${path}`);
        continue;
      }
      if (!exactCase(publicRoot, path)) {
        push(c.id, what, `${path} - expected an existing file with exact case, observed missing`);
        continue;
      }
      if (!path.endsWith('manifest.json')) continue;
      let m: ClipManifest;
      try {
        m = JSON.parse(readFileSync(join(publicRoot, path), 'utf8'));
      } catch {
        push(c.id, what, `${path} - expected valid JSON`);
        continue;
      }
      for (const role of ['Idle', 'Run']) {
        const a = m.animations?.[role];
        if (!a) {
          push(c.id, what, `${path} - expected clip ${role}, observed none`);
          continue;
        }
        for (const msg of clipIssues(m as ClipManifest, role)) push(c.id, what, `${path} ${msg}`);
        const g = clipGeometry(m as ClipManifest, a),
          sheet = join(publicRoot, dirname(path), a.sheet ?? '');
        const sz = a.sheet ? pngSize(sheet) : null;
        if (!a.sheet || !existsSync(sheet)) push(c.id, what, `${path} ${role} - sheet ${a.sheet} missing`);
        else if (sz && g.w && g.h && a.frames && (sz[0] < g.w * a.frames || sz[1] < g.h))
          push(c.id, what, `${path} ${role} - sheet ${sz[0]}x${sz[1]} is smaller than ${a.frames} frames of ${g.w}x${g.h}`);
      }
    }
  return out;
}
