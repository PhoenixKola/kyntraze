import { TeStage, hash, DEPTH } from './stage';
import type Phaser from 'phaser';
import { type RenUltEvent, renShapes as S } from './renShapes';
import type { GameState } from '../../../sim/GameState';
import { pre, GY, BODY, EDGE, HOT } from './renPalette';
import { clamp01, easeOut } from '../../../core/Math';

// ------------------------------------------------------------------ Scarlet Cataclysm (all three forms)
export class RenUlt {
  readonly st: TeStage;
  private from: { x: number; y: number } | null = null;
  private charge: { x: number; y: number; hit: boolean; f: number } | null = null;
  private form = 0;
  private areaR: number | null = null;
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'ren', mine, 60);
  }
  takeShake() {
    return this.st.takeShake();
  }
  onEvent(kind: RenUltEvent, ev: { x: number; y: number; n?: number }, s: GameState, _chestY: number, calm: boolean) {
    const st = this.st,
      n = ev.n ?? 0,
      p = s.player,
      a = s.b22.ult.act;
    switch (kind) {
      case 'ult_start':
        this.form = Math.min(2, p.form);
        this.from = { x: p.x, y: p.y };
        this.charge = null;
        st.fx(`${pre(this.form)}ring`, p.x, p.y + GY, { w: 160, w1: 60, life: 0.35, ground: true, a: 0.8 });
        break;
      case 'ult_charge': {
        // the real movement leaves a charged impact wake; a contact is stamped, a miss is not
        const P = pre(this.form),
          hit = n > 0,
          fx = this.from ?? { x: p.x, y: p.y },
          L = Math.hypot(ev.x - fx.x, ev.y - fx.y),
          al = a ? Math.atan2(a.dirY, a.dirX) : Math.atan2(ev.y - fx.y, ev.x - fx.x);
        this.charge = { x: ev.x, y: ev.y, hit, f: this.form };
        if (L > 10)
          st.fx(this.form === 2 ? 'f2_tail' : `${P}comet`, fx.x, fx.y + BODY, {
            w: L + 60,
            w1: L + 60,
            life: 0.45,
            rot: Math.atan2(ev.y - fx.y, ev.x - fx.x),
            ox: this.form === 2 ? 0.02 : 0.1,
            add: this.form !== 2,
            a: 0.9,
          });
        if (hit) {
          st.fx(`${P}impact`, ev.x + Math.cos(al) * 22, ev.y + BODY, { w: 70, w1: 130, life: 0.26, rot: al, a: 1 });
          st.fx(this.form === 1 ? 'f1_cone' : 'b_cone', ev.x, ev.y + BODY, { w: 60, w1: 120, life: 0.22, rot: al, ox: 0.05, a: 0.9 });
          st.shake(0.004, calm);
        } else
          st.fx(this.form === 2 ? 'f2_debris' : `${P}debris`, ev.x, ev.y + BODY, {
            w: 40,
            w1: 60,
            life: 0.35,
            vy: -30,
            add: this.form !== 2,
            a: 0.6,
          });
        break;
      }
      case 'ult_collapse': {
        // the ground gives way at the real collapse footprint; a miss collapse is visibly weaker
        if (n > 1) {
          this.areaR = n;
          break;
        } // the sim's area event carries the true radius; the paired release (n = contact) draws it, once
        const P = pre(this.form),
          big = n > 0,
          R = this.areaR ?? S.ultCollapseR(big),
          x = ev.x,
          y = ev.y;
        this.areaR = null;
        st.fx(`${P}crack`, x, y + GY, {
          w: R * 1.95,
          w1: R * 2.02,
          life: big ? 1.8 : 1.1,
          ground: true,
          add: false,
          a: 0.28,
          fadeIn: 0.02,
        });
        if (big) st.fx(`${P}crack`, x, y + GY, { w: R * 1.95, w1: R * 2.02, life: 0.7, ground: true, a: 0.85, fadeIn: 0.02 });
        st.fx(`${P}ring`, x, y + GY, { w: R * 0.3, w1: R * 2.05, life: big ? 0.5 : 0.38, ground: true, a: big ? 1 : 0.7 }); // the surface pressure wave, matched to the footprint
        st.fx(`${P}impact`, x, y + BODY - 10, { w: R * 0.4, w1: R * (big ? 1.0 : 0.7), life: big ? 0.34 : 0.26, a: big ? 1 : 0.75 });
        if (big && !calm)
          for (let k = 0; k < 9; k++) {
            const an = (k / 9) * Math.PI * 2 + 0.3;
            st.fx(this.form === 2 ? 'f2_debris' : `${P}debris`, x + Math.cos(an) * R * 0.4, y + BODY, {
              w: 34,
              w1: 18,
              life: 0.9,
              vx: Math.cos(an) * R * 0.8,
              vy: -200 - 80 * hash(k),
              ay: 420,
              rot: an,
              add: this.form !== 2,
              a: 1,
            });
          } // lifted hot debris, then it settles
        if (this.form === 0 && !calm)
          st.fx('b_dust', x, y + GY, { w: R, w1: R * 2.3, life: 1.0, delay: 0.25, ground: true, add: false, a: 0.6 });
        st.shake(big ? 0.0075 : 0.0045, calm);
        break;
      }
      default:
        break;
    }
  }
  update(s: GameState, dt: number, chestY: number, calm: boolean) {
    const st = this.st,
      a = s.b22.ult.act,
      p = s.player;
    st.begin(dt);
    if (a) {
      const P = pre(this.form),
        t = a.t,
        E = EDGE[this.form],
        H = HOT[this.form];
      if (t < 0.35) {
        // dense pressure compresses round the lead shoulder and fists
        const k = t / 0.35,
          hx = p.x + a.dirX * 18,
          hy = chestY + 4;
        st.draw(`${P}impact`, hx, hy, { w: 30 + 50 * k, rot: st.clock * 5, a: 0.6 + 0.4 * k });
        if (!calm) st.draw(`${P}ring`, hx, hy, { w: 150 - 100 * k, h: (150 - 100 * k) * 0.6, a: 0.3 + 0.5 * k });
        if (this.form === 1) st.draw('f1_core', hx, hy, { w: 20 + 30 * k, a: 0.8 });
        if (this.form === 2) st.draw('f2_core', hx, hy, { w: 20 + 34 * k, a: 0.9, add: false });
      } else if (this.charge && t < 0.95) {
        // the collapse footprint, committed at the charge: its true radius, filling to the real collapse time
        const R = S.ultCollapseR(this.charge.hit),
          u = clamp01((t - 0.35) / 0.6),
          cx = this.charge.x,
          cy = this.charge.y;
        st.draw(`${P}crack`, cx, cy + GY, { w: R * 2.0, ground: true, a: 0.1 + 0.3 * u * u, depth: DEPTH.ground });
        st.ring(cx, cy + GY, R, E, 0.5 + 0.4 * u, 2.4);
        st.arc(cx, cy + GY, R, -Math.PI / 2, u, H, 0.9, 2.8);
        if (this.charge.hit) st.draw(`${P}impact`, cx, cy + BODY - 40 + 40 * easeOut(u), { w: 40 + 50 * u, a: 0.5 + 0.4 * u }); // the mass folds downward into the collapse point
      }
    } else this.charge = null;
    st.end(dt);
  }
  clear() {
    this.st.clear();
    this.charge = null;
  }
  destroy() {
    this.st.destroy();
  }
}
