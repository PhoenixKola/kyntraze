import { FAM_OF, type HeroId } from '../../content/forms';
import type { ConvScene } from '../ConvScene';

/** Bars, names and numbers above the units. */
export class Plates {
  constructor(private readonly scene: ConvScene) {}

  markPairs() {
    for (const f of this.scene.actors.values()) {
      if (!f.def.familiar) continue;
      f.paired = [...this.scene.actors.values()].some(
        h => h.def.hero && h.u.side === f.u.side && `fam-${FAM_OF[h.def.hero as HeroId]}` === f.def.foe,
      );
    }
  }
  /** health bars never cover each other: from the front row back, each takes the nearest free height, and eases there */
  placeBars(dt: number, T: number) {
    const list = [...this.scene.actors.values()].filter(a => a.bar).sort((a, b) => b.bar!.y - a.bar!.y || a.u.uid - b.u.uid),
      gap = 3 * this.scene.dpr,
      top = this.scene.proj.insets.top + gap,
      put: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const a of list) {
      const b = a.bar!,
        half = b.w / 2 + b.bh * 1.6,
        x0 = b.x - half,
        x1 = b.x + half,
        near = put.filter(q => q.x0 < x1 && x0 < q.x1),
        free = (y: number) => y >= top && !near.some(q => y < q.y1 + gap && q.y0 < y + b.h + gap);
      let y = Math.max(top, b.y);
      if (!free(y)) {
        let best = Infinity;
        for (const q of near)
          for (const c of [q.y0 - b.h - gap * 1.01, q.y1 + gap * 1.01])
            if (free(c) && Math.abs(c - b.y) < best) {
              best = Math.abs(c - b.y);
              y = c;
            }
      }
      put.push({ x0, x1, y0: y, y1: y + b.h });
      const want = y - b.y;
      a.barDy = Math.abs(want - a.barDy) > this.scene.proj.cw * 2 ? want : a.barDy + (want - a.barDy) * (1 - Math.exp(-dt / 70));
    }
    for (const a of this.scene.actors.values()) a.drawBar(T, this.scene.dpr);
  }
  drawLabels(T: number) {
    const slot = new Map<number, number>(),
      order = new Map<unknown, number>();
    for (const l of this.scene.labels) {
      const k = (T - l.t0) / l.dur;
      if (k < 0 || k >= 1) continue;
      const n = slot.get(l.uid) ?? 0;
      order.set(l, n);
      slot.set(l.uid, n + 1);
    }
    for (let i = this.scene.labels.length - 1; i >= 0; i--) {
      const l = this.scene.labels[i],
        k = (T - l.t0) / l.dur;
      if (k >= 1) {
        l.t.setVisible(false);
        this.scene.texts.push(l.t);
        this.scene.labels.splice(i, 1);
        continue;
      }
      const A = this.scene.anchor(l.uid, 'head');
      if (!A) {
        l.t.setVisible(false);
        continue;
      }
      if (k < 0) {
        l.t.setVisible(false);
        continue;
      }
      const cw = this.scene.proj.cw,
        n = Math.min(3, order.get(l) ?? 0),
        rise = this.scene.opts.reducedMotion ? 0 : (1 - (1 - k) ** 2) * cw * 0.42 * l.rise,
        side = l.agg ? ((((l.uid * 7 + Math.round(l.t0) * 3) % 10) / 10 - 0.5) * 0.7 + (n % 2 ? 0.2 : -0.2)) * cw : 0,
        pop = this.scene.opts.reducedMotion ? 1 : 1 + 0.45 * Math.max(0, 1 - k * 7);
      l.t
        .setVisible(true)
        .setScale(pop)
        .setPosition(A.x + side, (l.agg ? A.y + A.h * 0.3 : A.y - cw * 0.34 - n * cw * 0.2) - rise)
        .setAlpha(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
    }
    // P04: names and status words from neighbouring units no longer print on top of each other: in the order they appeared, a later word steps up
    // until it clears the earlier ones (damage numbers keep their place). Positions follow sim time, so replay and seek lay them out the same.
    const words = this.scene.labels.filter(l => !l.agg && l.t.visible).sort((p, q) => p.t0 - q.t0 || p.uid - q.uid),
      placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const l of words) {
      const w = l.t.width,
        h = l.t.height,
        x0 = l.t.x - w / 2,
        x1 = l.t.x + w / 2;
      let y = l.t.y;
      for (let n = 0; n < 8; n++) {
        const hit = placed.find(b => x0 < b.x1 && b.x0 < x1 && y - h / 2 < b.y1 && b.y0 < y + h / 2);
        if (!hit) break;
        y = hit.y0 - h / 2 - 2 * this.scene.dpr;
      }
      l.t.setY(y);
      placed.push({ x0, x1, y0: y - h / 2, y1: y + h / 2 });
    }
  }
}
