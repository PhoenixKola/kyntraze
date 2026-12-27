/** Short lines across the table: what each side said last, who may speak again when, and what an offline opponent has to say about the duel. Presentation only: no rule reads it. */
import { SAY, type SayKind } from '../content/lines';
import type { GameEvent, Side, Snap } from '../core/types';

export interface Speech {
  key: number;
  kind: SayKind;
}
const YOURS_EVERY = 2500,
  THEIRS_EVERY = 9000,
  SHOWN_FOR = 3200,
  HEAVY = 5;

export class TableTalk {
  said: [Speech | null, Speech | null] = [null, null];
  muted = false;
  private keys = 0;
  private lastAt: [number, number] = [-1e9, -1e9];
  private timers = new Set<number>();
  constructor(
    private readonly changed: () => void,
    /** online: carries your line to the other seat */ private readonly send: ((k: number) => void) | null,
    /** offline: the opponent answers and comments by itself */ private readonly lively: boolean,
  ) {}
  get ready() {
    return Date.now() - this.lastAt[0] >= YOURS_EVERY;
  }
  say(kind: SayKind): boolean {
    if (!this.ready) return false;
    this.speak(0, kind);
    this.send?.(SAY.indexOf(kind));
    if (this.lively && (kind === 'hello' || kind === 'thanks')) this.later(1100, () => this.hear(kind, true));
    return true;
  }
  /** a line from the other side of the table */
  hear(kind: SayKind | undefined, now = !this.lively) {
    if (!kind || this.muted) return;
    if (!now && Date.now() - this.lastAt[1] < THEIRS_EVERY) return;
    this.speak(1, kind);
  }
  mute(on: boolean) {
    this.muted = on;
    if (on) this.said[1] = null;
    this.changed();
  }
  /** an offline opponent reacts to what just happened */
  react(e: GameEvent, before: Snap) {
    if (!this.lively) return;
    if (e.type === 'awaken' || e.type === 'fuse') this.hear(e.side === 1 ? 'boast' : 'surprise');
    else if (e.type === 'outcome') this.hear('thanks', true);
    else {
      const lost = (s: Side) => before.players[s].core - e.snap.players[s].core;
      if (lost(1) >= HEAVY) this.hear('praise');
      else if (lost(0) >= HEAVY) this.hear('boast');
    }
  }
  dispose() {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers.clear();
  }
  private speak(side: Side, kind: SayKind) {
    const mine: Speech = { key: ++this.keys, kind };
    this.said[side] = mine;
    this.lastAt[side] = Date.now();
    this.changed();
    this.later(SHOWN_FOR, () => {
      if (this.said[side] !== mine) return;
      this.said[side] = null;
      this.changed();
    });
  }
  private later(ms: number, f: () => void) {
    const t = window.setTimeout(() => {
      this.timers.delete(t);
      f();
    }, ms);
    this.timers.add(t);
  }
}
