import { col } from './RealmProps';
import type Phaser from 'phaser';
import { applyFlash, armFlash, flashLevel, tickFlash } from '../hitFlash';
import type { Enemy } from '../../../sim/GameState';
import { BOSSES } from '../../../content/bosses';
import { isBoss, type BossKind } from '../../../content/enemies';
import { bossDamageLevel } from '../bodyReaction';
import { DANGER, hotOf } from '../teleDraw';
import { isRiftKind } from '../../../content/riftEnemies';
import { riftBody } from './RiftBody';
import type { B22Overlay } from '../realmWorld';

const ACCENT: Record<string, string> = {
  sky_lancer: '#f2d27a',
  halo_scribe: '#ffe9a8',
  citadel_bulwark: '#e6c98a',
  rift_mimic: '#9fe6e0',
  phase_harrier: '#b18cff',
  singularity_husk: '#6a5cff',
  halo_sigil: '#ffe08a',
};

/** The enemies and bosses of the newer arenas. */
export class RealmFoes {
  constructor(private readonly overlay: B22Overlay) {}

  private phaseOf = new Map<number, number>();
  private surge = new Map<number, number>();
  /** Production art: realm enemies and bosses draw an ImageGen sprite when its texture is loaded; the procedural body below stays as the fallback and the gameplay read-outs (shield arcs, reflect rings, hands) are always drawn on top. */
  private artKey(e: Enemy): string | null {
    const role = e.part?.role,
      k =
        role === 'line'
          ? 'choir_0'
          : role === 'cone'
            ? 'choir_1'
            : role === 'ring'
              ? 'choir_2'
              : role === 'anchor'
                ? 'sovpart_0'
                : role === 'arm'
                  ? 'sovpart_1'
                  : role === 'head'
                    ? 'sovpart_2'
                    : role === 'decoy'
                      ? 'regent'
                      : e.kind;
    const key = `b22-${k}`;
    return this.overlay.scene.textures.exists(key) ? key : null;
  }
  private sprite(e: Enemy, flash: boolean): boolean {
    let key = this.artKey(e);
    if (!key) return false;
    const base = key.slice(4),
      cyc = this.overlay.scene.textures.exists(`b22-${base}_f0`); // frame-by-frame cycle: idle/move x4, windup, strike, hurt, death
    if (cyc) {
      const pp = this.overlay.prevPos.get(e.id),
        mvg = !!pp && Math.hypot(e.x - pp.x, e.y - pp.y) > 0.4,
        fr = flash
          ? 6
          : e.mode === 'windup' || e.mode === 'phase'
            ? 4
            : e.mode === 'strike'
              ? 5
              : mvg || e.part
                ? Math.floor(this.overlay.clock * (e.part ? 6 : 8) + e.id) % 4
                : 0;
      key = `b22-${base}_f${fr}`;
      if (!this.overlay.scene.textures.exists(key)) key = `b22-${base}`;
    }
    if (cyc) {
      const fr = flash
        ? 6
        : e.mode === 'windup' || e.mode === 'phase'
          ? 4
          : e.mode === 'strike'
            ? 5
            : this.overlay.prevPos.get(e.id) &&
                Math.hypot(e.x - this.overlay.prevPos.get(e.id)!.x, e.y - this.overlay.prevPos.get(e.id)!.y) > 0.4
              ? Math.floor(this.overlay.clock * 8) % 4
              : 0;
      key = `b22-${e.kind}_f${fr}`;
      if (!this.overlay.scene.textures.exists(key)) key = `b22-${e.kind}`;
    }
    let im = this.overlay.imgs.get(e.id);
    if (!im) {
      im = this.overlay.scene.add.image(e.x, e.y, key).setOrigin(0.5, 0.72);
      this.overlay.imgs.set(e.id, im);
    }
    im.setData('k', base);
    this.overlay.used.add(e.id);
    const boss = isBoss(e.kind as BossKind),
      h = e.radius * (e.part ? 3.2 : boss ? 3.9 : 4.5),
      w = (im.width * h) / im.height,
      t = this.overlay.clock + e.id * 1.7,
      pp = this.overlay.prevPos.get(e.id),
      mv = !!pp && Math.hypot(e.x - pp.x, e.y - pp.y) > 0.4;
    this.overlay.prevPos.set(e.id, { x: e.x, y: e.y });
    // procedural animation on the single-pose sprite: breathing, hop while moving, windup squash, strike stretch, recovery droop, lean into the aim
    let sx = 1 + 0.025 * Math.sin(t * 3),
      sy = 1 - 0.025 * Math.sin(t * 3),
      oy = mv ? -Math.abs(Math.sin(t * 9)) * (boss ? 3 : 4) : Math.sin(t * 2) * (boss ? 1.5 : 2.5),
      rot = Math.max(-0.12, Math.min(0.12, e.aimX * (mv ? 0.06 : 0.02)));
    if (e.mode === 'windup' || e.mode === 'phase') {
      const u = Math.min(1, e.modeT / 0.8);
      sy = 1 - 0.1 * u;
      sx = 1 + 0.07 * u;
      rot = -e.aimX * 0.1 * u;
    } else if (e.mode === 'strike') {
      sy = 1.12;
      sx = 0.94;
      rot = e.aimX * 0.14;
    } else if (e.mode === 'recover') {
      sy = 0.95;
      sx = 1.04;
      oy += 2;
    }
    if (boss && !e.part) {
      const ph = e.ai?.phase ?? 1,
        was = this.phaseOf.get(e.id);
      this.phaseOf.set(e.id, ph);
      if (was !== undefined && ph !== was) {
        this.surge.set(e.id, 0.9);
        this.overlay.bursts.push({ x: e.x, y: e.y, t: 0, dur: 0.9, r: e.radius * 3.2, c: 0xffe9a8 });
      }
      const sg = this.surge.get(e.id) ?? 0;
      if (sg > 0) {
        this.surge.set(e.id, Math.max(0, sg - 1 / 60));
        const k = Math.sin((1 - sg / 0.9) * Math.PI);
        sx += 0.16 * k;
        sy += 0.16 * k;
        oy -= 6 * k;
      }
    }
    const f = e.stagger > 0 ? Math.sin(this.overlay.clock * 60) * 2 : 0;
    im.setTexture(key)
      .setPosition(e.x + f, e.y + oy)
      .setDisplaySize(w * sx, h * sy)
      .setRotation(rot)
      .setFlipX(e.aimX < 0)
      .setDepth(6.4 + e.y * 1e-5)
      .setAlpha(e.mode === 'blink' ? 0.5 : e.part?.role === 'decoy' ? 0.7 : 1);
    let ft = this.overlay.flashes.get(e.id);
    if (!ft) {
      ft = { flash: 0, flashGap: 0, flashK: 0 };
      this.overlay.flashes.set(e.id, ft);
    }
    if (flash) armFlash(ft, e.stagger > 0);
    tickFlash(ft, 1 / 60);
    applyFlash(im, cyc ? 0 : flashLevel(ft));
    this.damage(e, im, boss && !e.part);
    return true;
  }
  private damage(e: Enemy, im: Phaser.GameObjects.Image, eligible: boolean) {
    const lvl = eligible ? bossDamageLevel(Math.max(0, e.hp / e.maxHp), Math.min(2, e.ai?.phase ?? 1) as 1 | 2) : 0,
      key = lvl >= 3 ? `b22-dmg_${e.kind}_l3` : lvl === 2 ? `b22-dmg_${e.kind}_l2` : null;
    let d = this.overlay.dmgImgs.get(e.id);
    if (!key || !this.overlay.scene.textures.exists(key)) {
      d?.setVisible(false);
      return;
    }
    if (!d) {
      d = this.overlay.scene.add.image(0, 0, key);
      this.overlay.dmgImgs.set(e.id, d);
    }
    d.setTexture(key)
      .setVisible(true)
      .setOrigin(im.originX, im.originY)
      .setPosition(im.x, im.y)
      .setDisplaySize(im.displayWidth, im.displayHeight)
      .setRotation(im.rotation)
      .setFlipX(im.flipX)
      .setDepth(im.depth + 0.01)
      .setAlpha(im.alpha * 0.92);
  }
  private extras(g: Phaser.GameObjects.Graphics, e: Enemy) {
    const r = e.radius,
      x = e.x,
      y = e.y,
      X = e.ex ?? {},
      ph2 = e.ai?.phase === 2;
    if (e.ai?.exposed) {
      g.lineStyle(3, 0xffffff, 0.5 + 0.4 * Math.sin(this.overlay.clock * 14));
      g.strokeCircle(x, y - r * 0.3, r * 1.1);
    }
    if (e.kind === 'citadel_bulwark' && (e.ex?.crack ?? 4) > 0) {
      g.lineStyle(5, 0xfff0c0, e.mode === 'recover' ? 0.25 : 0.95);
      const f = e.aimX >= 0 ? 1 : -1;
      g.beginPath()
        .arc(x, y - r * 0.3, r * 1.5, f > 0 ? -1.2 : Math.PI - 1.2, f > 0 ? 1.2 : Math.PI + 1.2)
        .strokePath();
    }
    if (e.kind === 'oathkeeper' && X.reflect) {
      g.lineStyle(3, 0xffffff, 0.8);
      g.strokeCircle(x, y - r * 0.4, r * 1.6);
    }
    if (e.kind === 'mirror_tyrant') {
      const nn = X.nn ?? 3,
        arc = X.arc ?? 1.7,
        f0 = X.face ?? 0;
      for (let i = 0; i < nn; i++) {
        const a = f0 - arc / 2 + ((i + 0.5) * arc) / nn,
          alive = (X[`n${i}`] ?? 0) > 0;
        g.lineStyle(alive ? 6 : 2, alive ? 0xdff6ff : 0x44566a, alive ? 1 : 0.5);
        g.beginPath()
          .arc(x, y - r * 0.3, r * 2, a - arc / nn / 2 + 0.05, a + arc / nn / 2 - 0.05)
          .strokePath();
      }
    }
    if (e.kind === 'chronophage') {
      const w = this.overlay.clock * (ph2 ? 3 : 1.5);
      g.lineStyle(4, 0xfff0b0, 0.9);
      g.beginPath()
        .moveTo(x, y - r * 0.3)
        .lineTo(x + Math.cos(w) * r, y - r * 0.3 + Math.sin(w) * r)
        .strokePath();
    }
    if (e.kind === 'sovereign' && X.shield) {
      g.lineStyle(5, 0x9fe6ff, 0.8);
      g.strokeCircle(x, y - r * 0.3, r * 1.5);
    }
    if (e.part) {
      const w = r * 2.2,
        f = Math.max(0, e.hp / e.maxHp);
      g.fillStyle(0x000000, 0.75);
      g.fillRect(x - w / 2, y - r * 2.1, w, 5);
      g.fillStyle(0xe9c8ff, 1);
      g.fillRect(x - w / 2, y - r * 2.1, w * f, 5);
    }
  }
  actor(g0: Phaser.GameObjects.Graphics, e: Enemy) {
    const prev = this.overlay.lastHp.get(e.id) ?? e.hp,
      hurt = e.hp < prev - 0.01;
    this.overlay.lastHp.set(e.id, e.hp);
    const k = e.kind,
      def = isBoss(k as BossKind) ? BOSSES[k as BossKind] : null,
      ac = col(def?.accent ?? ACCENT[k] ?? '#ffffff'),
      r = e.radius,
      fy = e.y,
      face = Math.atan2(e.aimY, e.aimX),
      flash = hurt || (e.stagger > 0 && e.stagger < 0.1);
    const body = (c: number) => (flash ? 0xffffff : c),
      tele = e.mode === 'windup' || e.mode === 'phase' || e.mode === 'blink';
    if (!e.ex?.under) g0.fillStyle(0x000000, 0.4).fillEllipse(e.x, fy + r * 0.6, r * 2.1, r * 0.8);
    if (isRiftKind(k) && riftBody(this.overlay, g0, e, flash)) return;
    const art = this.sprite(e, flash),
      g = art ? this.overlay.nul : g0;
    if (e.part) {
      this.part(g, e, ac, flash);
      if (art) this.extras(g0, e);
      return;
    }
    if (e.part) return this.part(g, e, ac, flash);
    g.lineStyle(3, 0x0a0a14, 1);
    switch (k) {
      case 'sky_lancer':
        g.fillStyle(body(0xf2d27a));
        g.fillTriangle(e.x, fy - r * 1.5, e.x + r, fy + r * 0.4, e.x - r, fy + r * 0.4);
        g.lineStyle(3, 0xfff2b8, 1);
        g.beginPath()
          .moveTo(e.x, fy - r * 0.4)
          .lineTo(e.x + Math.cos(face) * r * 3.2, fy - r * 0.4 + Math.sin(face) * r * 3.2)
          .strokePath();
        break;
      case 'halo_scribe':
        g.fillStyle(body(0xe9d9a0));
        g.fillTriangle(e.x, fy - r * 1.1, e.x + r * 1.1, fy + r * 0.7, e.x - r * 1.1, fy + r * 0.7);
        g.lineStyle(3, 0xffe9a8, 1);
        g.strokeEllipse(e.x, fy - r * 1.6, r * 1.4, r * 0.5);
        break;
      case 'citadel_bulwark':
        g.fillStyle(body(0xcdb88a));
        g.fillRect(e.x - r, fy - r * 1.2, r * 2, r * 1.9);
        g.fillStyle(0xe6c98a);
        g.fillRect(e.x - r, fy - r * 1.2, r * 2, r * 0.45);
        if ((e.ex?.crack ?? 4) > 0) {
          g.lineStyle(5, 0xfff0c0, e.mode === 'recover' ? 0.25 : 0.95);
          const f = e.aimX >= 0 ? 1 : -1;
          g.beginPath()
            .arc(e.x, fy - r * 0.3, r * 1.5, f > 0 ? -1.2 : Math.PI - 1.2, f > 0 ? 1.2 : Math.PI + 1.2)
            .strokePath();
        }
        break;
      case 'rift_mimic':
        g.fillStyle(0x9fe6e0, 0.35);
        g.fillCircle(e.x + 8, fy - r * 0.3 + 5, r);
        g.fillStyle(body(0x9fe6e0));
        g.fillCircle(e.x, fy - r * 0.3, r);
        g.fillStyle(0x0b2a30);
        g.fillCircle(e.x - r * 0.35, fy - r * 0.4, 3);
        g.fillCircle(e.x + r * 0.35, fy - r * 0.4, 3);
        break;
      case 'phase_harrier':
        g.fillStyle(0xb18cff, 0.3);
        g.fillTriangle(e.x - Math.cos(face) * r * 3, fy - Math.sin(face) * r * 3, e.x - r, fy, e.x + r, fy);
        g.fillStyle(body(0xb18cff));
        g.fillTriangle(e.x, fy - r * 1.3, e.x + r, fy + r * 0.5, e.x - r, fy + r * 0.5);
        break;
      case 'singularity_husk':
        g.fillStyle(body(0x1a1440));
        g.fillCircle(e.x, fy - r * 0.3, r * 1.1);
        g.lineStyle(3, 0x8f80ff, 0.9);
        for (let i = 0; i < 3; i++)
          g.beginPath()
            .arc(e.x, fy - r * 0.3, r * (1.3 + i * 0.35), this.overlay.clock * (2 - i) + i * 2, this.overlay.clock * (2 - i) + i * 2 + 2.4)
            .strokePath();
        break;
      case 'halo_sigil': {
        const life = (e.ex?.life ?? 7) / 7;
        g.lineStyle(3, 0xffe08a, 0.5 + 0.5 * life);
        g.strokeCircle(e.x, fy, r);
        g.beginPath()
          .moveTo(e.x - r, fy)
          .lineTo(e.x + r, fy)
          .moveTo(e.x, fy - r)
          .lineTo(e.x, fy + r)
          .strokePath();
        g.fillStyle(body(0xffe08a), 0.5);
        g.fillCircle(e.x, fy, r * 0.55);
        break;
      }
      default:
        this.boss(g, e, ac, flash);
    }
    if (tele) {
      g0.lineStyle(2.5, hotOf(DANGER), 0.6 + 0.3 * Math.sin(this.overlay.clock * 18));
      g0.strokeCircle(e.x, fy - r * 0.3, r * 1.5);
    }
    if (k !== 'halo_sigil' && !def) {
      const w = r * 2,
        f = Math.max(0, e.hp / e.maxHp);
      g0.fillStyle(0x000000, 0.7);
      g0.fillRect(e.x - w / 2, fy - r * 2.2, w, 4);
      g0.fillStyle(ac, 1);
      g0.fillRect(e.x - w / 2, fy - r * 2.2, w * f, 4);
    }
    if (art) this.extras(g0, e);
  }
  private boss(g: Phaser.GameObjects.Graphics, e: Enemy, ac: number, flash: boolean) {
    const r = e.radius,
      x = e.x,
      y = e.y,
      c = (v: number) => (flash ? 0xffffff : v),
      exposed = !!e.ai?.exposed,
      X = e.ex ?? {},
      face = Math.atan2(e.aimY, e.aimX);
    const core = (rr: number) => {
      g.fillStyle(exposed ? 0xffffff : ac, exposed ? 1 : 0.75);
      g.fillCircle(x, y - r * 0.3, rr);
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeCircle(x, y - r * 0.3, rr + 3);
    };
    switch (e.kind) {
      case 'castellan':
        g.fillStyle(c(0x8a8266));
        g.fillRect(x - r * 0.9, y - r * 1.6, r * 1.8, r * 2.1);
        g.fillStyle(c(0xb9ae8a));
        g.fillRect(x - r * 1.35, y - r * 1.5, r * 0.55, r * 0.9);
        g.fillRect(x + r * 0.8, y - r * 1.5, r * 0.55, r * 0.9);
        g.fillStyle(c(0xe3d6a6));
        g.fillTriangle(x - r * 0.5, y - r * 1.6, x - r * 0.2, y - r * 2.3, x + r * 0.1, y - r * 1.6);
        g.fillTriangle(x + r * 0.1, y - r * 1.6, x + r * 0.4, y - r * 2.2, x + r * 0.7, y - r * 1.6);
        core(r * 0.32);
        if (e.ai?.phase === 2) {
          g.lineStyle(3, 0xffe9a8, 0.8);
          g.beginPath()
            .moveTo(x - r, y - r)
            .lineTo(x - r * 1.4, y - r * 1.8)
            .strokePath();
        }
        break;
      case 'regent':
        g.fillStyle(c(X.decoy ? 0x3a3a70 : 0x4a3f98));
        g.fillTriangle(x, y - r * 1.8, x + r * 1.2, y, x, y + r * 0.7);
        g.fillTriangle(x, y - r * 1.8, x - r * 1.2, y, x, y + r * 0.7);
        g.lineStyle(2, 0x7fe0e8, 0.9);
        g.strokeTriangle(x, y - r * 1.8, x + r * 1.2, y, x, y + r * 0.7);
        g.strokeTriangle(x, y - r * 1.8, x - r * 1.2, y, x, y + r * 0.7);
        if (!X.decoy) core(r * 0.3);
        else {
          g.fillStyle(0x7fe0e8, 0.18);
          g.fillCircle(x, y - r * 0.3, r * 0.8);
        }
        break;
      case 'oathkeeper':
        g.fillStyle(c(0x2a1f4a));
        g.fillRect(x - r * 0.8, y - r * 1.7, r * 1.6, r * 2.2);
        g.fillStyle(c(0x6c4cc8));
        g.fillRect(x - r * 0.8, y - r * 1.7, r * 1.6, r * 0.5);
        g.lineStyle(4, X.reflect ? 0xffffff : 0xc7a8ff, 1);
        g.beginPath()
          .moveTo(x, y - r * 0.4)
          .lineTo(x + Math.cos(face) * r * 2.6, y - r * 0.4 + Math.sin(face) * r * 2.6)
          .strokePath();
        if (X.reflect) {
          g.lineStyle(3, 0xffffff, 0.8);
          g.strokeCircle(x, y - r * 0.4, r * 1.6);
        }
        break;
      case 'mirror_tyrant': {
        g.fillStyle(c(0x6a8fb0));
        g.fillTriangle(x, y - r * 1.9, x + r * 1.1, y - r * 0.2, x - r * 1.1, y - r * 0.2);
        g.fillTriangle(x + r * 1.1, y - r * 0.2, x - r * 1.1, y - r * 0.2, x, y + r * 0.7);
        core(r * 0.28);
        const nn = X.nn ?? 3,
          arc = X.arc ?? 1.7,
          f0 = X.face ?? 0;
        for (let i = 0; i < nn; i++) {
          const a = f0 - arc / 2 + ((i + 0.5) * arc) / nn,
            alive = (X[`n${i}`] ?? 0) > 0;
          g.lineStyle(alive ? 6 : 2, alive ? 0xdff6ff : 0x44566a, alive ? 1 : 0.5);
          g.beginPath()
            .arc(x, y - r * 0.3, r * 2, a - arc / nn / 2 + 0.05, a + arc / nn / 2 - 0.05)
            .strokePath();
        }
        break;
      }
      case 'chronophage':
        g.fillStyle(c(0x6b5a2a));
        g.fillCircle(x, y - r * 0.3, r * 1.3);
        g.lineStyle(4, 0xffcf6a, 1);
        g.strokeCircle(x, y - r * 0.3, r * 1.3);
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          g.beginPath()
            .moveTo(x + Math.cos(a) * r * 1.15, y - r * 0.3 + Math.sin(a) * r * 1.15)
            .lineTo(x + Math.cos(a) * r * 1.3, y - r * 0.3 + Math.sin(a) * r * 1.3)
            .strokePath();
        }
        g.lineStyle(4, 0xfff0b0, 1);
        g.beginPath()
          .moveTo(x, y - r * 0.3)
          .lineTo(
            x + Math.cos(this.overlay.clock * (e.ai?.phase === 2 ? 3 : 1.5)) * r,
            y - r * 0.3 + Math.sin(this.overlay.clock * (e.ai?.phase === 2 ? 3 : 1.5)) * r,
          )
          .strokePath();
        core(r * 0.2);
        break;
      case 'hollow_choir':
        g.fillStyle(c(0x1a1530));
        g.fillCircle(x, y - r * 0.3, r * 1.4);
        g.lineStyle(3, 0xd6c2ff, 0.9);
        g.strokeCircle(x, y - r * 0.3, r * 1.4);
        core(r * 0.5);
        break;
      case 'sovereign':
        g.fillStyle(c(0x2b1d4a));
        g.fillCircle(x, y - r * 0.3, r * 1.15);
        g.lineStyle(4, 0xe9c8ff, 0.9);
        for (let i = 0; i < 3; i++) g.strokeCircle(x, y - r * 0.3, r * (1.2 + i * 0.22) + 3 * Math.sin(this.overlay.clock * 2 + i));
        core(r * 0.5);
        if (X.shield) {
          g.lineStyle(5, 0x9fe6ff, 0.8);
          g.strokeCircle(x, y - r * 0.3, r * 1.5);
        }
        break;
      default:
        g.fillStyle(ac);
        g.fillCircle(x, y - r * 0.3, r);
    }
  }
  private part(g: Phaser.GameObjects.Graphics, e: Enemy, ac: number, flash: boolean) {
    const r = e.radius,
      x = e.x,
      y = e.y,
      role = e.part!.role,
      c = (v: number) => (flash ? 0xffffff : v),
      f = Math.max(0, e.hp / e.maxHp);
    g.lineStyle(3, 0x0a0a14, 1);
    if (role === 'decoy') return this.boss(g, e, ac, flash);
    if (role === 'anchor') {
      g.fillStyle(c(0x6a4fa8));
      g.fillTriangle(x, y - r * 1.8, x + r, y + r * 0.3, x - r, y + r * 0.3);
      g.lineStyle(2, 0xe9c8ff, 1);
      g.strokeTriangle(x, y - r * 1.8, x + r, y + r * 0.3, x - r, y + r * 0.3);
    } else if (role === 'arm') {
      g.fillStyle(c(0x3b2a66));
      g.fillRoundedRect(x - r, y - r * 1.4, r * 2, r * 2.4, 10);
      g.lineStyle(3, 0xe9c8ff, 0.9);
      g.strokeRoundedRect(x - r, y - r * 1.4, r * 2, r * 2.4, 10);
    } else if (role === 'head') {
      g.fillStyle(c(0xe9c8ff));
      g.fillTriangle(x - r, y - r * 0.6, x + r, y - r * 0.6, x, y + r * 0.9);
      g.lineStyle(2, 0xffffff, 1);
      g.strokeTriangle(x - r, y - r * 0.6, x + r, y - r * 0.6, x, y + r * 0.9);
    } else if (role === 'line') {
      g.fillStyle(c(0xd6c2ff));
      g.fillRect(x - r * 0.35, y - r * 2, r * 0.7, r * 2.6);
      g.fillTriangle(x - r * 0.7, y - r * 2, x + r * 0.7, y - r * 2, x, y - r * 2.7);
    } else if (role === 'cone') {
      g.fillStyle(c(0xb89cff));
      g.fillTriangle(x - r * 1.2, y + r * 0.5, x + r * 1.2, y + r * 0.5, x, y - r * 1.8);
    } else {
      g.lineStyle(5, c(0xe6d8ff), 1);
      g.strokeCircle(x, y - r * 0.4, r);
      g.strokeCircle(x, y - r * 0.4, r * 0.55);
    }
    const w = r * 2.2;
    g.fillStyle(0x000000, 0.75);
    g.fillRect(x - w / 2, y - r * 2.1, w, 5);
    g.fillStyle(0xe9c8ff, 1);
    g.fillRect(x - w / 2, y - r * 2.1, w * f, 5);
  }
}
