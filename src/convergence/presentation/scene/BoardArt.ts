import { heroCol } from './shared';
import type Phaser from 'phaser';
import { FAM_OF, type HeroId } from '../../content/forms';
import type { Actor } from '../Actor';
import { distance, neighbors } from '../../core/hex';
import { ARENA_LOOK, LAMPS } from '../arenaArt';
import type { ConvScene } from '../ConvScene';

type Pt = { x: number; y: number };

type LooseG = Phaser.GameObjects.Graphics & {
  fillPoints(p: Pt[], close?: boolean): LooseG;
  strokePoints(p: Pt[], close?: boolean): LooseG;
};

/** The hex board and the air around it. */
export class BoardArt {
  constructor(private readonly scene: ConvScene) {}

  drawAmbient(T: number) {
    const W = this.scene.cssW * this.scene.dpr,
      H = this.scene.cssH * this.scene.dpr,
      reduced = this.scene.opts.reducedMotion;
    this.scene.lamps.forEach((l, i) => {
      const [x, y, r] = LAMPS[i],
        f = reduced ? 1 : 1 + 0.07 * Math.sin(T * 0.45 + i * 1.9) + 0.04 * Math.sin(T * 1.3 + i);
      l.setPosition(this.scene.proj.cx + x * this.scene.proj.cw, this.scene.proj.cy + y * this.scene.proj.cw)
        .setDisplaySize(this.scene.proj.cw * r * 3.2 * f, this.scene.proj.cw * r * 3.2 * f)
        .setAlpha(0.34 * f);
    });
    const m = this.scene.motes!;
    m.clear();
    if (this.scene.opts.reducedEffects || reduced) return;
    if (this.scene.arena === 'aether') this.ambientAether(m, T, W, H);
    else this.ambientArena(m, T, W, H);
  }
  private ambientAether(m: Phaser.GameObjects.Graphics, T: number, W: number, H: number) {
    for (let i = 0; i < 26; i++) {
      const ph = (i * 0.6180339) % 1,
        kk = (T * 0.0035 + ph) % 1,
        x = ((ph * 977) % 1) * W + Math.sin(T * 0.01 + i) * 16 * this.scene.dpr,
        y = H * 0.9 - kk * H * 0.7;
      m.fillStyle(i % 3 === 0 ? 0x7fe6ff : 0xffd98a, 0.35 * Math.sin(kk * Math.PI)).fillCircle(x, y, (1 + (i % 3) * 0.7) * this.scene.dpr);
    }
  }
  private ambientArena(m: Phaser.GameObjects.Graphics, T: number, W: number, H: number) {
    const d = this.scene.dpr,
      a = this.scene.arena,
      top = this.scene.proj.insets.top;
    if (a === 'gloam') {
      for (let i = 0; i < 22; i++) {
        const ph = (i * 0.618) % 1,
          k = (T * 0.0026 + ph) % 1,
          x = (k * 1.1 - 0.05) * W,
          y = top + (((ph * 613) % 1) * 0.7 + 0.05) * (H - top) + Math.sin(T * 0.02 + i) * 8 * d;
        m.fillStyle(i % 4 ? 0x59f0e0 : 0x9fc8ff, 0.4 * Math.sin(k * Math.PI)).fillCircle(x, y, (1.2 + (i % 3) * 0.8) * d);
      }
      for (let i = 0; i < 3; i++) {
        const ang = T * 0.006 * (i % 2 ? -1 : 1) + i * 2.1,
          x = W * (0.5 + 0.34 * Math.cos(ang)),
          y = top + (H - top) * 0.2 + Math.sin(ang) * (H - top) * 0.06;
        m.fillStyle(0x59f0e0, 0.1).fillCircle(x, y, 26 * d);
        m.fillStyle(0xe8ffff, 0.55).fillCircle(x, y, 3 * d);
      }
    } else if (a === 'ashen') {
      for (let i = 0; i < 34; i++) {
        const ph = (i * 0.754) % 1,
          k = (T * 0.0032 * (0.7 + (i % 3) * 0.25) + ph) % 1,
          x = ((ph * 811) % 1) * W + Math.sin(T * 0.012 + i) * 22 * d,
          y = top * 0.4 + k * (H * 0.95);
        m.fillStyle(i % 5 === 0 ? 0xff9a4a : 0xc8bdb4, 0.5 * Math.sin(k * Math.PI)).fillRect(
          x,
          y,
          (1.4 + (i % 3)) * d,
          (1.4 + (i % 2)) * d,
        );
      }
      for (let i = 0; i < 10; i++) {
        const ph = (i * 0.37) % 1,
          k = (T * 0.005 + ph) % 1,
          x = ((ph * 523) % 1) * W,
          y = H * 0.95 - k * H * 0.6;
        m.fillStyle(0xff7a2e, 0.7 * Math.sin(k * Math.PI)).fillCircle(x, y, 1.6 * d);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const k = (T * 0.0045 + i / 3) % 1,
          cx = W / 2,
          cy = H * 0.72,
          r = (0.15 + k * 0.62) * W * 0.5;
        m.lineStyle(2 * d, i % 2 ? 0xc9a5ff : 0xe6f0ff, 0.5 * (1 - k) * Math.min(1, k * 5)).strokeEllipse(cx, cy, r * 2, r * 0.42);
      }
      for (let i = 0; i < 18; i++) {
        const ph = (i * 0.618) % 1,
          ang = T * 0.003 + ph * 6.283,
          x = W * (0.5 + 0.46 * Math.cos(ang) * (0.5 + ph * 0.5)),
          y = top + (H - top) * (0.3 + 0.2 * Math.sin(ang * 1.3 + i));
        m.fillStyle(i % 2 ? 0xe6f0ff : 0xb48cff, 0.45).fillCircle(x, y, (1 + (i % 3) * 0.6) * d);
      }
    }
  }
  /** the outline around a group of cells: only the edges that face out of it */
  private contour(g: LooseG, set: ReadonlySet<number>, width: number, col: number, a: number) {
    g.lineStyle(width, col, a);
    for (const id of set) {
      const k = this.scene.proj.corners(id, 0.99),
        c = this.scene.proj.cell(id),
        inn = neighbors(id)
          .filter(n => set.has(n))
          .map(n => this.scene.proj.cell(n));
      for (let i = 0; i < 6; i++) {
        const p = k[i],
          q = k[(i + 1) % 6],
          mx = (p.x + q.x) / 2,
          my = (p.y + q.y) / 2;
        if (inn.some(n => Math.hypot((n.x + c.x) / 2 - mx, (n.y + c.y) / 2 - my) < this.scene.proj.cw * 0.2)) continue;
        g.lineBetween(p.x, p.y, q.x, q.y);
      }
    }
  }
  drawBoard(T: number) {
    const g = this.scene.board as unknown as LooseG,
      l = this.scene.lit as unknown as LooseG,
      p = this.scene.proj,
      d = this.scene.dpr,
      tile = ARENA_LOOK[this.scene.arena].tile,
      calm = this.scene.opts.reducedMotion,
      m = this.scene.marks;
    g.clear();
    l.clear();
    const glow = (id: number, col: number, a: number) => {
      l.fillStyle(col, 0.3 * a).fillPoints(p.corners(id, 0.93), true);
      l.fillStyle(col, 0.22 * a).fillPoints(p.corners(id, 0.66), true);
      l.lineStyle(7 * d, col, 0.2 * a).strokePoints(p.corners(id, 0.95), true);
      l.lineStyle(2.4 * d, col, 0.95 * a).strokePoints(p.corners(id, 0.93), true);
    };
    if (!this.scene.pb) {
      if (m.legal.length) {
        const pulse = calm ? 1 : 0.85 + 0.15 * Math.sin(T * 0.22),
          set = new Set(m.legal);
        for (const id of set) {
          l.fillStyle(tile, 0.1 * pulse).fillPoints(p.corners(id, 0.93), true);
          l.lineStyle(1.2 * d, tile, 0.34 * pulse).strokePoints(p.corners(id, 0.93), true);
        }
        if (m.selected >= 0) set.add(m.selected);
        this.contour(l, set, 6 * d, tile, 0.16 * pulse);
        this.contour(l, set, 2 * d, tile, 0.8 * pulse);
      }
      if (m.range) {
        const { cell, r } = m.range,
          set = new Set<number>();
        for (let id = 0; id < 56; id++) if (distance(id, cell) <= r) set.add(id);
        this.contour(l, set, 5 * d, 0x8fd0ff, 0.16);
        this.contour(l, set, 1.8 * d, 0xbfe4ff, 0.75);
      }
      for (const f of this.scene.actors.values()) if (f.def.familiar) this.bondLine(l, f, T);
      if (m.hover >= 0) {
        if (m.legal.includes(m.hover) && (m.equip || this.scene.heldUid >= 0)) glow(m.hover, tile, 1);
        else {
          l.fillStyle(0xffffff, 0.12).fillPoints(p.corners(m.hover, 0.93), true);
          l.lineStyle(2 * d, 0xffffff, 0.7).strokePoints(p.corners(m.hover, 0.93), true);
        }
      }
      if (m.selected >= 0) glow(m.selected, 0xffd98a, this.scene.heldUid >= 0 ? 0.5 : 1);
      for (const id of m.illegal) {
        const k = p.corners(id, 0.93),
          c = p.cell(id),
          r = p.cw * 0.16;
        g.fillStyle(0xb8241c, 0.34).fillPoints(k, true);
        g.lineStyle(2.4 * d, 0xff8a7a, 1).strokePoints(k, true);
        g.lineBetween(c.x - r, c.y - r * 0.65, c.x + r, c.y + r * 0.65);
        g.lineBetween(c.x - r, c.y + r * 0.65, c.x + r, c.y - r * 0.65);
      }
      if (m.cursor >= 0) {
        g.lineStyle(5 * d, 0x05060c, 0.9).strokePoints(p.corners(m.cursor, 0.95), true);
        g.lineStyle(2.6 * d, 0xffffff, 1).strokePoints(p.corners(m.cursor, 0.95), true);
      }
    }
    for (const a of this.scene.actors.values())
      if (a.alive && a.odFrom >= 0 && T >= a.odFrom && T < a.odUntil) {
        const pu = calm ? 0.7 : 0.7 + 0.3 * Math.sin(T * 0.4);
        for (const id of [a.cell, ...neighbors(a.cell)]) {
          const mid = id === a.cell;
          g.fillStyle(a.glowCol, (mid ? 0.4 : 0.2) * pu).fillPoints(p.corners(id, 0.93), true);
          l.fillStyle(a.glowCol, (mid ? 0.4 : 0.17) * pu).fillPoints(p.corners(id, 0.93), true);
          l.lineStyle((mid ? 2.4 : 1.4) * d, a.glowCol, (mid ? 0.9 : 0.45) * pu).strokePoints(p.corners(id, 0.93), true);
        }
      }
    const paint = (id: number, col: number, a: number) => {
      g.fillStyle(col, 0.66 * a).fillPoints(p.corners(id, 0.93), true);
      glow(id, col, a);
    };
    this.scene.waves = this.scene.waves.filter(w => T < w.t0 + w.reach * 2.2 + 14);
    for (const w of this.scene.waves)
      for (let id = 0; id < 56; id++) {
        const q = distance(id, w.cell);
        if (q > w.reach) continue;
        const k = (T - w.t0 - q * 2.2) / 13;
        if (k <= 0 || k >= 1) continue;
        paint(id, w.col, w.a * (calm ? 0.6 : 1) * (1 - k) ** 1.4 * Math.min(1, k * 7) * (1 - q / (w.reach + 1.5)));
      }
  }
  /** a familiar and its hero on the same side: a curved thread of light on the floor with beads running to the hero */
  private bondLine(l: LooseG, f: Actor, T: number) {
    const h = [...this.scene.actors.values()].find(
      x => x.def.hero && x.u.side === f.u.side && `fam-${FAM_OF[x.def.hero as HeroId]}` === f.def.foe,
    );
    if (!h || f.held || h.held) return;
    const a = this.scene.proj.cell(f.cell),
      b = this.scene.proj.cell(h.cell),
      d = this.scene.dpr,
      col = heroCol(h.def.hero!),
      mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.22,
      my = (a.y + b.y) / 2 + this.scene.proj.cw * 0.16,
      at = (q: number) => {
        const u = 1 - q;
        return { x: u * u * a.x + 2 * u * q * mx + q * q * b.x, y: u * u * a.y + 2 * u * q * my + q * q * b.y };
      },
      line = Array.from({ length: 19 }, (_, i) => at(i / 18));
    l.lineStyle(8 * d, col, 0.14).strokePoints(line, false);
    l.lineStyle(2 * d, col, 0.8).strokePoints(line, false);
    for (let i = 0; i < 4; i++) {
      const q = at(this.scene.opts.reducedMotion ? (i + 0.5) / 4 : (T * 0.012 + i / 4) % 1);
      l.fillStyle(0xffffff, 0.9).fillCircle(q.x, q.y, 2.6 * d);
      l.fillStyle(col, 0.3).fillCircle(q.x, q.y, 6 * d);
    }
  }
}
