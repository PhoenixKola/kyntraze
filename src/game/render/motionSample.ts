/** P03: one measured motion sample per drawn fighter, from real position deltas. The sim keeps `player.vx/vy` at 0 on most movement paths (it passes the displacement
 *  straight to slideMove/flyMove), so presentation must never read those fields for travel. A jump larger than a plausible frame of travel is a teleport (blink, Silver
 *  Rift, Rift Reversal, reconnect snap): it resets the sample instead of producing a huge fake speed. Phaser-free and unit-tested. */
export type MotionKind = 'still' | 'travel' | 'dash' | 'teleport';
export interface MotionView {
  vx: number;
  vy: number;
  speed: number;
  kind: MotionKind /** heading change rate (rad/s), signed: + = turning clockwise on screen */;
  turn: number /** speed change rate (px/s^2) */;
  accel: number;
}
const TELEPORT_PX = 90;

export class MotionSampler {
  private px = NaN;
  private py = NaN;
  private vx = 0;
  private vy = 0;
  private head = 0;
  private speed = 0;
  readonly view: MotionView = { vx: 0, vy: 0, speed: 0, kind: 'still', turn: 0, accel: 0 };
  /** feed the fighter's authoritative position each rendered frame; `dashing` = the sim reports an active dash */
  update(x: number, y: number, dt: number, dashing = false): MotionView {
    const v = this.view;
    if (Number.isNaN(this.px) || dt <= 0) {
      this.px = x;
      this.py = y;
      return v;
    }
    const dx = x - this.px,
      dy = y - this.py;
    this.px = x;
    this.py = y;
    if (Math.hypot(dx, dy) > TELEPORT_PX) {
      this.vx = this.vy = 0;
      this.speed = 0;
      v.vx = v.vy = v.speed = v.turn = v.accel = 0;
      v.kind = 'teleport';
      return v;
    }
    const k = Math.min(1, dt * 14);
    this.vx += (dx / dt - this.vx) * k;
    this.vy += (dy / dt - this.vy) * k;
    const sp = Math.hypot(this.vx, this.vy),
      h = Math.atan2(this.vy, this.vx);
    let dh = h - this.head;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    v.turn += ((sp > 40 ? dh / dt : 0) - v.turn) * Math.min(1, dt * 10);
    v.accel += ((sp - this.speed) / dt - v.accel) * Math.min(1, dt * 8);
    this.head = sp > 40 ? h : this.head;
    this.speed = sp;
    v.vx = this.vx;
    v.vy = this.vy;
    v.speed = sp;
    v.kind = dashing ? 'dash' : sp > 25 ? 'travel' : 'still';
    return v;
  }
  reset() {
    this.px = this.py = NaN;
    this.vx = this.vy = this.speed = 0;
    const v = this.view;
    v.vx = v.vy = v.speed = v.turn = v.accel = 0;
    v.kind = 'still';
  }
}
