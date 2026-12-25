/** Server-time helpers shared by the lobby, the match screen and the tests. Pure: nothing here reads a clock of its own. */

/** Estimates the offset between the server clock and this device from every timestamped frame. A frame can only arrive late, so the largest recent offset is the least-delayed sample. */
export class ClockSync {
  offset = 0;
  private samples: number[] = [];
  constructor(private readonly keep = 24) {}
  sample(serverTime: number, localNow: number): void {
    this.samples.push(serverTime - localNow);
    if (this.samples.length > this.keep) this.samples.shift();
    this.offset = Math.max(...this.samples);
  }
  serverNow(localNow: number): number {
    return localNow + this.offset;
  }
}
/** A countdown that never goes up while the same deadline is shown, whatever the offset estimate does; a new deadline starts fresh. */
export class Countdown {
  private deadline: number | null = null;
  private last = Infinity;
  read(deadline: number | null, serverNow: number): number | null {
    if (deadline === null) {
      this.deadline = null;
      this.last = Infinity;
      return null;
    }
    if (deadline !== this.deadline) {
      this.deadline = deadline;
      this.last = Infinity;
    }
    this.last = Math.min(this.last, Math.max(0, deadline - serverNow));
    return this.last;
  }
}
export const mmss = (ms: number) => {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
