import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

/** Joint-gap guard for every shipped hero sheet: the same rule as scripts/art/joint_gaps.py (a small see-through slit enclosed by the body,
 *  thin and horizontal, low on the figure = a boot or cuff that does not meet its trouser), so a rebuild that re-cuts parts cannot bring the gaps back. */
const ROOT = 'public/art',
  A_ON = 128,
  MIN_PX = 2,
  MAX_HOLE = 40,
  MAX_H = 2,
  LOW = 0.42;
const SKIP = ['Fly', 'Tx', 'Death', 'RunPunchUpper', 'RunLower'];

function decodeRgbaPng(buf: Buffer): { w: number; h: number; px: Uint8Array } {
  let o = 8,
    w = 0,
    h = 0;
  const idat: Buffer[] = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o),
      type = buf.toString('ascii', o + 4, o + 8),
      data = buf.subarray(o + 8, o + 8 + len);
    o += 12 + len;
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error('sheet is not 8-bit RGBA, non-interlaced');
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  const raw = inflateSync(Buffer.concat(idat)),
    stride = w * 4,
    px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)],
      src = y * (stride + 1) + 1,
      dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? px[dst + x - 4] : 0,
        b = y ? px[dst - stride + x] : 0,
        c = x >= 4 && y ? px[dst - stride + x - 4] : 0,
        v = raw[src + x];
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) {
        const q = a + b - c,
          pa = Math.abs(q - a),
          pb = Math.abs(q - b),
          pc = Math.abs(q - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[dst + x] = (v + p) & 255;
    }
  }
  return { w, h, px };
}

/** Pixels of joint slits in one frame (alpha plane, fw x fh). */
export function slitPixels(alpha: Uint8Array, fw: number, fh: number): number {
  let top = -1,
    bot = -1;
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++)
      if (alpha[y * fw + x] >= A_ON) {
        if (top < 0) top = y;
        bot = y;
        break;
      }
  if (top < 0) return 0;
  const band = top + (bot - top) * (1 - LOW),
    seen = new Uint8Array(fw * fh),
    stack: number[] = [];
  let total = 0;
  for (let i = 0; i < fw * fh; i++) {
    if (seen[i] || alpha[i] >= A_ON) continue;
    let n = 0,
      border = false,
      x0 = fw,
      x1 = -1,
      y0 = fh,
      y1 = -1;
    seen[i] = 1;
    stack.push(i);
    while (stack.length) {
      const k = stack.pop()!,
        x = k % fw,
        y = (k - x) / fw;
      n++;
      if (x === 0 || y === 0 || x === fw - 1 || y === fh - 1) border = true;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const j of [x > 0 ? k - 1 : -1, x < fw - 1 ? k + 1 : -1, y > 0 ? k - fw : -1, y < fh - 1 ? k + fw : -1])
        if (j >= 0 && !seen[j] && alpha[j] < A_ON) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    const hh = y1 - y0 + 1,
      ww = x1 - x0 + 1;
    if (!border && n >= MIN_PX && n <= MAX_HOLE && hh <= MAX_H && ww >= hh && y0 >= band) total += n;
  }
  return total;
}

interface Anim {
  sheet: string;
  frames: number;
  frame_width?: number;
  frame_height?: number;
}
function* heroFrames() {
  for (const set of readdirSync(ROOT, { withFileTypes: true })) {
    if (!set.isDirectory()) continue;
    for (const view of readdirSync(join(ROOT, set.name), { withFileTypes: true })) {
      const mp = join(ROOT, set.name, view.name, 'manifest.json');
      if (!view.isDirectory() || !existsSync(mp)) continue;
      const m = JSON.parse(readFileSync(mp, 'utf8')) as { frame_width?: number; frame_height?: number; animations?: Record<string, Anim> };
      for (const [clip, a] of Object.entries(m.animations ?? {})) {
        if (SKIP.some(s => clip.startsWith(s))) continue;
        const fw = a.frame_width ?? m.frame_width,
          fh = a.frame_height ?? m.frame_height,
          p = join(ROOT, set.name, view.name, a.sheet);
        if (!fw || !fh || !existsSync(p)) continue;
        yield { id: `${set.name}/${view.name}/${clip}`, fw, fh, frames: a.frames, png: p };
      }
    }
  }
}

describe('hero sheets: joint gaps', () => {
  it('finds a cuff slit in a synthetic frame and ignores open concavities', () => {
    const fw = 12,
      fh = 12,
      a = new Uint8Array(fw * fh);
    for (let y = 2; y < 11; y++) for (let x = 3; x < 9; x++) a[y * fw + x] = 255;
    a[9 * fw + 5] = 0;
    a[9 * fw + 6] = 0; // a 2-px slit at the cuff, enclosed by the body
    expect(slitPixels(a, fw, fh)).toBe(2);
    for (let y = 8; y < 11; y++) a[y * fw + 3] = 0; // opened to the outside: a concavity, not a gap
    a[9 * fw + 4] = 0;
    expect(slitPixels(a, fw, fh)).toBe(0);
  });

  it('every shipped hero frame is free of joint slits', () => {
    const bad: string[] = [];
    let checked = 0;
    for (const s of heroFrames()) {
      const { w, px } = decodeRgbaPng(readFileSync(s.png)),
        alpha = new Uint8Array(s.fw * s.fh);
      for (let i = 0; i < s.frames; i++) {
        for (let y = 0; y < s.fh; y++) for (let x = 0; x < s.fw; x++) alpha[y * s.fw + x] = px[(y * w + i * s.fw + x) * 4 + 3];
        checked++;
        const n = slitPixels(alpha, s.fw, s.fh);
        if (n >= MIN_PX) bad.push(`${s.id} #${i}: ${n} px`);
      }
    }
    expect(checked).toBeGreaterThan(15_000);
    expect(bad).toEqual([]);
  }, 180_000);
});
