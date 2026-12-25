import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodePng, type Rgba } from '../../characters/png.node';

/** Owner reports (P07): Astra's Idle lifted her feet off the ground, then held a chin-up pose that read as looking upward.
 *  Every Idle frame, in every form and facing, keeps the neutral frame's ground line and its head (1 px breath allowed). */
const ROOT = process.env.ASTRA_IDLE_ROOT ?? 'public/art';
const SETS = ['astra', 'astra-f1', 'astra-f2'].flatMap(f => ['south', 'east', 'north', 'west'].map(d => `${f}/${d}`));
const alpha = (im: Rgba, x: number, y: number) => im.data[(y * im.width + x) * 4 + 3];
function rows(im: Rgba, x0: number, w: number) {
  const r: number[] = [];
  for (let y = 0; y < im.height; y++) {
    for (let x = x0; x < x0 + w; x++)
      if (alpha(im, x, y) > 0) {
        r.push(y);
        break;
      }
  }
  return r;
}
function headMismatch(im: Rgba, w: number, f: number, top: number, bot: number, dy: number) {
  let diff = 0,
    n = 0;
  for (let y = top; y < bot; y++)
    for (let x = 0; x < w; x++) {
      const a = (y * im.width + x) * 4,
        b = ((y + dy) * im.width + f * w + x) * 4;
      if (y + dy < 0 || y + dy >= im.height) continue;
      if (im.data[a + 3] === 0 && im.data[b + 3] === 0) continue;
      n++;
      if (
        Math.abs(im.data[a] - im.data[b]) +
          Math.abs(im.data[a + 1] - im.data[b + 1]) +
          Math.abs(im.data[a + 2] - im.data[b + 2]) +
          Math.abs(im.data[a + 3] - im.data[b + 3]) >
        24
      )
        diff++;
    }
  return diff / Math.max(1, n);
}

describe('P07: Astra Idle keeps her head level and her feet down', () => {
  for (const set of SETS)
    it(set, () => {
      const m = JSON.parse(readFileSync(`${ROOT}/${set}/manifest.json`, 'utf8')) as {
        animations: Record<string, { sheet: string; frames: number; frame_width: number }>;
      };
      const a = m.animations.Idle;
      const im = decodePng(readFileSync(`${ROOT}/${set}/${a.sheet}`));
      const w = a.frame_width;
      const r0 = rows(im, 0, w);
      const top = r0[0],
        ground = r0[r0.length - 1],
        head = top + Math.round((ground - top) * 0.22);
      for (let f = 1; f < a.frames; f++) {
        const r = rows(im, f * w, w);
        expect(r[r.length - 1], `frame ${f} ground line`).toBe(ground);
        const best = Math.min(...[-1, 0, 1].map(dy => headMismatch(im, w, f, top, head, dy)));
        expect(best, `frame ${f} head differs from the neutral pose`).toBeLessThan(0.03);
      }
    });
});
