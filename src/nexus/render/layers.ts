/** Authored scene layers for the Living Nexus: drawing for the motions a layer descriptor names (content in `../layers.ts`). Pure canvas code: no clocks, no DOM, no allocation per frame beyond what Canvas2D needs. */
import type { LayerDef, Motion } from '../layers';

/** Three incommensurate sines: smooth, never visibly periodic, different for every seed. */
export const wobble = (t: number, seed: number) =>
  Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 1.618 + seed * 2.3) * 0.3 + Math.sin(t * 2.71 + seed * 0.7) * 0.2;
const seedOf = (id: string) => {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 10007;
  return (h / 10007) * Math.PI * 2;
};

export interface Placed {
  x: number;
  y: number;
  depth: number;
}
/** Where an orbiting layer is now and whether it passes in front of its centre (depth > 0) or behind it. */
export function orbitAt(m: Extract<Motion, { kind: 'orbit' }>, cx: number, cy: number, t: number, still: boolean): Placed {
  const a = (still ? 0 : t * m.speed) + m.phase,
    x = cx + Math.cos(a) * m.rx,
    y = cy + Math.sin(a) * m.ry + Math.sin(a + m.phase * 0.5) * (m.lift ?? 0);
  return { x, y, depth: Math.sin(a) };
}

/** Draw one layer. `act` (0..1) is the strength of its moment when the player has just activated it; `still` freezes every motion at a rest pose (reduced effects). */
export function drawLayer(
  g: CanvasRenderingContext2D,
  L: LayerDef,
  img: HTMLImageElement,
  t: number,
  act: number,
  still: boolean,
  alpha = 1,
) {
  const m = L.motion,
    seed = seedOf(L.sync ?? L.id),
    k = L.h / img.height,
    w = img.width * k,
    h = L.h,
    [px, py] = L.pivot ?? [0.5, 1];
  const ox = -w * px,
    oy = -h * py,
    sp = (m && 'speed' in m ? m.speed : 1) * (1 + act * (L.boost ?? 1.5));
  g.save();
  g.globalAlpha = (L.alpha ?? 1) * alpha;
  if (L.add) g.globalCompositeOperation = 'lighter';
  if (L.clipOut) {
    const c = L.clipOut;
    g.beginPath();
    g.rect(-4000, -4000, 9600, 9000);
    g.ellipse(c.cx, c.cy, c.rx, c.ry, 0, 0, Math.PI * 2);
    g.clip('evenodd');
  }
  let x = L.at[0],
    y = L.at[1];
  if (m?.kind === 'orbit') {
    const o = orbitAt(m, x, y, t * (1 + act), still);
    x = o.x;
    y = o.y;
    g.translate(x, y);
    const s = 1 + o.depth * (m.scale ?? 0.12);
    g.scale(s, s);
    g.rotate(still ? seed : t * m.spin + seed);
  } else g.translate(x, y);
  if (L.flip) g.scale(-1, 1);
  if (L.rot) g.rotate(L.rot);
  if (!m) {
    drawFrame(g, img, ox, oy, w, h);
    g.restore();
    return;
  }
  if (still) t = 0;
  switch (m.kind) {
    case 'spin':
      g.rotate(t * sp + seed);
      drawFrame(g, img, ox, oy, w, h);
      break;
    case 'ground':
      g.scale(1, m.squash);
      g.rotate(t * sp + seed);
      drawFrame(g, img, -w / 2, -h / 2, w, h);
      break;
    case 'turn': {
      g.rotate(m.tilt);
      const c = Math.cos(t * sp + seed);
      g.scale(Math.max(0.06, Math.abs(c)), 1);
      drawFrame(g, img, ox, oy, w, h);
      break;
    }
    case 'holo': {
      // one of n projections sharing a slot cycle (n slots per 1/speed seconds each): fades in, turns, flickers, fades out
      const u = (((t * sp - m.i + 0.5) % m.n) + m.n) % m.n,
        vis = u < 1 ? Math.min(1, u / 0.15, (1 - u) / 0.15) : 0;
      if (vis <= 0) break;
      g.globalAlpha *= vis * (0.86 + 0.14 * Math.sin(t * 21 + seed)) * (1 + act * 0.5);
      g.translate(0, Math.sin(t * 1.3) * 3);
      g.scale(0.62 + 0.38 * Math.abs(Math.cos(t * 0.9)), 1);
      drawFrame(g, img, ox, oy, w, h);
      break;
    }
    case 'ring': {
      g.rotate(m.tilt + wobble(t * sp * 0.3, seed) * 0.06);
      if (L.half) {
        g.beginPath();
        g.rect(-w * 2, L.half === 'back' ? -h * 2 : 0, w * 4, h * 2);
        g.clip();
      }
      g.scale(1, m.squash);
      g.rotate(t * sp + seed);
      drawFrame(g, img, -w / 2, -h / 2, w, h);
      break;
    }
    case 'bob':
      g.translate(0, wobble(t * sp, seed) * m.amp);
      drawFrame(g, img, ox, oy, w, h);
      break;
    case 'swing':
      g.rotate(wobble(t * sp, seed) * m.amp);
      drawFrame(g, img, ox, oy, w, h);
      break;
    case 'sway':
      g.transform(1, 0, wobble(t * sp, seed) * m.amp, 1, 0, 0);
      drawFrame(g, img, ox, oy, w, h);
      break;
    case 'glow':
      g.globalAlpha *= m.min + (m.max - m.min) * (0.5 + 0.5 * wobble(t * sp, seed)) + act * 0.4;
      drawFrame(g, img, ox, oy, w, h);
      break;
    case 'flame': {
      const f = wobble(t * sp * 3, seed),
        s = 1 + f * 0.09 + act * 0.25;
      g.globalAlpha *= 0.78 + 0.22 * wobble(t * sp * 5, seed + 1);
      g.transform(1, 0, wobble(t * sp * 2, seed + 2) * 0.12, 1, 0, 0);
      g.scale(1 - f * 0.04, s);
      drawFrame(g, img, ox, oy, w, h);
      break;
    }
    case 'drift':
      g.translate(wobble(t * sp * 0.2, seed) * m.range, 0);
      drawFrame(g, img, ox, oy, w, h);
      break;
    case 'hang':
      cloth(g, img, ox, oy, w, h, t * sp, seed, m.amp, 'down');
      break;
    case 'flag':
      cloth(g, img, ox, oy, w, h, t * sp, seed, m.amp, 'across');
      break;
    case 'scroll': {
      const v = (((t * sp * m.vy) % h) + h) % h;
      g.beginPath();
      g.rect(ox, oy, w, h);
      g.clip();
      drawFrame(g, img, ox, oy + v - h, w, h);
      drawFrame(g, img, ox, oy + v, w, h);
      break;
    }
    case 'orbit':
      drawFrame(g, img, ox, oy, w, h);
      break;
  }
  g.restore();
}
function drawFrame(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  g.drawImage(img, x, y, w, h);
}

/** Cloth as strips: a hanging banner waves down its length (anchored along the top edge); a flag waves across its width (anchored at the pole). The wave travels and grows away from the anchor. */
const STRIPS = 14;
function cloth(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  seed: number,
  amp: number,
  dir: 'down' | 'across',
) {
  const iw = img.width,
    ih = img.height;
  for (let i = 0; i < STRIPS; i++) {
    const f0 = i / STRIPS,
      f1 = (i + 1) / STRIPS,
      reach = (f0 + f1) / 2,
      wave = Math.sin(t * 2.2 - reach * 5.5 + seed) * 0.7 + Math.sin(t * 3.7 - reach * 8 + seed * 1.7) * 0.3;
    if (dir === 'down') {
      const dx = wave * amp * reach;
      g.drawImage(img, 0, ih * f0, iw, ih * (f1 - f0) + 1, x + dx, y + h * f0, w, h * (f1 - f0) + 1);
    } else {
      const dy = wave * amp * reach,
        sq = 1 - Math.abs(wave) * 0.04 * reach;
      g.drawImage(img, iw * f0, 0, iw * (f1 - f0) + 1, ih, x + w * f0, y + dy + (h * (1 - sq)) / 2, w * (f1 - f0) + 1, h * sq);
    }
  }
}
