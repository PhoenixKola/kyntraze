/** The painted pitch: the stadium plate's own stone, toned down and inlaid with panels, a centre medallion and team ends. Baked once per plate, so a frame only draws one image. */
import { FIELD, GOAL_BOT, GOAL_TOP } from '../core/types';

const K = 1.2, TAU = Math.PI * 2, W = FIELD.w, H = FIELD.h;
interface FloorLook { tone: string; pool: string; seam: string; inlay: string; medal: 'star' | 'crystal' | 'forge' | 'prism'; panel: 'hex' | 'slab' | 'plate' | 'shard' }
const LOOK: Record<string, FloorLook> = {
  aetherfall: { tone: '#46618c', pool: '#ffe2a0', seam: '#f4d58a', inlay: '#ffd987', medal: 'star', panel: 'slab' },
  gloam: { tone: '#8fa9b4', pool: '#7ff5ff', seam: '#8fe9f2', inlay: '#7ff0ff', medal: 'crystal', panel: 'hex' },
  ashen: { tone: '#a89a98', pool: '#ffb070', seam: '#ff9a5a', inlay: '#ffa05c', medal: 'forge', panel: 'plate' },
  paradox: { tone: '#a89ac4', pool: '#e3b0ff', seam: '#d9a6ff', inlay: '#f0c4ff', medal: 'prism', panel: 'shard' },
};
export const floorLook = (arena: string) => LOOK[arena] ?? LOOK.gloam;

function fieldPath(g: CanvasRenderingContext2D) { g.beginPath(); g.roundRect(0, 0, W, H, FIELD.corner); }

function panels(g: CanvasRenderingContext2D, kind: FloorLook['panel']) {
  const poly = (pts: [number, number][], lit: number) => {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.fillStyle = lit > 0 ? `rgba(255,255,255,${lit})` : `rgba(0,0,12,${-lit})`; g.fill(); g.stroke();
  };
  const shade = (i: number, j: number) => (((i * 73 + j * 151) % 7) - 3) * 0.013;
  if (kind === 'hex') {
    const r = 76, dx = r * Math.sqrt(3), dy = r * 1.5;
    for (let j = -1; j * dy < H + r; j++) for (let i = -1; i * dx < W + dx; i++) {
      const cx = i * dx + (j & 1 ? dx / 2 : 0), cy = j * dy;
      poly(Array.from({ length: 6 }, (_, k): [number, number] => [cx + Math.cos(Math.PI / 6 + (k * TAU) / 6) * r, cy + Math.sin(Math.PI / 6 + (k * TAU) / 6) * r]), shade(i + 9, j + 9));
    }
  } else if (kind === 'slab') {
    const w = 160, h = 90;
    for (let j = 0; j * h < H; j++) for (let i = -1; i * w < W; i++) { const x = i * w + (j & 1 ? w / 2 : 0), y = j * h; poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], shade(i + 9, j + 9)); }
  } else if (kind === 'plate') {
    const w = 200, h = 150, c = 26;
    for (let j = 0; j * h < H; j++) for (let i = 0; i * w < W; i++) {
      const x = i * w, y = j * h; poly([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]], shade(i + 9, j + 9));
    }
  } else {
    const w = 160, h = 150;
    for (let j = 0; j * h < H; j++) for (let i = -1; i * w * 0.5 < W; i++) {
      const x = i * w * 0.5, up = (i + j) & 1; poly(up ? [[x, j * h], [x + w, j * h], [x + w / 2, (j + 1) * h]] : [[x + w / 2, j * h], [x + w, (j + 1) * h], [x, (j + 1) * h]], shade(i + 9, j + 9));
    }
  }
}

function medallion(g: CanvasRenderingContext2D, look: FloorLook) {
  g.save(); g.translate(W / 2, H / 2); g.strokeStyle = look.inlay; g.fillStyle = look.inlay; g.lineJoin = 'round';
  const disc = g.createRadialGradient(0, 0, 10, 0, 0, 175); disc.addColorStop(0, 'rgba(4,6,20,0.15)'); disc.addColorStop(1, 'rgba(4,6,20,0.5)');
  g.save(); g.fillStyle = disc; g.beginPath(); g.arc(0, 0, 175, 0, TAU); g.fill(); g.restore();
  const circle = (r: number, w: number, a: number) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  circle(175, 5, 0.55); circle(164, 1.5, 0.5); circle(124, 1.5, 0.45);
  const star = (n: number, R: number, r: number, rot: number) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i & 1 ? r : R; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); };
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, big = i % 4 === 0; g.globalAlpha = big ? 0.6 : 0.35; g.lineWidth = big ? 3 : 1.5; g.beginPath(); g.moveTo(Math.cos(a) * (big ? 142 : 150), Math.sin(a) * (big ? 142 : 150)); g.lineTo(Math.cos(a) * 160, Math.sin(a) * 160); g.stroke(); }
  // each half of a point is lit from one side, so the inlay reads as bevelled metal
  const facets = (n: number, R: number, r: number, rot: number, a: number) => {
    for (let i = 0; i < n * 2; i++) {
      const t = rot + (Math.floor((i + 1) / 2) * TAU) / n, v = rot + ((Math.floor(i / 2) * 2 + 1) * Math.PI) / n;
      g.globalAlpha = i & 1 ? a * 0.45 : a; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(t) * R, Math.sin(t) * R); g.lineTo(Math.cos(v) * r, Math.sin(v) * r); g.closePath(); g.fill();
    }
    g.globalAlpha = Math.min(1, a * 1.5); g.lineWidth = 1.5; star(n, R, r, rot); g.stroke();
  };
  if (look.medal === 'star') { facets(8, 104, 52, Math.PI / 8, 0.2); facets(4, 132, 34, 0, 0.42); }
  else if (look.medal === 'crystal') { facets(6, 116, 60, 0, 0.2); facets(6, 88, 26, Math.PI / 6, 0.4); circle(74, 2, 0.5); }
  else if (look.medal === 'forge') { facets(12, 118, 78, 0, 0.18); facets(3, 108, 30, -Math.PI / 2, 0.4); circle(64, 2.5, 0.55); }
  else { for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * Math.PI) / 8); g.globalAlpha = 0.5 - i * 0.08; g.lineWidth = 2; const q = 84 - i * 3; g.strokeRect(-q, -q, q * 2, q * 2); g.restore(); } facets(4, 112, 28, Math.PI / 4, 0.4); }
  g.restore();
}

function ends(g: CanvasRenderingContext2D, cols: [string, string]) {
  for (const t of [0, 1] as const) {
    const gx = t ? W : 0, d = t ? -1 : 1, col = cols[t];
    g.save();
    const wash = g.createLinearGradient(gx, 0, gx + (d * W) / 2, 0); wash.addColorStop(0, col); wash.addColorStop(1, `${col}00`); g.globalAlpha = 0.3; g.fillStyle = wash; g.fillRect(t ? W / 2 : 0, 0, W / 2, H);
    // chevrons point up the pitch and fade toward midfield
    g.strokeStyle = col; g.lineWidth = 10; g.lineJoin = 'miter';
    for (let i = 0; i < 4; i++) { const x = gx + d * (300 + i * 62); g.globalAlpha = 0.24 - i * 0.05; g.beginPath(); g.moveTo(x, H / 2 - 92); g.lineTo(x + d * 46, H / 2); g.lineTo(x, H / 2 + 92); g.stroke(); }
    // the goal mouth: a lit half disc with ribs
    const y0 = GOAL_TOP - 40, y1 = GOAL_BOT + 40, R = (y1 - y0) / 2, cy = (y0 + y1) / 2, lit = g.createRadialGradient(gx, cy, 10, gx, cy, R);
    lit.addColorStop(0, `${col}aa`); lit.addColorStop(1, `${col}22`); g.globalAlpha = 0.6; g.fillStyle = lit; g.beginPath(); g.arc(gx, cy, R, t ? Math.PI / 2 : -Math.PI / 2, t ? Math.PI * 1.5 : Math.PI / 2); g.fill();
    g.lineWidth = 4; g.globalAlpha = 0.85; g.stroke(); g.lineWidth = 1.5; g.globalAlpha = 0.4; g.beginPath(); g.arc(gx, cy, R - 12, t ? Math.PI / 2 : -Math.PI / 2, t ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
    g.restore();
  }
}

/** the whole pitch, in field units scaled by K; `rect` is where the plate's own floor sits */
export function bakeFloor(arena: string, plate: HTMLImageElement | null, rect: [number, number, number, number], cols: [string, string]): HTMLCanvasElement {
  const look = floorLook(arena), cv = document.createElement('canvas'); cv.width = W * K; cv.height = H * K;
  const g = cv.getContext('2d')!; g.scale(K, K); fieldPath(g); g.clip();
  if (plate) { const [x0, y0, x1, y1] = rect; g.drawImage(plate, x0 * plate.width, y0 * plate.height, (x1 - x0) * plate.width, (y1 - y0) * plate.height, 0, 0, W, H); } else { g.fillStyle = '#26304a'; g.fillRect(0, 0, W, H); }
  g.globalCompositeOperation = 'multiply'; g.fillStyle = look.tone; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(0,0,14,0.34)'; g.lineWidth = 2.5; panels(g, look.panel);
  g.save(); g.translate(1.6, 1.6); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.1; g.strokeStyle = look.seam; g.lineWidth = 1.2; g.fillStyle = 'transparent'; panels(g, look.panel); g.restore();
  ends(g, cols);
  // floodlight pools down the middle, then the pitch falls away toward the walls
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, y, r, a] of [[W * 0.5, H * 0.46, 520, 0.2], [W * 0.2, H * 0.3, 380, 0.1], [W * 0.8, H * 0.3, 380, 0.1]] as const) { const p = g.createRadialGradient(x, y, 0, x, y, r); p.addColorStop(0, look.pool); p.addColorStop(1, `${look.pool}00`); g.globalAlpha = a; g.fillStyle = p; g.fillRect(0, 0, W, H); }
  g.restore();
  medallion(g, look);
  // inlaid border and corner brackets
  g.strokeStyle = look.inlay; g.globalAlpha = 0.5; g.lineWidth = 2; g.beginPath(); g.roundRect(26, 26, W - 52, H - 52, FIELD.corner - 22); g.stroke(); g.globalAlpha = 0.22; g.beginPath(); g.roundRect(36, 36, W - 72, H - 72, FIELD.corner - 30); g.stroke(); g.globalAlpha = 1;
  // wall shade: the rim stands above the floor and the light comes from the top
  g.save(); g.shadowColor = 'rgba(0,0,10,0.9)'; g.shadowBlur = 70 * K; g.shadowOffsetY = 16 * K; g.lineWidth = 40; g.strokeStyle = 'rgba(0,0,10,0.9)'; g.beginPath(); g.roundRect(-20, -20, W + 40, H + 40, FIELD.corner + 14); g.stroke(); g.restore();
  return cv;
}
