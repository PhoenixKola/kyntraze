import { HELD, PRESS } from '../core/types';

/** What the thumbs are doing on the match screen. The first player's device adds it to the keyboard and mouse. */
class TouchPad {
  private mx = 0;
  private my = 0;
  private push = false;
  private held = 0;
  private press = 0;
  private aimed: { x: number; y: number } | null = null;
  private loose = false;
  stick(x: number, y: number, push: boolean) {
    const m = Math.hypot(x, y);
    this.mx = m < 0.18 ? 0 : x;
    this.my = m < 0.18 ? 0 : y;
    this.push = push;
  }
  hold(bit: number, on: boolean) {
    this.held = on ? this.held | bit : this.held & ~bit;
  }
  tap(bit: number) {
    this.press |= bit;
  }
  aim(a: { x: number; y: number } | null) {
    this.aimed = a;
    this.loose = false;
  }
  strike(down: boolean, a: { x: number; y: number } | null = null) {
    this.hold(HELD.STRIKE, down);
    this.tap(down ? PRESS.STRIKE : PRESS.STRIKE_UP);
    this.aim(a);
    this.loose = !down;
  }
  /** the aim of a released strike goes out with the release, then the stick aims again */
  read() {
    const out = {
      mx: this.mx,
      my: this.my,
      ax: this.aimed?.x ?? 0,
      ay: this.aimed?.y ?? 0,
      held: this.held | (this.push ? HELD.BOOST : 0),
      press: this.press,
    };
    this.press = 0;
    if (this.loose) this.aimed = null;
    return out;
  }
  reset() {
    this.stick(0, 0, false);
    this.held = this.press = 0;
    this.aimed = null;
  }
}
export const arenaTouch = new TouchPad();
export type { TouchPad };
