/** The presentation clock for one battle. Events are consumed exactly once, in order, when the clock passes their tick; pause, single-step and speed (1x, 1.5x, 2x offline) change only how fast the clock advances, never what happens. */
import type { BEvent, BattleResult } from '../core/battle/shared';
export class Playback {
  /** clock position in core ticks since the battle started */
  t = 0;
  private i = 0;
  paused = false;
  speed = 1;
  finished = false;
  private hold = 0;
  constructor(
    readonly result: BattleResult,
    readonly holdTicks = 26,
  ) {}
  get progress() {
    return Math.min(1, this.t / Math.max(1, this.result.ticks));
  }
  /** advance by real milliseconds; returns the events whose tick has been reached */
  advance(ms: number): BEvent[] {
    if (this.paused || this.finished) return [];
    this.t += (ms / 1000) * 20 * this.speed;
    return this.drain();
  }
  step(): BEvent[] {
    if (this.finished) return [];
    this.t = Math.floor(this.t) + 1;
    return this.drain();
  }
  /** jump forward to a tick (a reconnect checkpoint): everything up to it plays at once */
  seek(tick: number): BEvent[] {
    if (this.finished) return [];
    this.t = Math.max(this.t, tick);
    return this.drain();
  }
  /** play everything that is left at once */
  settle(): BEvent[] {
    this.t = this.result.ticks + this.holdTicks;
    return this.drain();
  }
  private drain(): BEvent[] {
    const out: BEvent[] = [],
      ev = this.result.events;
    while (this.i < ev.length && ev[this.i].tick <= this.t) out.push(ev[this.i++]);
    if (this.i >= ev.length) {
      this.hold = this.t - this.result.ticks;
      if (this.hold >= this.holdTicks) this.finished = true;
    }
    return out;
  }
}
