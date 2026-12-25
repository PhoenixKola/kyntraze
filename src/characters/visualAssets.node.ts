/** Node-only visual asset validator (tests, `npm run characters:check`, the authoring CLI; never imported by the game). Checks the whole directional
 *  sheet graph a published roster ships: every form x facing manifest, every clip in it (sheet present with exact case, decodable header, cells
 *  inside the sheet, events inside the clip, terminal/loop rules), the clips each consumer requires, non-empty body frames, and every outfit set
 *  against the base set it re-colours (same clips, same geometry, same events). Issues read `owner / form / facing / clip: path - expected / observed`. */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, posix, resolve, sep } from 'node:path';
import type { CharacterDef } from './model';
import { clipCells, clipGeometry, clipIssues, type ClipManifest } from '../presentation/clipContract';
import { decodePng, pngHeader, webpSize } from './png.node';

export interface VisualIssue {
  owner: string;
  form: string;
  dir: string;
  clip: string;
  path: string;
  expected: string;
  observed: string;
}
export const formatIssue = (i: VisualIssue) =>
  `${i.owner} / ${i.form} / ${i.dir} / ${i.clip}: ${i.path} - expected ${i.expected}, observed ${i.observed}`;
export const DIRS = ['south', 'north', 'east', 'west'] as const;
/** clips every directional hero set must carry (all consumers: Rush, Nexus, Tactics, Legends actors); a transformed set also carries its reveal */
const BODY_CLIPS = ['Idle', 'Run', 'Walk', 'Hurt', 'Death', 'Dash'] as const;
/** body clips whose every frame must draw something (a blank required frame is an invisible hero) */
const OPAQUE_CLIPS = new Set(['Idle', 'Run', 'Walk', 'Hurt', 'Dash', 'Transform']);
export interface VerifyOptions {
  publicRoot?: string;
  /** clips the consumers require for one form, beyond BODY_CLIPS (+ Transform on stage > 0) */
  required?: (hero: string, stage: number) => readonly string[];
  /** outfit ids per hero and which stages they cover (`outfitCovers`) */
  outfits?: readonly { id: string; hero: string }[];
  covers?: (hero: string, stage: number) => boolean;
  /** decode PNG sheets and check that required body frames are not empty (slower) */
  pixels?: boolean;
}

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
/** a manifest-relative sheet path that stays inside the set folder after normalisation, and does not escape through a link */
function safeSheetPath(root: string, folderRel: string, sheet: string): string | null {
  if (!sheet || /^[a-z]+:|^[\\/]/i.test(sheet) || sheet.includes('\\')) return null;
  const rel = posix.normalize(posix.join(folderRel, sheet));
  if (rel.startsWith('..') || !rel.startsWith(`${folderRel}/`)) return null;
  const abs = resolve(root, rel);
  if (!existsSync(abs)) return rel;
  const real = realpathSync(abs),
    base = realpathSync(resolve(root));
  return real.startsWith(base + sep) ? rel : null;
}
function imageSize(file: string): { width: number; height: number; png: boolean } | null {
  const b = readFileSync(file),
    p = pngHeader(b);
  if (p) return { width: p.width, height: p.height, png: true };
  const w = webpSize(b);
  return w ? { ...w, png: false } : null;
}

type SheetSet = { manifest: ClipManifest; folder: string };
function readSet(
  root: string,
  folder: string,
  dir: string,
  push: (clip: string, path: string, expected: string, observed: string) => void,
): SheetSet | null {
  const rel = `art/${folder}/${dir}/manifest.json`;
  if (!exactCase(root, rel)) {
    push('*', rel, 'an existing manifest with exact case', 'missing');
    return null;
  }
  let m: ClipManifest;
  try {
    m = JSON.parse(readFileSync(join(root, rel), 'utf8'));
  } catch (e) {
    push('*', rel, 'valid JSON', String(e).slice(0, 80));
    return null;
  }
  if (m.direction !== dir) push('*', rel, `direction ${dir}`, String(m.direction));
  if (!(m.frame_width > 0 && m.frame_height > 0) || !Array.isArray(m.origin_px) || m.origin_px.length !== 2)
    push('*', rel, 'a positive shared frame and a 2-number origin', `${m.frame_width}x${m.frame_height} @ ${String(m.origin_px)}`);
  if (!m.animations || typeof m.animations !== 'object' || Array.isArray(m.animations)) {
    push('*', rel, 'an animations object', typeof m.animations);
    return null;
  }
  return { manifest: m, folder: `art/${folder}/${dir}` };
}
function checkClips(
  root: string,
  s: SheetSet,
  pixels: boolean,
  push: (clip: string, path: string, expected: string, observed: string) => void,
  sizes?: Map<string, string>,
) {
  const mRel = `${s.folder}/manifest.json`;
  for (const [clip, a] of Object.entries(s.manifest.animations)) {
    for (const msg of clipIssues(s.manifest, clip)) {
      const [, rest] = msg.split(/: (.*)/s);
      const [exp, obs] = rest.split(/, observed /);
      push(clip, mRel, exp.replace(/^expected /, ''), obs ?? '-');
    }
    if (typeof a.sheet !== 'string') continue;
    const rel = safeSheetPath(root, s.folder, a.sheet);
    if (!rel) {
      push(clip, mRel, 'a sheet path inside the set folder', a.sheet);
      continue;
    }
    if (!exactCase(root, rel)) {
      push(clip, rel, 'an existing sheet with exact case', 'missing');
      continue;
    }
    const sz = imageSize(join(root, rel));
    if (!sz) {
      push(clip, rel, 'a PNG or WebP image', 'unreadable header');
      continue;
    }
    const g = clipGeometry(s.manifest, a);
    if (!(g.w > 0 && g.h > 0 && a.frames > 0)) continue;
    const cells = clipCells(sz.width, sz.height, g, a.frames);
    if (!cells.fits) push(clip, rel, `${a.frames} cells of ${g.w}x${g.h} (${cells.cols} per row)`, `${sz.width}x${sz.height}`);
    sizes?.set(clip, `${sz.width}x${sz.height}`);
    if (pixels && sz.png && cells.fits && OPAQUE_CLIPS.has(clip)) {
      let img: ReturnType<typeof decodePng>;
      try {
        img = decodePng(readFileSync(join(root, rel)));
      } catch (e) {
        push(clip, rel, 'a decodable PNG', String(e).slice(0, 60));
        continue;
      }
      for (let i = 0; i < a.frames; i++) {
        const x0 = (i % cells.cols) * g.w,
          y0 = Math.floor(i / cells.cols) * g.h;
        let n = 0;
        for (let y = y0; y < y0 + g.h && n < 16; y++)
          for (let x = x0; x < x0 + g.w; x++) if (img.data[(y * img.width + x) * 4 + 3] > 24 && ++n >= 16) break;
        if (n < 16) push(clip, rel, `frame ${i} to draw the body`, 'an empty (transparent) frame');
      }
    }
  }
}

export function verifyVisualAssets(defs: readonly CharacterDef[], o: VerifyOptions = {}): VisualIssue[] {
  const root = o.publicRoot ?? 'public',
    out: VisualIssue[] = [];
  for (const c of defs)
    for (const f of c.forms)
      for (const dir of DIRS) {
        const form = f.animFolder,
          push = (clip: string, path: string, expected: string, observed: string) =>
            out.push({ owner: c.id, form, dir, clip, path, expected, observed });
        const s = readSet(root, form, dir, push);
        if (!s) continue;
        for (const r of new Set([...BODY_CLIPS, ...(f.stage > 0 ? ['Transform'] : []), ...(o.required?.(c.id, f.stage) ?? [])]))
          if (!s.manifest.animations[r]) push(r, `${s.folder}/manifest.json`, `required clip ${r}`, 'absent');
        const baseSizes = new Map<string, string>();
        checkClips(root, s, !!o.pixels, push, baseSizes);
        for (const fit of o.outfits ?? []) {
          if (fit.hero !== c.id || !(o.covers?.(c.id, f.stage) ?? false)) continue;
          const opush = (clip: string, path: string, expected: string, observed: string) =>
            out.push({ owner: `${c.id}:${fit.id}`, form, dir, clip, path, expected, observed });
          const os = readSet(root, `outfits/${fit.id}/${form}`, dir, opush);
          if (!os) continue;
          const oSizes = new Map<string, string>();
          checkClips(root, os, false, opush, oSizes);
          for (const [clip, a] of Object.entries(s.manifest.animations)) {
            const b = os.manifest.animations[clip],
              mRel = `${os.folder}/manifest.json`;
            if (!b) {
              opush(clip, mRel, `the base clip ${clip} (an outfit re-colours every base clip)`, 'absent');
              continue;
            }
            const ga = clipGeometry(s.manifest, a),
              gb = clipGeometry(os.manifest, b);
            if (a.frames !== b.frames || ga.w !== gb.w || ga.h !== gb.h || ga.ox !== gb.ox || ga.oy !== gb.oy)
              opush(
                clip,
                mRel,
                `the base geometry ${a.frames} x ${ga.w}x${ga.h} @ ${ga.ox},${ga.oy}`,
                `${b.frames} x ${gb.w}x${gb.h} @ ${gb.ox},${gb.oy}`,
              );
            if (JSON.stringify(a.events ?? {}) !== JSON.stringify(b.events ?? {}) || a.fps !== b.fps || a.loop !== b.loop)
              opush(
                clip,
                mRel,
                `the base timing (fps ${a.fps}, loop ${a.loop}, events ${JSON.stringify(a.events ?? {})})`,
                `fps ${b.fps}, loop ${b.loop}, events ${JSON.stringify(b.events ?? {})}`,
              );
            if (baseSizes.get(clip) && oSizes.get(clip) && baseSizes.get(clip) !== oSizes.get(clip))
              opush(clip, `${os.folder}/${b.sheet}`, `the base sheet size ${baseSizes.get(clip)}`, oSizes.get(clip)!);
          }
          for (const clip of Object.keys(os.manifest.animations))
            if (!s.manifest.animations[clip])
              opush(clip, `${os.folder}/manifest.json`, 'only clips the base set has', `extra clip ${clip}`);
        }
      }
  for (const fit of o.outfits ?? []) {
    const dirAbs = join(root, 'art', 'outfits', fit.id);
    if (!existsSync(dirAbs))
      out.push({
        owner: fit.hero,
        form: '*',
        dir: '*',
        clip: '*',
        path: `art/outfits/${fit.id}`,
        expected: 'the outfit set folder',
        observed: 'missing',
      });
  }
  return out;
}

/** Companion bodies for every published hero: the growth-stage manifest entries (Stage I a 4x3 grid, evolved stages 4x4 with greet/happy/rest/turn),
 *  one sheet per hero form and stage whose size holds the grid, a pivot inside the cell, the spirit-armour pair of evolved stages, and the registry's
 *  appearance sheet names agreeing with the bonds naming (`<id>_f<form>`), so the two resolvers cannot drift. WebP sheets are checked by header. */
export function verifyCompanions(defs: readonly CharacterDef[], publicRoot = 'public'): VisualIssue[] {
  const out: VisualIssue[] = [],
    manRel = 'art/fam/manifest.json';
  let man: Record<string, { fw: number; fh: number; cols: number; rows: number; px: number; py: number }>;
  try {
    man = JSON.parse(readFileSync(join(publicRoot, manRel), 'utf8'));
  } catch (e) {
    return [{ owner: '*', form: '*', dir: '*', clip: '*', path: manRel, expected: 'valid JSON', observed: String(e).slice(0, 60) }];
  }
  for (const c of defs) {
    const id = c.companion.id,
      push = (form: string, clip: string, path: string, expected: string, observed: string) =>
        out.push({ owner: `${c.id}:${id}`, form, dir: '-', clip, path, expected, observed });
    c.companion.appearances.forEach((a, i) => {
      if (a.sheet !== `${id}_f${i}`)
        push(
          a.form,
          'appearance',
          'characters/packages',
          `sheet ${id}_f${i} (bonds names the stage I body by family and form index)`,
          a.sheet,
        );
    });
    for (const stage of [1, 2, 3] as const) {
      const key = stage === 1 ? id : `${id}_s${stage}`,
        g = man[key],
        rows = stage === 1 ? 3 : 4;
      if (!g) {
        push(`stage ${stage}`, 'manifest', manRel, `entry ${key}`, 'absent');
        continue;
      }
      if (!(g.fw > 0 && g.fh > 0) || g.cols !== 4 || g.rows !== rows)
        push(`stage ${stage}`, 'manifest', manRel, `${key}: positive cells in a 4x${rows} grid`, `${g.fw}x${g.fh} in ${g.cols}x${g.rows}`);
      if (!(g.px >= 0 && g.px <= g.fw && g.py >= 0 && g.py <= g.fh))
        push(`stage ${stage}`, 'manifest', manRel, `${key}: pivot inside the ${g.fw}x${g.fh} cell`, `${g.px},${g.py}`);
      for (let f = 0; f < c.forms.length; f++) {
        const rel = stage === 1 ? `art/fam/${id}_f${f}.webp` : `art/fam/${id}_s${stage}_f${f}.webp`;
        if (!exactCase(publicRoot, rel)) {
          push(`stage ${stage} form ${f}`, 'body', rel, 'an existing sheet with exact case', 'missing');
          continue;
        }
        const sz = imageSize(join(publicRoot, rel));
        if (!sz) {
          push(`stage ${stage} form ${f}`, 'body', rel, 'a PNG or WebP image', 'unreadable header');
          continue;
        }
        if (sz.width < g.cols * g.fw || sz.height < g.rows * g.fh)
          push(`stage ${stage} form ${f}`, 'body', rel, `${g.cols}x${g.rows} cells of ${g.fw}x${g.fh}`, `${sz.width}x${sz.height}`);
      }
      if (stage > 1)
        for (const kind of ['armor', 'wrap']) {
          const rel = `art/fam/spirit_${id}_s${stage}_${kind}.webp`;
          if (!exactCase(publicRoot, rel)) push(`stage ${stage}`, `spirit ${kind}`, rel, 'an existing image with exact case', 'missing');
          else if (!imageSize(join(publicRoot, rel)))
            push(`stage ${stage}`, `spirit ${kind}`, rel, 'a PNG or WebP image', 'unreadable header');
        }
    }
  }
  return out;
}
