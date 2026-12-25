/** The few small textures the board draws itself (soft light, the rings under units) and the relic icon strip. */
import type Phaser from 'phaser';
import { RELIC } from '../content/relics';

export const TEX = { soft: 'cv-soft', ring: 'cv-ring', ring2: 'cv-ring2', ring3: 'cv-ring3', vig: 'cv-vig', relics: 'cv-relics' } as const;
/** frame order of the strip: file names in order, as build.py lays them out */
export const RELIC_IDS: readonly string[] = Object.keys(RELIC).sort();
function draw(scene: Phaser.Scene, key: string, size: number, f: (c: CanvasRenderingContext2D, r: number) => void) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, size, size);
  if (!t) return;
  f(t.getContext(), size / 2);
  t.refresh();
}
const radial = (c: CanvasRenderingContext2D, r: number, stops: [number, string][]) => {
  const g = c.createRadialGradient(r, r, 0, r, r, r);
  for (const [k, v] of stops) g.addColorStop(k, v);
  c.fillStyle = g;
  c.fillRect(0, 0, r * 2, r * 2);
};
export function makeBoardTextures(scene: Phaser.Scene) {
  draw(scene, TEX.soft, 128, (c, r) =>
    radial(c, r, [
      [0, 'rgba(255,255,255,1)'],
      [0.35, 'rgba(255,255,255,.72)'],
      [0.7, 'rgba(255,255,255,.2)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  draw(scene, TEX.vig, 256, (c, r) =>
    radial(c, r, [
      [0, 'rgba(0,0,0,0)'],
      [0.55, 'rgba(0,0,0,.05)'],
      [1, 'rgba(0,0,0,.75)'],
    ]),
  );
  [TEX.ring, TEX.ring2, TEX.ring3].forEach((key, rank) =>
    draw(scene, key, 256, (c, r) => {
      radial(c, r, [
        [0, 'rgba(255,255,255,.05)'],
        [0.6, 'rgba(255,255,255,.1)'],
        [0.84, 'rgba(255,255,255,.34)'],
        [0.9, 'rgba(255,255,255,0)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
      c.strokeStyle = 'rgba(255,255,255,.95)';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(r, r, r * 0.82, 0, 7);
      c.stroke();
      if (rank > 0) {
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(r, r, r * 0.68, 0, 7);
        c.stroke();
      }
      if (rank > 1) {
        c.fillStyle = '#fff';
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4,
            x = r + Math.cos(a) * r * 0.82,
            y = r + Math.sin(a) * r * 0.82,
            q = r * 0.1;
          c.beginPath();
          c.moveTo(x, y - q);
          c.lineTo(x + q, y);
          c.lineTo(x, y + q);
          c.lineTo(x - q, y);
          c.fill();
        }
      }
    }),
  );
}
