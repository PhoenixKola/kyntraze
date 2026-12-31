/** Bodies of the Rift host: eight drawn frames on one canvas per enemy, so the feet stay on the ground line in every pose. */
import type Phaser from 'phaser';
import type { Enemy } from '../../../sim/GameState';
import { ENEMIES, type MobKind } from '../../../content/enemies';
import { applyFlash, armFlash, flashLevel, tickFlash } from '../hitFlash';
import type { B22Overlay } from '../realmWorld';
import { RIFT_CUT } from './RiftFx';

const CALLS = new Set(['pulse_mender', 'null_herald']);
/** Where the soles are, and the y of the head for the health bar. */
export const riftFeet = (e: Enemy) => e.y + e.radius * 0.6 + 4;

export function riftBody(ov: B22Overlay, g: Phaser.GameObjects.Graphics, e: Enemy, flash: boolean) {
  const cut = RIFT_CUT[e.kind],
    base = e.kind as string,
    under = !!e.ex?.under,
    pp = ov.prevPos.get(e.id),
    moved = !!pp && Math.hypot(e.x - pp.x, e.y - pp.y) > 0.3,
    channel = (e.ex?.dome ?? 0) > 0 || (e.ex?.teth ?? 0) > 0;
  ov.prevPos.set(e.id, { x: e.x, y: e.y });
  const f =
    e.mode === 'intro'
      ? 5
      : flash && e.mode !== 'strike' && e.mode !== 'recover' && !channel
        ? 6
        : e.mode === 'windup' || (channel && CALLS.has(base) && Math.floor(ov.clock * 2.4) % 2 === 0)
          ? 4
          : e.mode === 'strike' || channel
            ? 5
            : e.mode === 'recover'
              ? 7
              : moved || cut.hover
                ? Math.floor(ov.clock * (e.radius < 14 ? 13 : 8) + e.id) % 4
                : 0;
  let key = `b22-${base}_f${f}`;
  if (!ov.scene.textures.exists(key)) key = `b22-${base}`;
  if (!ov.scene.textures.exists(key)) return false;
  let im = ov.imgs.get(e.id);
  if (!im) {
    im = ov.scene.add.image(e.x, e.y, key);
    ov.imgs.set(e.id, im);
  }
  im.setData('k', base);
  ov.used.add(e.id);
  const t = ov.clock + e.id * 1.7,
    feet = riftFeet(e);
  let sx = 1,
    sy = 1,
    oy = cut.hover ? -cut.hover * cut.k - 3 + Math.sin(t * 2.6) * 3 : 0,
    rot = 0;
  if (e.mode === 'windup') {
    const w = ENEMIES[e.kind as MobKind].attack.windup,
      u = Math.min(1, Math.max(0, 1 - e.modeT / w));
    sy = 1 - 0.09 * u;
    sx = 1 + 0.07 * u;
    rot = -e.aimX * 0.07 * u;
  } else if (e.mode === 'strike' && !channel) {
    const u = Math.min(1, Math.max(0, e.modeT / ENEMIES[e.kind as MobKind].attack.strike));
    sy = 1 + 0.1 * u;
    sx = 1 - 0.05 * u;
    rot = e.aimX * 0.1 * u;
  } else if (e.mode === 'intro') {
    rot = t * 9;
    oy = -Math.sin(Math.min(1, Math.max(0, e.modeT / 0.4)) * Math.PI) * 34;
  } else if (!moved && !cut.hover) {
    sx = 1 + 0.018 * Math.sin(t * 3);
    sy = 1 - 0.018 * Math.sin(t * 3);
  }
  const shake = flash ? Math.sin(ov.clock * 60) * 2 : 0;
  im.setTexture(key)
    .setOrigin(0.5, cut.ground / cut.h)
    .setPosition(e.x + shake, feet + oy)
    .setDisplaySize(cut.w * cut.k * sx, cut.h * cut.k * sy)
    .setRotation(rot)
    .setFlipX(e.aimX < 0)
    .setDepth(6.4 + e.y * 1e-5)
    .setVisible(!under)
    .setAlpha(1);
  let ft = ov.flashes.get(e.id);
  if (!ft) {
    ft = { flash: 0, flashGap: 0, flashK: 0 };
    ov.flashes.set(e.id, ft);
  }
  if (flash) armFlash(ft, e.stagger > 0);
  tickFlash(ft, 1 / 60);
  applyFlash(im, f === 6 ? 0 : flashLevel(ft));
  if (under) return true;
  const w = Math.max(26, e.radius * 2.2),
    y = feet - cut.body * cut.k - 12 - (cut.hover ? cut.hover * cut.k : 0),
    part = Math.max(0, e.hp / e.maxHp);
  g.fillStyle(0x07060d, 0.85).fillRect(e.x - w / 2 - 1, y - 1, w + 2, 6);
  g.fillStyle(parseInt(ENEMIES[e.kind as MobKind].accent.slice(1), 16), 1).fillRect(e.x - w / 2, y, w * part, 4);
  return true;
}
