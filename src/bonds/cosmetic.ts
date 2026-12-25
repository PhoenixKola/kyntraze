/** P02: the read-only cosmetic adapter the other games use to draw a companion in its chosen growth body. It never touches rules, ids, stats or any
 *  serialised state: it only says which sheet to draw. The choice is VIEWER-LOCAL (read from this device's bond profile): it changes how this player
 *  sees that companion in that mode, never what an opponent sees, and nothing about it is sent over the network. Stage I (or a companion without
 *  growth content, or a form the growth set does not cover) returns null, and the caller keeps its original Stage I art. */
import { bondOfCompanion, type BondStage } from './model';
import { effectiveLook, loadBond } from './profile';

export interface GrowthGeometry {
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  px: number;
  py: number;
}
/** Stage II / III sheet geometry (mirrors public/art/fam/manifest.json; a test keeps the two equal). Frames 0-11 keep the Stage I layout, 12-15 are extra poses. */
export const GROWTH_GEOMETRY: Readonly<Record<string, GrowthGeometry>> = {
  dragon_s2: { fw: 256, fh: 256, cols: 4, rows: 4, px: 114, py: 117 },
  dragon_s3: { fw: 256, fh: 192, cols: 4, rows: 4, px: 123, py: 90 },
  fox_s2: { fw: 256, fh: 192, cols: 4, rows: 4, px: 116, py: 93 },
  fox_s3: { fw: 256, fh: 192, cols: 4, rows: 4, px: 114, py: 94 },
  phoenix_s2: { fw: 256, fh: 144, cols: 4, rows: 4, px: 132, py: 80 },
  phoenix_s3: { fw: 256, fh: 144, cols: 4, rows: 4, px: 133, py: 72 },
  guardian_s2: { fw: 256, fh: 192, cols: 4, rows: 4, px: 128, py: 84 },
  guardian_s3: { fw: 256, fh: 192, cols: 4, rows: 4, px: 128, py: 89 },
  orvath_s2: { fw: 256, fh: 192, cols: 4, rows: 4, px: 129, py: 101 },
  orvath_s3: { fw: 256, fh: 192, cols: 4, rows: 4, px: 125, py: 96 },
};
/** Stage I sheet geometry (the original B37 bodies; same manifest) */
export const STAGE1_GEOMETRY: Readonly<Record<string, GrowthGeometry>> = {
  dragon: { fw: 256, fh: 256, cols: 4, rows: 3, px: 126, py: 122 },
  fox: { fw: 256, fh: 256, cols: 4, rows: 3, px: 120, py: 128 },
  phoenix: { fw: 256, fh: 192, cols: 4, rows: 3, px: 141, py: 92 },
  guardian: { fw: 256, fh: 256, cols: 4, rows: 3, px: 136, py: 116 },
  orvath: { fw: 256, fh: 256, cols: 4, rows: 3, px: 134, py: 128 },
};
/** forms each growth set was drawn for (Kai's dragon follows four forms, the others three) */
const GROWTH_FORMS: Readonly<Record<string, number>> = { dragon: 4, fox: 3, phoenix: 3, guardian: 3, orvath: 3 };

export interface GrowthSheet extends GrowthGeometry {
  companion: string;
  stage: 2 | 3;
  form: number /** a texture-key suffix unique to this stage + form */;
  tag: string /** path under ASSET_BASE (no leading slash) */;
  path: string;
}

/** The sheet for one companion at one stage and owner form, or null when the original Stage I art applies. */
export function growthSheet(companion: string, stage: BondStage, form: number): GrowthSheet | null {
  if (stage < 2 || !bondOfCompanion(companion)) return null;
  const g = GROWTH_GEOMETRY[`${companion}_s${stage}`],
    n = GROWTH_FORMS[companion];
  if (!g || !n) return null;
  const f = Math.max(0, Math.min(n - 1, Math.floor(form)));
  return { ...g, companion, stage: stage as 2 | 3, form: f, tag: `s${stage}-f${f}`, path: `art/fam/${companion}_s${stage}_f${f}.webp` };
}
/** This device's chosen look for a companion. Read once when a match or battle is built (never per frame); a blank or unreadable profile is Stage I. */
export function viewerLook(companion: string): BondStage {
  try {
    return bondOfCompanion(companion) ? effectiveLook(loadBond(), companion) : 1;
  } catch {
    return 1;
  }
}
/** The chosen looks of several companions, read in one pass (one profile read). */
export function viewerLooks(companions: Iterable<string>): Record<string, BondStage> {
  const out: Record<string, BondStage> = {};
  let prof: ReturnType<typeof loadBond> | null = null;
  for (const c of companions) {
    if (c in out) continue;
    try {
      prof ??= loadBond();
      out[c] = bondOfCompanion(c) ? effectiveLook(prof, c) : 1;
    } catch {
      out[c] = 1;
    }
  }
  return out;
}
/** CSS for one frame of a growth (or Stage I) sheet drawn as a background image: frame 0 is the idle pose. */
export function frameStyle(url: string, g: { cols: number; rows: number }, frame = 0): Record<string, string> {
  const c = frame % g.cols,
    r = Math.floor(frame / g.cols);
  return {
    backgroundImage: `url("${url}")`,
    backgroundSize: `${g.cols * 100}% ${g.rows * 100}%`,
    backgroundPosition: `${(c / Math.max(1, g.cols - 1)) * 100}% ${(r / Math.max(1, g.rows - 1)) * 100}%`,
    backgroundRepeat: 'no-repeat',
  };
}
