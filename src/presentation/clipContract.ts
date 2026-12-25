/** Directional clip-sheet contract shared by every reader of hero/outfit sheet sets (Rush Kai, legacy and registered heroes, other modes, the
 *  asset validators). Pure data rules: no DOM, engine or filesystem. A manifest is one facing; a clip is one horizontal strip (or wrapped grid)
 *  of equal cells; per-clip frame size and origin override the facing's shared frame; events are 0-based frame indices. */
export type ClipFacing = 'south' | 'north' | 'east' | 'west';
export interface ClipInfo {
  sheet: string;
  frames: number;
  fps: number;
  loop: boolean;
  events?: Record<string, number>;
  frame_width?: number;
  frame_height?: number;
  origin_px?: [number, number];
  terminal?: 'once' | 'hold_last_frame';
}
export interface ClipManifest {
  direction: ClipFacing;
  frame_width: number;
  frame_height: number;
  origin_px: [number, number];
  root_motion?: { baked: boolean };
  animations: Record<string, ClipInfo>;
}
export interface ClipGeometry {
  w: number;
  h: number;
  ox: number;
  oy: number;
}
/** the ground-contact point of shipped sprites may sit a few pixels below the last row (Kai Stillfire Apex: 2 px); more than this is a real anchor error */
const FOOT_SLACK = 4;

/** Frame size and ground origin of one clip: the clip's own frame when it carries one, else the facing's shared frame. */
export function clipGeometry(
  m: Pick<ClipManifest, 'frame_width' | 'frame_height' | 'origin_px'>,
  a: Pick<ClipInfo, 'frame_width' | 'frame_height' | 'origin_px'>,
): ClipGeometry {
  const o = a.origin_px ?? m.origin_px;
  return { w: a.frame_width ?? m.frame_width, h: a.frame_height ?? m.frame_height, ox: o[0], oy: o[1] };
}
const pos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const pair = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'number' && Number.isFinite(x));

/** Facing-level rules every reader relies on; throws the first violation as `<kind> manifest <who>: ...` (kind "Kai" or "hero"). */
export function assertClipHeader(raw: unknown, dir: ClipFacing, kind: string, who: string): asserts raw is ClipManifest {
  const m = raw as Partial<ClipManifest> | null,
    label = `${kind} manifest ${who}`,
    bad = (w: string) => new Error(`${kind} manifest: bad ${who} ${w}`);
  if (!m || typeof m !== 'object') throw new Error(`${label}: not an object`);
  if (m.direction !== dir) throw new Error(`${label}: direction is ${String(m.direction)}`);
  if (!pos(m.frame_width)) throw bad('frame_width');
  if (!pos(m.frame_height)) throw bad('frame_height');
  if (!Array.isArray(m.origin_px) || m.origin_px.length !== 2) throw new Error(`${label}: origin_px`);
  if (!pos(m.origin_px[0])) throw bad('origin x');
  if (!pos(m.origin_px[1])) throw bad('origin y');
  if (!m.root_motion || m.root_motion.baked !== false) throw new Error(`${label}: root_motion.baked must be false`);
}
/** Clip-level rules every reader relies on (presence, positive frames/fps, loop flag, complete per-clip frame, Death holds its last frame). */
export function assertClip(m: ClipManifest, clip: string, kind: string, who: string, missing = 'missing'): ClipInfo {
  const a = m.animations?.[clip],
    label = `${kind} manifest ${who}`,
    bad = (w: string) => new Error(`${kind} manifest: bad ${who} ${clip} ${w}`);
  if (!a || typeof a.sheet !== 'string') throw new Error(`${label}: ${missing} ${clip}`);
  if (!pos(a.frames)) throw bad('frames');
  if (!pos(a.fps)) throw bad('fps');
  if (typeof a.loop !== 'boolean') throw new Error(`${label}: ${clip} loop`);
  if (a.frame_width !== undefined) {
    if (!pos(a.frame_width)) throw bad('frame_width');
    if (!pos(a.frame_height)) throw bad('frame_height');
    if (!Array.isArray(a.origin_px) || a.origin_px.length !== 2) throw new Error(`${label}: ${clip} origin_px`);
  }
  if (clip === 'Death' && (a.loop || a.terminal !== 'hold_last_frame')) throw new Error(`${label}: Death must hold its last frame`);
  return a;
}

/** Non-throwing full check of one clip for validators: everything above plus integer event frames inside the clip and a sane origin. */
export function clipIssues(m: ClipManifest, clip: string): string[] {
  const out: string[] = [],
    a = m.animations?.[clip];
  if (!a || typeof a !== 'object') return [`${clip}: expected a clip entry, observed none`];
  if (typeof a.sheet !== 'string' || !a.sheet) out.push(`${clip}: expected a sheet path, observed ${String(a.sheet)}`);
  if (!pos(a.frames) || !Number.isInteger(a.frames))
    out.push(`${clip}: expected a positive integer frame count, observed ${String(a.frames)}`);
  if (!pos(a.fps)) out.push(`${clip}: expected fps > 0, observed ${String(a.fps)}`);
  if (typeof a.loop !== 'boolean') out.push(`${clip}: expected a boolean loop flag, observed ${String(a.loop)}`);
  const hasOwn = a.frame_width !== undefined || a.frame_height !== undefined || a.origin_px !== undefined;
  if (hasOwn && !(pos(a.frame_width) && pos(a.frame_height) && pair(a.origin_px)))
    out.push(
      `${clip}: expected a complete per-clip frame (width, height, origin), observed ${a.frame_width}x${a.frame_height} @ ${String(a.origin_px)}`,
    );
  const g = clipGeometry(m, a);
  // a clip on the facing's shared frame stands on its ground point; a clip with its own tight frame (airborne, layered upper body, knock-back) may leave it below the crop
  if (pos(g.w) && pos(g.h) && (g.ox < 0 || g.ox > g.w || g.oy < 0 || (!hasOwn && g.oy > g.h + FOOT_SLACK)))
    out.push(`${clip}: expected the origin inside the frame (foot slack ${FOOT_SLACK} px), observed ${g.ox},${g.oy} in ${g.w}x${g.h}`);
  if (clip === 'Death' && (a.loop !== false || a.terminal !== 'hold_last_frame'))
    out.push(`Death: expected loop false and terminal hold_last_frame, observed loop ${String(a.loop)} terminal ${String(a.terminal)}`);
  if (a.terminal !== undefined && a.terminal !== 'once' && a.terminal !== 'hold_last_frame')
    out.push(`${clip}: expected terminal once or hold_last_frame, observed ${String(a.terminal)}`);
  if (a.loop === true && a.terminal === 'hold_last_frame') out.push(`${clip}: a looping clip cannot hold its last frame`);
  for (const [ev, f] of Object.entries(a.events ?? {}))
    if (typeof f !== 'number' || !Number.isInteger(f) || f < 0 || (pos(a.frames) && f >= a.frames))
      out.push(`${clip}: event ${ev} expected an integer frame in 0..${(a.frames ?? 1) - 1}, observed ${String(f)}`);
  return out;
}

/** Cells of a clip laid out in its sheet: one row of `frames` cells, or wrapped into rows when the sheet is narrower. */
export function clipCells(sheetW: number, sheetH: number, g: ClipGeometry, frames: number): { cols: number; rows: number; fits: boolean } {
  const cols = Math.max(1, Math.floor(sheetW / g.w)),
    rows = Math.ceil(frames / cols);
  return { cols, rows, fits: sheetW >= g.w && sheetH >= rows * g.h };
}
