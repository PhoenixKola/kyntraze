import { TAU } from '../../../core/Math';
import Phaser from 'phaser';

/** Kai effect materials drawn once into canvas textures (white, alpha-shaped; colour comes from tint) and sampled LINEAR so rims and gradients stay smooth while actors keep the global pixel-art sampling.
 *  Built on first use per game (the texture manager outlives scenes); nothing here runs per frame. */
type Ctx = CanvasRenderingContext2D;
/** small deterministic hash: texture noise is identical on every machine and never touches any game RNG */
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx, w: number, h: number) => void) {
  if (scene.textures.exists(key)) return;
  const cv = scene.textures.createCanvas(key, w, h);
  const c = cv?.getContext();
  if (!cv || !c) return;
  draw(c, w, h);
  cv.refresh();
  cv.setFilter(Phaser.Textures.FilterMode.LINEAR);
}
const rgba = (a: number) => `rgba(255,255,255,${Math.max(0, Math.min(1, a)).toFixed(4)})`;
function radial(c: Ctx, cx: number, cy: number, r: number, stops: [number, number][]) {
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, a] of stops) g.addColorStop(o, rgba(a));
  c.fillStyle = g;
  c.beginPath();
  c.arc(cx, cy, r, 0, TAU);
  c.fill();
}
function ringStroke(c: Ctx, cx: number, cy: number, r: number, lw: number, a: number, a0 = 0, a1 = TAU) {
  c.strokeStyle = rgba(a);
  c.lineWidth = lw;
  c.beginPath();
  c.arc(cx, cy, r, a0, a1);
  c.stroke();
}
/** a stroke whose alpha tapers to 0 at both ends (drawn as short pieces) */
function taperArc(c: Ctx, cx: number, cy: number, r: number, a0: number, a1: number, lw: number, peak: number, n = 24) {
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const u0 = i / n,
      u1 = (i + 1) / n,
      k = Math.sin((Math.PI * (u0 + u1)) / 2);
    c.strokeStyle = rgba(peak * k);
    c.lineWidth = lw * (0.35 + 0.65 * k);
    c.beginPath();
    c.arc(cx, cy, r, a0 + (a1 - a0) * u0, a0 + (a1 - a0) * u1 + 0.002);
    c.stroke();
  }
}

/** Texture keys (all white). Rims/rings: radius of the bright line = RIM_R[key] px; scale a sprite by r / RIM_R to put the line on a sim radius. */
export const KX = {
  glow: 'kx-glow',
  disc: 'kx-disc',
  rimS: 'kx-rim-s',
  rimM: 'kx-rim-m',
  rimL: 'kx-rim-l',
  arcs: 'kx-arcs',
  ticks: 'kx-ticks',
  edge: 'kx-edge',
  film: 'kx-film',
  flow: 'kx-flow',
  sweep: 'kx-sweep',
  gate: 'kx-gate',
  node: 'kx-node',
  streak: 'kx-streak',
  spark: 'kx-spark',
  petal: 'kx-petal',
  crescent: 'kx-crescent',
  seam: 'kx-seam',
  spiral: 'kx-spiral',
  lens: 'kx-lens',
  shock: 'kx-shock',
  flame: 'kx-flame',
  bolt: 'kx-bolt',
  orb: 'kx-orb',
  band: 'kx-band',
  seal: 'kx-seal',
  furnace: 'kx-furnace',
  shard: 'kx-shard',
  claw: 'kx-claw',
  wisp: 'kx-wisp',
  fracture: 'kx-fracture',
  wedge: 'kx-wedge',
  dash: 'kx-dash',
  beam: 'kx-beam',
  riftShell: 'kx-rift-shell',
  riftBody: 'kx-rift-body',
  riftCore: 'kx-rift-core',
  riftSplit: 'kx-rift-split',
  tailBody: 'kx-tail-body',
  tailGlow: 'kx-tail-glow',
} as const;
export const RIM_R: Record<string, number> = {
  [KX.rimS]: 60,
  [KX.rimM]: 124,
  [KX.rimL]: 250,
  [KX.arcs]: 120,
  [KX.ticks]: 120,
  [KX.lens]: 120,
  [KX.shock]: 124,
  [KX.seal]: 120,
  [KX.furnace]: 248,
  [KX.disc]: 128,
};
/** the rim texture whose native line width reads ~2.5 px at this on-screen radius */
export const rimFor = (r: number) => (r < 90 ? KX.rimS : r < 180 ? KX.rimM : KX.rimL);

export function ensureKaiTextures(scene: Phaser.Scene) {
  // Stillfire incarnation tails (drawn on a Rope, root at x = 0, tip at x = w; the width taper is geometry). Glow: a soft cross-section only.
  make(scene, KX.tailGlow, 64, 64, c => {
    for (let y = 0; y < 64; y++) {
      const v = (y + 0.5) / 32 - 1;
      c.fillStyle = rgba(Math.exp(-((v / 0.5) ** 2)) * (1 - v * v));
      c.fillRect(0, y, 64, 1);
    }
  });
  // body: translucent energy fill, brighter rims (the cloak outline) and long wavering streaks that run root to tip
  make(scene, KX.tailBody, 256, 64, c => {
    const img = c.createImageData(256, 64);
    for (let x = 0; x < 256; x++) {
      const t = x / 256;
      for (let y = 0; y < 64; y++) {
        const v = (y + 0.5) / 32 - 1,
          av = Math.abs(v),
          edge = av > 0.97 ? 0 : Math.min(1, (1 - av) / 0.08);
        let a = 0.2 + 0.12 * (1 - av * av) + 0.8 * Math.exp(-(((av - 0.84) / 0.07) ** 2));
        for (let k = 0; k < 5; k++) {
          const c0 = -0.6 + k * 0.3 + 0.12 * Math.sin(t * TAU * (1 + k * 0.5) + k * 1.7),
            w = 0.035 + 0.02 * hash(k);
          a += 0.22 * Math.exp(-(((v - c0) / w) ** 2)) * (0.5 + 0.5 * Math.sin(t * TAU * (2 + k) + k));
        }
        const i = (y * 256 + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(255 * Math.min(1, a) * edge);
      }
    }
    c.putImageData(img, 0, 0);
  });
  make(scene, KX.glow, 128, 128, c =>
    radial(c, 64, 64, 64, [
      [0, 1],
      [0.18, 0.7],
      [0.45, 0.24],
      [0.75, 0.06],
      [1, 0],
    ]),
  );
  // interior falloff of an area marker: nearly empty centre, rising toward the rim, gone at the rim line (the rim is a separate sprite)
  make(scene, KX.disc, 256, 256, c =>
    radial(c, 128, 128, 128, [
      [0, 0.05],
      [0.55, 0.1],
      [0.85, 0.32],
      [0.97, 0.55],
      [1, 0],
    ]),
  );
  for (const [k, S, lw] of [
    [KX.rimS, 128, 2.4],
    [KX.rimM, 256, 2.6],
    [KX.rimL, 512, 3.2],
  ] as const)
    make(scene, k, S, S, c => {
      const r = RIM_R[k];
      ringStroke(c, S / 2, S / 2, r, lw * 4, 0.1);
      ringStroke(c, S / 2, S / 2, r, lw * 2, 0.25);
      ringStroke(c, S / 2, S / 2, r, lw, 1);
    });
  // four tapered arc segments: the energy accents on a rim, the broken ring of an endpoint
  make(scene, KX.arcs, 256, 256, c => {
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + 0.2;
      taperArc(c, 128, 128, 120, a, a + 0.95, 7, 0.22);
      taperArc(c, 128, 128, 120, a, a + 0.95, 2.6, 1);
    }
  });
  make(scene, KX.ticks, 256, 256, c => {
    c.lineCap = 'round';
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48,
        long = i % 4 === 0,
        r0 = long ? 104 : 112;
      c.strokeStyle = rgba(long ? 0.95 : 0.55);
      c.lineWidth = long ? 2.4 : 1.4;
      c.beginPath();
      c.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
      c.lineTo(128 + Math.cos(a) * 122, 128 + Math.sin(a) * 122);
      c.stroke();
    }
  });
  // lane edge: a fine engraved line with soft light either side (tiles horizontally)
  make(scene, KX.edge, 64, 16, c => {
    for (let y = 0; y < 16; y++) {
      const d = Math.abs(y + 0.5 - 8);
      c.fillStyle = rgba(d < 1.2 ? 1 : 0.55 * Math.exp(-((d - 1) ** 2) / 6));
      c.fillRect(0, y, 64, 1);
    }
  });
  // lane film: translucent interior, denser toward the edges
  make(scene, KX.film, 32, 64, c => {
    for (let y = 0; y < 64; y++) {
      const v = Math.abs((y + 0.5) / 32 - 1);
      c.fillStyle = rgba(0.16 + 0.5 * v ** 3);
      c.fillRect(0, y, 32, 1);
    }
  });
  // flow ribbons: fine streaks of varying length, wrapped so the strip tiles
  make(scene, KX.flow, 256, 32, c => {
    for (let i = 0; i < 26; i++) {
      const y = 4 + hash(i) * 24,
        x0 = hash(i + 50) * 256,
        L = 30 + hash(i + 90) * 90,
        a = 0.35 + 0.65 * hash(i + 130),
        lw = 0.8 + hash(i + 170) * 1.4;
      for (const off of [0, -256]) {
        const g = c.createLinearGradient(x0 + off, 0, x0 + off + L, 0);
        g.addColorStop(0, rgba(0));
        g.addColorStop(0.75, rgba(a));
        g.addColorStop(1, rgba(0));
        c.strokeStyle = g;
        c.lineWidth = lw;
        c.beginPath();
        c.moveTo(x0 + off, y);
        c.lineTo(x0 + off + L, y);
        c.stroke();
      }
    }
  });
  make(scene, KX.sweep, 128, 32, c => {
    for (let x = 0; x < 128; x++) {
      const u = x / 127;
      c.fillStyle = rgba(u ** 3 * Math.exp(-((1 - u) ** 2) * 2) * (x > 122 ? (127 - x) / 5 : 1));
      c.fillRect(x, 0, 1, 32);
    }
  });
  // endpoint gate: a broken curved cap facing back toward the origin
  make(scene, KX.gate, 64, 128, c => {
    taperArc(c, -40, 64, 80, -0.78, -0.1, 8, 0.25);
    taperArc(c, -40, 64, 80, 0.1, 0.78, 8, 0.25);
    taperArc(c, -40, 64, 80, -0.78, -0.1, 2.6, 1);
    taperArc(c, -40, 64, 80, 0.1, 0.78, 2.6, 1);
    radial(c, 40, 64, 6, [
      [0, 1],
      [1, 0],
    ]);
  });
  // origin node: a four-point star over a soft core
  make(scene, KX.node, 64, 64, c => {
    radial(c, 32, 32, 30, [
      [0, 0.9],
      [0.25, 0.4],
      [1, 0],
    ]);
    c.fillStyle = rgba(1);
    for (const [ax, ay] of [
      [1, 0],
      [0, 1],
    ]) {
      c.beginPath();
      c.moveTo(32 - ax * 30, 32 - ay * 30);
      c.lineTo(32 + ay * 2.2, 32 + ax * 2.2);
      c.lineTo(32 + ax * 30, 32 + ay * 30);
      c.lineTo(32 - ay * 2.2, 32 - ax * 2.2);
      c.closePath();
      c.fill();
    }
  });
  make(scene, KX.streak, 64, 8, c => {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, rgba(0));
    g.addColorStop(0.8, rgba(0.9));
    g.addColorStop(1, rgba(0));
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(32, 4, 32, 2.6, 0, 0, TAU);
    c.fill();
  });
  make(scene, KX.spark, 32, 32, c => {
    radial(c, 16, 16, 16, [
      [0, 1],
      [0.2, 0.55],
      [1, 0],
    ]);
    c.fillStyle = rgba(0.9);
    c.fillRect(2, 15.4, 28, 1.2);
    c.fillRect(15.4, 2, 1.2, 28);
  });
  // petal / teardrop pointing +x: impact petals, plasma lobes
  make(scene, KX.petal, 64, 32, c => {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, rgba(0));
    g.addColorStop(0.55, rgba(0.85));
    g.addColorStop(1, rgba(0.15));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(2, 16);
    c.bezierCurveTo(26, 2, 50, 3, 62, 16);
    c.bezierCurveTo(50, 29, 26, 30, 2, 16);
    c.fill();
  });
  // crescent cut, convex side toward +y, bright tip at the right end
  make(scene, KX.crescent, 128, 64, c => {
    c.beginPath();
    c.moveTo(4, 30);
    c.quadraticCurveTo(64, 78, 124, 22);
    c.quadraticCurveTo(66, 52, 4, 30);
    c.closePath();
    const g = c.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, rgba(0));
    g.addColorStop(0.45, rgba(0.55));
    g.addColorStop(0.9, rgba(1));
    g.addColorStop(1, rgba(0.4));
    c.fillStyle = g;
    c.fill();
  });
  // space slit: a very thin lens with tapered ends
  make(scene, KX.seam, 128, 16, c => {
    const g = c.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, rgba(0));
    g.addColorStop(0.2, rgba(1));
    g.addColorStop(0.8, rgba(1));
    g.addColorStop(1, rgba(0));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 8);
    c.quadraticCurveTo(64, 2.5, 128, 8);
    c.quadraticCurveTo(64, 13.5, 0, 8);
    c.fill();
  });
  // three tapered spiral arms around an empty centre
  make(scene, KX.spiral, 256, 256, c => {
    c.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++)
      for (let i = 0; i < 60; i++) {
        const u = i / 60,
          a = (arm * TAU) / 3 + u * 4.2,
          r = 26 + u * 96,
          a2 = a + 4.2 / 60,
          r2 = 26 + (u + 1 / 60) * 96,
          k = Math.sin(Math.PI * u);
        c.strokeStyle = rgba(0.95 * k);
        c.lineWidth = 1 + 7 * k * (1 - u * 0.5);
        c.beginPath();
        c.moveTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
        c.lineTo(128 + Math.cos(a2) * r2, 128 + Math.sin(a2) * r2);
        c.stroke();
      }
  });
  // lens: two fine concentric rings and a faint inner veil
  make(scene, KX.lens, 256, 256, c => {
    radial(c, 128, 128, 120, [
      [0, 0],
      [0.7, 0.04],
      [0.98, 0.16],
      [1, 0],
    ]);
    ringStroke(c, 128, 128, 120, 2.2, 1);
    ringStroke(c, 128, 128, 108, 1.2, 0.6);
    ringStroke(c, 128, 128, 120, 7, 0.14);
  });
  // shock ring: a crisp outer front with a soft wake inside it
  make(scene, KX.shock, 256, 256, c => {
    radial(c, 128, 128, 126, [
      [0, 0],
      [0.72, 0],
      [0.92, 0.22],
      [0.985, 0.85],
      [1, 0],
    ]);
    ringStroke(c, 128, 128, 124, 2.4, 1);
  });
  // flame tongue pointing up (-y), bright root, wavy body
  make(scene, KX.flame, 64, 128, c => {
    c.beginPath();
    c.moveTo(32, 124);
    c.bezierCurveTo(4, 110, 10, 70, 26, 44);
    c.bezierCurveTo(34, 30, 30, 14, 36, 2);
    c.bezierCurveTo(46, 26, 58, 60, 52, 92);
    c.bezierCurveTo(50, 110, 42, 122, 32, 124);
    c.closePath();
    const g = c.createLinearGradient(0, 128, 0, 0);
    g.addColorStop(0, rgba(0.95));
    g.addColorStop(0.45, rgba(0.6));
    g.addColorStop(1, rgba(0));
    c.fillStyle = g;
    c.fill();
  });
  make(scene, KX.bolt, 64, 8, c => {
    for (let y = 0; y < 8; y++) {
      const d = Math.abs(y + 0.5 - 4);
      c.fillStyle = rgba(d < 0.9 ? 1 : 0.4 * Math.exp(-((d - 0.9) ** 2) / 1.5));
      c.fillRect(0, y, 64, 1);
    }
  });
  // sphere volume: bright core, a mid band, a thin brighter limb (white; layered with tints / blends by the caller)
  make(scene, KX.orb, 128, 128, c => {
    radial(c, 64, 64, 62, [
      [0, 1],
      [0.22, 0.85],
      [0.5, 0.42],
      [0.82, 0.3],
      [0.93, 0.62],
      [0.98, 0.2],
      [1, 0],
    ]);
  });
  // a curved band across a sphere (half ellipse, fading ends): rotated / squashed it reads as an internal energy band following curvature
  make(scene, KX.band, 128, 128, c => {
    c.save();
    c.translate(64, 64);
    c.scale(1, 0.38);
    taperArc(c, 0, 0, 58, 0.15, Math.PI - 0.15, 5, 0.9, 30);
    c.restore();
  });
  // solar seal: rim, eight molten seams, an inner ring
  make(scene, KX.seal, 256, 256, c => {
    ringStroke(c, 128, 128, 120, 2.6, 1);
    ringStroke(c, 128, 128, 120, 9, 0.16);
    ringStroke(c, 128, 128, 46, 1.6, 0.7);
    c.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + 0.2;
      for (let k = 0; k < 10; k++) {
        const u0 = k / 10,
          u1 = (k + 1) / 10,
          r0 = 52 + u0 * 62,
          r1 = 52 + u1 * 62,
          w = Math.sin((Math.PI * (u0 + u1)) / 2);
        c.strokeStyle = rgba(0.85 * w);
        c.lineWidth = 0.8 + 3.2 * w;
        c.beginPath();
        c.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
        c.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
        c.stroke();
      }
    }
  });
  // furnace etch: a segmented boundary (24 plates), twelve tapered radial seams, an inner collar
  make(scene, KX.furnace, 512, 512, c => {
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24;
      ringStroke(c, 256, 256, 248, 3.2, 1, a + 0.025, a + TAU / 24 - 0.025);
      ringStroke(c, 256, 256, 248, 10, 0.14, a + 0.025, a + TAU / 24 - 0.025);
    }
    ringStroke(c, 256, 256, 226, 1.2, 0.45);
    ringStroke(c, 256, 256, 82, 2, 0.8);
    ringStroke(c, 256, 256, 82, 8, 0.15);
    c.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12 + (hash(i) - 0.5) * 0.12;
      for (let k = 0; k < 14; k++) {
        const u0 = k / 14,
          u1 = (k + 1) / 14,
          w = Math.sin((Math.PI * (u0 + u1)) / 2),
          j = (hash(i * 31 + k) - 0.5) * 0.05;
        c.strokeStyle = rgba(0.9 * w);
        c.lineWidth = 0.8 + 4 * w;
        c.beginPath();
        c.moveTo(256 + Math.cos(a + j) * (92 + u0 * 140), 256 + Math.sin(a + j) * (92 + u0 * 140));
        c.lineTo(256 + Math.cos(a) * (92 + u1 * 140), 256 + Math.sin(a) * (92 + u1 * 140));
        c.stroke();
      }
    }
  });
  // a clean glass shard (long thin triangle)
  make(scene, KX.shard, 32, 16, c => {
    const g = c.createLinearGradient(0, 0, 32, 0);
    g.addColorStop(0, rgba(0.2));
    g.addColorStop(1, rgba(1));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 6);
    c.lineTo(31, 8);
    c.lineTo(0, 10);
    c.closePath();
    c.fill();
  });
  // three parallel curved claw rakes (dragon contact), bright tips at +x
  make(scene, KX.claw, 128, 64, c => {
    for (let i = 0; i < 3; i++) {
      const y = 14 + i * 18;
      c.beginPath();
      c.moveTo(4, y + 6);
      c.quadraticCurveTo(70, y + 14, 124, y - 6);
      c.quadraticCurveTo(70, y + 6, 4, y + 6);
      const g = c.createLinearGradient(0, 0, 128, 0);
      g.addColorStop(0, rgba(0));
      g.addColorStop(0.6, rgba(0.7));
      g.addColorStop(1, rgba(1));
      c.fillStyle = g;
      c.fill();
    }
  });
  // a short soft wisp (aura flow), pointing up
  make(scene, KX.wisp, 32, 96, c => {
    c.beginPath();
    c.moveTo(16, 94);
    c.bezierCurveTo(4, 70, 22, 46, 12, 22);
    c.bezierCurveTo(10, 12, 16, 6, 18, 0);
    c.bezierCurveTo(26, 22, 30, 50, 24, 74);
    c.bezierCurveTo(22, 86, 20, 92, 16, 94);
    const g = c.createLinearGradient(0, 96, 0, 0);
    g.addColorStop(0, rgba(0));
    g.addColorStop(0.3, rgba(0.75));
    g.addColorStop(1, rgba(0));
    c.fillStyle = g;
    c.fill();
  });
  // ground fracture: a few branching cracks from the centre
  make(scene, KX.fracture, 256, 256, c => {
    c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      let a = (i * TAU) / 7 + hash(i) * 0.5,
        x = 128,
        y = 128;
      for (let k = 0; k < 9; k++) {
        const L = 8 + hash(i * 13 + k) * 10,
          w = 2.6 * (1 - k / 9) + 0.5;
        a += (hash(i * 7 + k * 3) - 0.5) * 0.7;
        const nx = x + Math.cos(a) * L,
          ny = y + Math.sin(a) * L;
        c.strokeStyle = rgba(0.9 - k * 0.07);
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(nx, ny);
        c.stroke();
        x = nx;
        y = ny;
      }
    }
  });
  // taper: wide and bright at the origin, narrowing to a point at +x
  make(scene, KX.wedge, 128, 32, c => {
    const g = c.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, rgba(0));
    g.addColorStop(0.08, rgba(0.9));
    g.addColorStop(0.6, rgba(0.35));
    g.addColorStop(1, rgba(0));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 2);
    c.quadraticCurveTo(70, 10, 128, 16);
    c.quadraticCurveTo(70, 22, 0, 30);
    c.closePath();
    c.fill();
  });
  // dashed fine line (tiles horizontally): a secondary envelope, never a hit edge
  make(scene, KX.dash, 32, 8, c => {
    for (let y = 0; y < 8; y++) {
      const d = Math.abs(y + 0.5 - 4);
      const a = d < 0.9 ? 1 : 0.3 * Math.exp(-((d - 0.9) ** 2) / 1.5);
      const g = c.createLinearGradient(0, 0, 32, 0);
      g.addColorStop(0, rgba(0));
      g.addColorStop(0.15, rgba(a));
      g.addColorStop(0.5, rgba(a));
      g.addColorStop(0.65, rgba(0));
      g.addColorStop(1, rgba(0));
      c.fillStyle = g;
      c.fillRect(0, y, 32, 1);
    }
  });
  // beam cross-section (tiles horizontally): a narrow hot core inside a soft envelope
  make(scene, KX.beam, 32, 64, c => {
    for (let y = 0; y < 64; y++) {
      const v = (y + 0.5) / 32 - 1;
      c.fillStyle = rgba(0.85 * Math.exp(-((v / 0.16) ** 2)) + 0.4 * Math.exp(-((v / 0.55) ** 2)) * (1 - v * v));
      c.fillRect(0, y, 32, 1);
    }
  });
  // Silver Rift only (Target C3). Cross-sections tile along the ray; v = -1..1 maps exactly onto the sim's full width, so nothing bright lies outside it.
  // shell: the dark volume behind the light (normal blend), solid to 0.93 of the width and gone at the true edge
  make(scene, KX.riftShell, 32, 64, c => {
    for (let y = 0; y < 64; y++) {
      const v = Math.abs((y + 0.5) / 32 - 1);
      c.fillStyle = rgba(v < 0.86 ? 0.9 : 0.9 * Math.max(0, (1 - v) / 0.14));
      c.fillRect(0, y, 32, 1);
    }
  });
  // body: a lit tube. Filled interior, brighter physical shoulders at ~0.72-0.9 of the width, a crisp falloff at the edge
  make(scene, KX.riftBody, 32, 64, c => {
    for (let y = 0; y < 64; y++) {
      const v = Math.abs((y + 0.5) / 32 - 1),
        sh = Math.exp(-(((v - 0.8) / 0.09) ** 2)),
        fill = 0.42 + 0.16 * (1 - v * v);
      c.fillStyle = rgba(v > 0.985 ? 0 : Math.min(1, fill + 0.62 * sh) * Math.min(1, (1 - v) / 0.06));
      c.fillRect(0, y, 32, 1);
    }
  });
  // core: two rolling plasma filaments with a dark irregular split between them; the split wanders along x and wraps, so a scrolling tile reads as rolling strands
  make(scene, KX.riftCore, 128, 64, c => {
    const img = c.createImageData(128, 64);
    for (let x = 0; x < 128; x++) {
      const t = (x / 128) * TAU,
        gap = 0.1 + 0.05 * Math.sin(t * 2 + 1.3) + 0.03 * Math.sin(t * 5),
        mid = 0.06 * Math.sin(t * 3 + 0.4),
        wa = 0.2 + 0.05 * Math.sin(t * 4 + 2.1),
        wb = 0.2 + 0.05 * Math.sin(t * 3 + 0.7);
      for (let y = 0; y < 64; y++) {
        const v = (y + 0.5) / 32 - 1,
          da = (v - (mid - gap - wa * 0.5)) / (wa * 0.55),
          db = (v - (mid + gap + wb * 0.5)) / (wb * 0.55);
        const a =
          Math.min(1, Math.exp(-da * da) + Math.exp(-db * db) + 0.25 * Math.exp(-((v / 0.7) ** 2))) *
          (Math.abs(v - mid) < gap * 0.6 ? 0.18 : 1);
        const i = (y * 128 + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(255 * a);
      }
    }
    c.putImageData(img, 0, 0);
  });
  // the core's dark split as its own normal-blend layer (same wander as riftCore), so the additive light can never wash it out
  make(scene, KX.riftSplit, 128, 64, c => {
    const img = c.createImageData(128, 64);
    for (let x = 0; x < 128; x++) {
      const t = (x / 128) * TAU,
        gap = 0.1 + 0.05 * Math.sin(t * 2 + 1.3) + 0.03 * Math.sin(t * 5),
        mid = 0.06 * Math.sin(t * 3 + 0.4);
      for (let y = 0; y < 64; y++) {
        const v = (y + 0.5) / 32 - 1,
          d = (v - mid) / (gap * 0.75),
          i = (y * 128 + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(255 * 0.92 * Math.exp(-(d ** 4)));
      }
    }
    c.putImageData(img, 0, 0);
  });
}
