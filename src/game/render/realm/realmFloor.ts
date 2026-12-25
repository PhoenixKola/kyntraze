/** The baked floor of an arena. */
import type Phaser from 'phaser';
import { type ArenaId, ARENAS } from '../../../content/arenas';
import { RULES } from '../../../core/Rules';

export const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const FLOOR_KEY = 'arena-floor-baked';
/** Baked floor + rim + abyss for a procedural arena. */
export function createRealmFloor(scene: Phaser.Scene, id: ArenaId) {
  const a = ARENAS[id],
    p = a.palette!,
    W = RULES.worldWidth,
    H = RULES.worldHeight;
  if (scene.textures.exists(FLOOR_KEY)) scene.textures.remove(FLOOR_KEY);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  // sky / void beyond the playable edge
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, p.sky);
  sky.addColorStop(1, '#000');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const x = hash(i, 3) * W,
      y = hash(i, 9) * H;
    g.fillStyle = id === 'aetherfall' ? `rgba(255,236,190,${0.15 + hash(i, 5) * 0.4})` : `rgba(140,230,230,${0.1 + hash(i, 5) * 0.4})`;
    g.fillRect(x, y, 2, 2);
  }
  const inset = a.inset - 22,
    S = id === 'aetherfall' ? 96 : 110;
  g.save();
  g.beginPath();
  g.rect(inset, inset, W - inset * 2, H - inset * 2);
  g.clip();
  const tk = `b22-floor_${id}`,
    art = scene.textures.exists(tk) ? (scene.textures.get(tk).getSourceImage() as CanvasImageSource) : null;
  if (art) {
    const T = 256;
    for (let ty = 0; ty * T < H; ty++) for (let tx = 0; tx * T < W; tx++) g.drawImage(art, tx * T, ty * T, T, T);
    g.fillStyle = 'rgba(0,0,0,.18)';
    g.fillRect(0, 0, W, H);
  } else
    for (let ty = 0; ty * S < H; ty++)
      for (let tx = 0; tx * S < W; tx++) {
        const v = hash(tx, ty),
          x = tx * S,
          y = ty * S;
        g.fillStyle = v > 0.5 ? p.floorA : p.floorB;
        g.fillRect(x, y, S, S);
        if (id === 'paradox') {
          const sh = g.createLinearGradient(x, y, x + S, y + S);
          sh.addColorStop(0, 'rgba(111,227,225,0)');
          sh.addColorStop(0.5, `rgba(111,227,225,${0.05 + v * 0.07})`);
          sh.addColorStop(1, 'rgba(111,227,225,0)');
          g.fillStyle = sh;
          g.fillRect(x, y, S, S);
        }
        g.strokeStyle = p.seam;
        g.globalAlpha = 0.65;
        g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, S - 2, S - 2);
        g.globalAlpha = 1;
        if (v > 0.86) {
          g.strokeStyle = 'rgba(0,0,0,.35)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x + v * 60, y);
          g.lineTo(x + S * 0.5, y + S * 0.45);
          g.lineTo(x + S * (v - 0.4), y + S);
          g.stroke();
        }
      }
  // inlay: a ring and a cross through the centre landmark, in the accent colour
  g.strokeStyle = p.accent;
  g.globalAlpha = 0.35;
  g.lineWidth = 3;
  for (const r of [180, 300]) {
    g.beginPath();
    g.arc(W / 2, H / 2, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(W / 2 - 360, H / 2);
  g.lineTo(W / 2 + 360, H / 2);
  g.moveTo(W / 2, H / 2 - 360);
  g.lineTo(W / 2, H / 2 + 360);
  g.stroke();
  g.globalAlpha = 1;
  if (id === 'aetherfall')
    for (const c of a.hazard.cells ?? []) {
      g.strokeStyle = 'rgba(120,100,50,.35)';
      g.setLineDash([10, 8]);
      g.lineWidth = 2;
      g.strokeRect(c.x - c.w / 2 + 6, c.y - c.h / 2 + 6, c.w - 12, c.h - 12);
      g.setLineDash([]);
    }
  if (id === 'paradox')
    for (const f of a.hazard.folds ?? []) {
      g.strokeStyle = p.accent;
      g.globalAlpha = 0.3;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(f.x, f.y, f.r * 0.5, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
  g.restore();
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.hypot(W, H) * 0.52);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, `rgba(0,0,0,${a.shade.vignette * 0.8})`);
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  // rim: a stone / glass lip with a drop shadow into the abyss
  g.strokeStyle = p.rim;
  g.lineWidth = 26;
  g.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  g.strokeStyle = p.accent;
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  g.strokeRect(inset + 14, inset + 14, W - (inset + 14) * 2, H - (inset + 14) * 2);
  g.globalAlpha = 1;
  scene.textures.addCanvas(FLOOR_KEY, cv);
  return scene.add.image(0, 0, FLOOR_KEY).setOrigin(0, 0).setDepth(-20);
}
