import Phaser from 'phaser';
import { type ArenaId, ARENAS, PROP_FOOTPRINTS } from '../../../content/arenas';
import { odyTex, ODY_PROP_INDEX } from '../../../odyssey/assets';

export const col = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;
/** Solid props drawn to the exact footprint rect used by collision (so art and collision cannot disagree). */
export class RealmProps {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  constructor(scene: Phaser.Scene, id: ArenaId) {
    const a = ARENAS[id],
      p = a.palette!,
      g = (this.g = scene.add.graphics().setDepth(5));
    for (const s of a.solids) {
      const f = PROP_FOOTPRINTS[s.prop],
        x = s.x,
        y = s.y,
        w = f.w,
        h = f.h,
        tall = Math.min(110, 30 + w * 0.6);
      const base = id === 'aetherfall' ? col('#b9ae8a') : col('#2a2358'),
        top = id === 'aetherfall' ? col('#e3d6a6') : col('#4a3f98'),
        edge = col(p.accent);
      g.fillStyle(0x000000, 0.35);
      g.fillEllipse(x + w / 2, y + h, w * 1.15, h * 0.6);
      const pk =
        id === 'seam' || id === 'archive'
          ? odyTex.prop(id, ODY_PROP_INDEX[s.prop] ?? 0)
          : `b22-prop_${id === 'aetherfall' ? (/plinth|monolith|obelisk/.test(s.prop) ? 1 : 0) : /spire|shard|obelisk/.test(s.prop) ? 2 : 3}`;
      if (scene.textures.exists(pk)) {
        const im = scene.add
          .image(x + w / 2, y + h, pk)
          .setOrigin(0.5, 1)
          .setDepth(5.01 + y * 1e-5);
        im.setDisplaySize(Math.max(w * 1.25, 60), (Math.max(w * 1.25, 60) * im.height) / im.width);
        this.imgs.push(im);
        continue;
      }
      g.fillStyle(base, 1);
      g.fillRect(x, y - tall * 0.35, w, h + tall * 0.35);
      g.fillStyle(top, 1);
      g.fillRect(x, y - tall * 0.35, w, Math.max(8, tall * 0.28));
      if (s.prop.includes('shard') || s.prop.includes('spire') || s.prop.includes('prism')) {
        g.fillStyle(top, 0.9);
        g.fillTriangle(x + 4, y, x + w / 2, y - tall * 1.4, x + w - 4, y);
      }
      g.lineStyle(2, edge, 0.7);
      g.strokeRect(x, y - tall * 0.35, w, h + tall * 0.35);
    }
  }
  destroy() {
    this.g.destroy();
    this.imgs.forEach(i => i.destroy());
  }
}
