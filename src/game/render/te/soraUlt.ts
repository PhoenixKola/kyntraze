import { TeStage, hash } from './stage';
import type Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import { LENS, GY, ang, BURST, SHARD, BODY, EDGE, HOT, ORB, RING, DEEP, BAND } from './soraPalette';
import { soraShapes as S } from './soraShapes';
import { clamp01 } from '../../../core/Math';

// ------------------------------------------------------------------ Azure Event Horizon (all three forms)
export class SoraUlt {
  readonly st: TeStage;
  private form = 0;
  private beams: { x: number; y: number; rot: number; t: number }[] = [];
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'sora', mine, 60);
  }
  takeShake() {
    return this.st.takeShake();
  }
  onEvent(kind: string, ev: { x: number; y: number; n?: number; x2?: number; y2?: number }, s: GameState, chestY: number, calm: boolean) {
    const st = this.st,
      p = s.player,
      a = s.b22.ult.act,
      f = this.form;
    switch (kind) {
      case 'ult_start':
        this.form = Math.min(2, p.form);
        st.fx(LENS[this.form], p.x, p.y + GY, { w: 60, w1: 180, life: 0.4, ground: true, a: 0.7 });
        break;
      case 'ult_lock':
        if (a) st.fx(LENS[f], p.x + a.dirX * 26, chestY + a.dirY * 26, { w: 90, w1: 50, life: 0.3, a: 1 });
        break; // the star-lens closes as the aim locks
      case 'ult_beam': {
        if ((ev.n ?? 0) <= 1 || ev.x2 === undefined) break; // the sim's line event carries the true geometry; the paired release (n = 1) adds nothing
        const rot = ang(ev.x2 - ev.x, (ev.y2 ?? ev.y) - ev.y);
        this.beams.push({ x: ev.x, y: ev.y, rot, t: 0 });
        st.fx(BURST[f], p.x + Math.cos(rot) * 26, chestY + Math.sin(rot) * 26, { w: 60, w1: 170, life: 0.35, a: 1 });
        const hw = S.ultBeam.halfWidth;
        let k = 0; // localized glints on every foe actually inside the beam
        for (const e of s.enemies) {
          if (k >= 10 || e.hp <= 0) continue;
          const ex = e.x - ev.x,
            ey = e.y - ev.y,
            along = ex * Math.cos(rot) + ey * Math.sin(rot),
            across = Math.abs(-ex * Math.sin(rot) + ey * Math.cos(rot));
          if (along < -e.radius || along > S.ultBeam.length + e.radius || across > hw + e.radius) continue;
          st.fx(SHARD[f], e.x, e.y + BODY, { w: 30, w1: 60, life: 0.3, delay: along / 4000, rot: rot + hash(e.id) - 0.5, a: 1 });
          k++;
        }
        st.shake(0.006, calm);
        break;
      }
      default:
        break;
    }
  }
  update(s: GameState, dt: number, chestY: number, _calm: boolean) {
    const st = this.st,
      a = s.b22.ult.act,
      p = s.player,
      f = this.form,
      t = st.clock;
    st.begin(dt);
    const B = S.ultBeam,
      E = EDGE[f],
      H = HOT[f];
    if (a && a.t < B.fireAt) {
      const ax = p.x + a.dirX * 26,
        ay = chestY + a.dirY * 26,
        lock = a.t >= B.lockAt,
        u = clamp01(a.t / B.lockAt);
      for (let i = 0; i < 5; i++) {
        // luminous orbs arc into the aperture: wide orbit while the aim tracks, drawn in after the lock
        const an = t * 3 + (i / 5) * Math.PI * 2,
          r = lock ? 60 * (1 - clamp01((a.t - B.lockAt) / (B.fireAt - B.lockAt))) + 6 : 70 - 10 * u;
        st.draw(ORB[f], ax + Math.cos(an) * r, ay + Math.sin(an) * r * 0.6, { w: 20 + 6 * u, rot: an, a: 0.9 });
      }
      st.draw(LENS[f], ax, ay, { w: 40 + 40 * u, rot: -t * 2, a: 0.5 + 0.4 * u });
      if (!lock)
        st.lane(
          p.x,
          p.y + GY,
          p.x + a.dirX * B.length,
          p.y + GY + a.dirY * B.length,
          B.halfWidth,
          RING[f],
          0.35 + 0.12 * Math.sin(t * 10),
          1.3,
        ); // a preview while the aim still tracks
      else {
        const k = clamp01((a.t - B.lockAt) / (B.fireAt - B.lockAt));
        st.lane(
          p.x,
          p.y + GY,
          p.x + a.dirX * B.length,
          p.y + GY + a.dirY * B.length,
          B.halfWidth,
          E,
          0.6 + 0.3 * k,
          2,
          0.06 + 0.1 * k,
          DEEP[f],
        );
        st.lane(p.x, p.y + GY, p.x + a.dirX * B.length * k, p.y + GY + a.dirY * B.length * k, B.halfWidth * 0.2, H, 0.8, 1.4);
      }
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      // a thick coherent beam on the true line (length 820, half-width 48), then it folds back into the aperture
      const b = this.beams[i];
      b.t += dt;
      const life = 0.55,
        u = b.t / life;
      if (u >= 1) {
        this.beams.splice(i, 1);
        continue;
      }
      const fade = u < 0.1 ? u / 0.1 : 1 - ((u - 0.1) / 0.9) ** 1.4,
        L = B.length * (u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3),
        y0 = chestY + 10,
        x0 = p.x;
      st.lane(
        b.x,
        b.y + GY,
        b.x + Math.cos(b.rot) * B.length,
        b.y + GY + Math.sin(b.rot) * B.length,
        B.halfWidth,
        E,
        0.7 * fade,
        2,
        0.12 * fade,
        DEEP[f],
      );
      st.band(BAND[f], x0, y0, b.rot, L, B.halfWidth * 2.5, t * 640, { a: 0.95 * fade });
      st.band(BAND[f], x0, y0, b.rot, L, B.halfWidth * 1.1, -t * 420, { a: 0.75 * fade });
      st.draw(LENS[f], x0 + Math.cos(b.rot) * 20, y0 + Math.sin(b.rot) * 20, { w: 110 * (1 - 0.4 * u), rot: t * 3, a: fade });
      st.draw(BURST[f], x0 + Math.cos(b.rot) * L, y0 + Math.sin(b.rot) * L, { w: 90, rot: -t * 4, a: 0.8 * fade });
    }
    st.end(dt);
  }
  clear() {
    this.st.clear();
    this.beams = [];
  }
  destroy() {
    this.st.destroy();
  }
}
