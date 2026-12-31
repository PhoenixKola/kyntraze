/** Offline match controller: owns the Match, the bots and the input devices, runs the fixed 60 Hz accumulator with bounded catch-up, records the goal replay buffer and feeds the view. Presentation never decides a rules outcome; it only forwards inputs and plays events. */
import type { LinkSource } from '../../net/link';
import { Bot } from '../core/bot';
import { TRICKS } from '../core/chain';
import { Match } from '../core/sim';
import { BIG_KINDS, DT, FIELD, HELD, NO_INPUT, PRESS, STRIKE_KIND, type Ev, type Input, type MatchCfg } from '../core/types';
import type { Device, DockKeys } from './input';
import { blend, coreFirst, goalFirst, viewOf, type PV, type RView } from './snapshot';
import type { ArenaAudio } from './audio';
import { summarize, type MatchResult } from '../core/results';
import { Presenter, type Combo, type FeedItem, type GoalBanner, type Reel } from './presenter';

export type { FeedItem } from './presenter';
export interface Frame {
  rv: RView;
  replay: boolean;
  focus: { x: number; y: number } | null;
  aim: Map<number, { x: number; y: number }> /** how fast the picture runs: 0 while a hit holds the match still */;
  rate: number;
}
export interface Session {
  readonly localSeats: number[];
  keys(seat: number): DockKeys;
  readonly online: boolean;
  /** the room connection of an online match */ readonly net?: LinkSource;
  readonly cfg: MatchCfg;
  frame(dt: number): Frame;
  onEvents: ((evs: Ev[], rv: RView) => void) | null;
  feed: FeedItem[];
  readonly tricks: ReadonlyMap<number, Combo>;
  goalBanner: GoalBanner;
  /** every goal of this match with the seconds before it */ readonly reel: Reel[];
  paused: boolean;
  pause(): void;
  resume(): void;
  skip(): void;
  dispose(): void;
  result: MatchResult | null;
  replayLeft: number;
  replayProgress: number;
  lastGoal: Extract<Ev, { t: 'goal' }> | null;
  lag: number;
  rtt: number;
  end: ((r: MatchResult) => void) | null;
  toWorld: ((cx: number, cy: number) => { x: number; y: number }) | null;
  /** the player's own aim-help setting, sent along with every input */ help: boolean;
  /** Practice overlays (drill beacons and rings). */
  markers?: { x: number; y: number; r: number; col: string; label?: string; on?: boolean; alt?: number }[];
}
export interface HumanSeat {
  seat: number;
  device: Device;
}

export class LocalSession implements Session {
  match: Match;
  bots = new Map<number, Bot>();
  acc = 0;
  prev: RView | null = null;
  cur: RView;
  presenter: Presenter;
  /** Practice drills observe every sim step and may place the core; rules code never reads this. */
  onStep: ((m: Match, evs: Ev[]) => void) | null = null;
  markers: NonNullable<Session['markers']> = [];
  /** a drill moves its own rival */ coach: ((m: Match) => { seat: number; input: Input } | null) | null = null;
  paused = false;
  result: MatchResult | null = null;
  onEvents: Session['onEvents'] = null;
  end: Session['end'] = null;
  toWorld: Session['toWorld'] = null;
  online = false;
  lag = 0;
  rtt = 0;
  help = false;
  private ended = false;
  private speed = 1;
  private skipNext = false;
  private hold = 0;
  private slow = 0;
  private front = false;
  private readonly calm: boolean;
  constructor(
    readonly cfg: MatchCfg,
    private humans: HumanSeat[],
    audio: ArenaAudio | null,
    opts: { reducedMotion: boolean; replays: boolean; speed?: number } = { reducedMotion: false, replays: true },
  ) {
    this.match = new Match(cfg);
    this.cur = viewOf(this.match);
    this.speed = opts.speed ?? 1;
    this.calm = opts.reducedMotion;
    this.presenter = new Presenter(
      audio,
      i => this.match.players[i],
      opts.replays,
      cfg.practice,
      i => humans.some(h => h.seat === i),
    );
    for (const s of cfg.seats.map((c, i) => [c, i] as const))
      if (!s[0].human && !s[0].idle) this.bots.set(s[1], new Bot(s[1], s[0].bot ?? 'adept', cfg.seed));
  }
  get localSeats() {
    return this.humans.map(h => h.seat);
  }
  keys(seat: number) {
    return this.humans.find(h => h.seat === seat)!.device.keys();
  }
  get feed() {
    return this.presenter.feed;
  }
  get tricks() {
    return this.presenter.tricks;
  }
  get reel() {
    return this.presenter.reel;
  }
  get goalBanner() {
    return this.presenter.goalBanner;
  }
  get replayLeft() {
    return this.presenter.replayLeft;
  }
  get replayProgress() {
    return this.presenter.replayProgress;
  }
  get lastGoal() {
    return this.presenter.lastGoal;
  }
  pause() {
    if (!this.cfg.fixture) this.paused = true;
  }
  resume() {
    this.paused = false;
  }
  skip() {
    this.skipNext = true;
  }
  dispose() {
    for (const h of this.humans) h.device.dispose();
  }

  private inputs(): Input[] {
    const out: Input[] = this.match.players.map(() => NO_INPUT);
    for (const [seat, bot] of this.bots) out[seat] = bot.think(this.match);
    const led = this.coach?.(this.match);
    if (led) out[led.seat] = led.input;
    for (const h of this.humans) {
      const p = this.cur.players[h.seat];
      out[h.seat] = h.device.read(p ? { x: p.x, y: p.y } : null, this.toWorld ?? (() => ({ x: 0, y: 0 })));
      if (this.help) out[h.seat].held |= HELD.HELP;
      if (this.skipNext) out[h.seat] = { ...out[h.seat], press: out[h.seat].press | PRESS.SKIP };
    }
    this.skipNext = false;
    return out;
  }
  frame(dtRaw: number): Frame {
    const dt = Math.min(0.1, dtRaw);
    this.presenter.timers(dt);
    if (this.presenter.replaying) return this.replayFrame(dt);
    let rate = this.paused ? 0 : 1;
    if (!this.paused && !this.ended) {
      if (this.hold > 0) {
        this.hold -= dt;
        rate = 0;
      } else if (this.slow > 0) {
        this.slow -= dt;
        rate = 0.35;
      }
      this.acc += dt * this.speed * rate;
      let n = 0;
      while (this.acc >= DT && n < 6) {
        this.acc -= DT;
        n++;
        this.prev = this.cur;
        const evs = this.match.step(this.inputs());
        this.onStep?.(this.match, evs);
        this.cur = viewOf(this.match);
        this.presenter.record(this.cur);
        this.handle(evs);
        if (this.presenter.replaying || this.ended) break;
      }
      if (n >= 6) this.acc = 0;
    }
    const aim = new Map<number, { x: number; y: number }>();
    for (const h of this.humans) {
      const p = this.cur.players[h.seat];
      if (p) aim.set(h.seat, { x: p.aimX, y: p.aimY });
    }
    const now = this.paused ? this.cur : blend(this.prev, this.cur, this.acc / DT),
      rv = now.phase === 'goal' ? goalFirst(now) : coreFirst(now, now.players[this.humans[0]?.seat], this.front);
    this.front = !!rv.other;
    return { rv, replay: false, focus: null, aim, rate };
  }
  private replayFrame(dt: number): Frame {
    // the replay shows the past; the scoreboard and clock keep the present (the goal it is replaying already counts)
    const skip = this.skipNext;
    this.skipNext = false;
    const r = this.presenter.replayFrame(dt, skip)!,
      rv = r.rv;
    if (r.done) {
      const hs = this.humans.map(h => h.seat);
      for (const s of hs) this.match.skip.add(s);
      const evs = this.match.step(this.match.players.map((_, k) => (hs.includes(k) ? { ...NO_INPUT, press: PRESS.SKIP } : NO_INPUT)));
      this.prev = this.cur;
      this.cur = viewOf(this.match);
      this.handle(evs);
    }
    return {
      rv: { ...rv, phase: 'replay', score: this.cur.score, clock: this.cur.clock, ot: this.cur.ot },
      replay: true,
      focus: { x: rv.core.x, y: rv.core.y },
      aim: new Map(),
      rate: 1,
    };
  }
  /** Offline only: a hit holds the match for a blink, your own transformation for a breath. Presses made meanwhile wait in the device and count on the next tick. */
  private hitch(evs: Ev[]) {
    const mine = (p: number) => this.humans.some(h => h.seat === p);
    for (const e of evs) {
      if (e.t === 'form' && e.on && mine(e.p) && this.humans.length === 1) {
        this.hold = this.calm ? 0.7 : 0.95;
        this.slow = this.calm ? 0 : 0.35;
        continue;
      }
      if (this.calm) continue;
      if (e.t === 'strike' && mine(e.p))
        this.hold = Math.max(
          this.hold,
          BIG_KINDS.has(e.kind)
            ? 0.06 + 0.03 * Math.min(1, e.speed / 1500)
            : e.kind === STRIKE_KIND.pass
              ? 0
              : 0.03 + 0.03 * Math.min(1, Math.max(0, e.speed - 600) / 700),
        );
      else if (e.t === 'ability' && e.kind.endsWith('_hit') && mine(e.p)) this.hold = Math.max(this.hold, 0.08);
      else if ((e.t === 'parry' && (mine(e.p) || mine(e.on))) || (e.t === 'clash' && (mine(e.p) || mine(e.on))))
        this.hold = Math.max(this.hold, 0.12);
      else if (e.t === 'ko' && (mine(e.p) || mine(e.on))) this.hold = Math.max(this.hold, 0.13);
      else if (e.t === 'slam' && mine(e.p) && e.n > 0) this.hold = Math.max(this.hold, 0.09);
      else if (e.t === 'trick' && mine(e.p) && TRICKS[e.trick] === 'meteor') this.hold = Math.max(this.hold, 0.14);
      else if (e.t === 'save' && mine(e.p)) this.hold = Math.max(this.hold, 0.09);
      else if (e.t === 'goal') this.hold = Math.max(this.hold, 0.12);
    }
  }
  private handle(evs: Ev[]) {
    this.hitch(evs);
    const r = this.presenter.events(evs);
    if (r.replay) this.presenter.startReplay();
    if (r.end) this.finishMatch();
    this.onEvents?.(evs, this.cur);
    this.presenter.intensity(this.match.phase === 'live', this.match.clock < 1800);
  }
  private finishMatch() {
    if (this.ended) return;
    this.ended = true;
    this.result = summarize(this.match, this.cfg);
    this.end?.(this.result);
  }
  /** Live window to the underlying match for the hud (practice tools only mutate through the controller). */
  get live(): PV[] {
    return this.cur.players;
  }
  centre() {
    return { x: FIELD.w / 2, y: FIELD.h / 2 };
  }
}
