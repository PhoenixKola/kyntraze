/** Offline match controller: owns the Match, the bots and the input devices, runs the fixed 60 Hz accumulator with bounded catch-up, records the goal replay buffer and feeds the view. Presentation never decides a rules outcome; it only forwards inputs and plays events. */
import { Bot } from '../core/bot';
import { Match } from '../core/sim';
import { DT, FIELD, NO_INPUT, PRESS, type Ev, type Input, type MatchCfg } from '../core/types';
import type { Device } from './input';
import { blend, viewOf, type PV, type RView } from './snapshot';
import type { ArenaAudio } from './audio';
import { summarize, type MatchResult } from '../core/results';
import { Presenter, type FeedItem, type GoalBanner } from './presenter';

export type { FeedItem } from './presenter';
export interface Frame { rv: RView; replay: boolean; focus: { x: number; y: number } | null; aim: Map<number, { x: number; y: number }> }
export interface Session {
  readonly localSeats: number[]; readonly online: boolean; readonly cfg: MatchCfg;
  frame(dt: number): Frame; onEvents: ((evs: Ev[], rv: RView) => void) | null; feed: FeedItem[]; goalBanner: GoalBanner;
  paused: boolean; pause(): void; resume(): void; skip(): void; dispose(): void; result: MatchResult | null; replayLeft: number; replayProgress: number; lastGoal: Extract<Ev, { t: 'goal' }> | null; lag: number; rtt: number; end: ((r: MatchResult) => void) | null;
  toWorld: ((cx: number, cy: number) => { x: number; y: number }) | null;
  /** Practice overlays (drill beacons and rings). */
  markers?: { x: number; y: number; r: number; col: string; label?: string; on?: boolean }[];
}
export interface HumanSeat { seat: number; device: Device }

export class LocalSession implements Session {
  match: Match; bots = new Map<number, Bot>(); acc = 0; prev: RView | null = null; cur: RView; presenter: Presenter;
  /** Practice drills observe every sim step and may place the core; rules code never reads this. */
  onStep: ((m: Match, evs: Ev[]) => void) | null = null; markers: NonNullable<Session['markers']> = [];
  paused = false; result: MatchResult | null = null; onEvents: Session['onEvents'] = null; end: Session['end'] = null; toWorld: Session['toWorld'] = null; online = false; lag = 0; rtt = 0;
  private ended = false; private speed = 1; private skipNext = false;
  constructor(readonly cfg: MatchCfg, private humans: HumanSeat[], audio: ArenaAudio | null, opts: { reducedMotion: boolean; replays: boolean; speed?: number } = { reducedMotion: false, replays: true }) {
    this.match = new Match(cfg); this.cur = viewOf(this.match); this.speed = opts.speed ?? 1;
    this.presenter = new Presenter(audio, i => this.match.players[i], opts.replays, cfg.practice);
    for (const s of cfg.seats.map((c, i) => [c, i] as const)) if (!s[0].human && !s[0].idle) this.bots.set(s[1], new Bot(s[1], s[0].bot ?? 'adept', cfg.seed));
  }
  get localSeats() { return this.humans.map(h => h.seat); }
  get feed() { return this.presenter.feed; } get goalBanner() { return this.presenter.goalBanner; }
  get replayLeft() { return this.presenter.replayLeft; } get replayProgress() { return this.presenter.replayProgress; } get lastGoal() { return this.presenter.lastGoal; }
  pause() { if (!this.cfg.fixture) this.paused = true; } resume() { this.paused = false; } skip() { this.skipNext = true; }
  dispose() { for (const h of this.humans) h.device.dispose(); }

  private inputs(): Input[] {
    const out: Input[] = this.match.players.map(() => NO_INPUT);
    for (const [seat, bot] of this.bots) out[seat] = bot.think(this.match);
    for (const h of this.humans) { const p = this.cur.players[h.seat]; out[h.seat] = h.device.read(p ? { x: p.x, y: p.y } : null, this.toWorld ?? (() => ({ x: 0, y: 0 }))); if (this.skipNext) out[h.seat] = { ...out[h.seat], press: out[h.seat].press | PRESS.SKIP }; }
    this.skipNext = false; return out;
  }
  frame(dtRaw: number): Frame {
    const dt = Math.min(0.1, dtRaw); this.presenter.timers(dt);
    if (this.presenter.replaying) return this.replayFrame(dt);
    if (!this.paused && !this.ended) {
      this.acc += dt * this.speed; let n = 0;
      while (this.acc >= DT && n < 6) { this.acc -= DT; n++; this.prev = this.cur; const evs = this.match.step(this.inputs()); this.onStep?.(this.match, evs); this.cur = viewOf(this.match); this.presenter.record(this.cur); this.handle(evs); if (this.presenter.replaying || this.ended) break; }
      if (n >= 6) this.acc = 0;
    }
    const aim = new Map<number, { x: number; y: number }>(); for (const h of this.humans) { const p = this.cur.players[h.seat]; if (p) aim.set(h.seat, { x: p.aimX, y: p.aimY }); }
    return { rv: this.paused ? this.cur : blend(this.prev, this.cur, this.acc / DT), replay: false, focus: null, aim };
  }
  private replayFrame(dt: number): Frame {
    // the replay shows the past; the scoreboard and clock keep the present (the goal it is replaying already counts)
    const skip = this.skipNext; this.skipNext = false; const r = this.presenter.replayFrame(dt, skip)!;
    if (r.done) { const hs = this.humans.map(h => h.seat); for (const s of hs) this.match.skip.add(s); const evs = this.match.step(this.match.players.map((_, k) => (hs.includes(k) ? { ...NO_INPUT, press: PRESS.SKIP } : NO_INPUT))); this.prev = this.cur; this.cur = viewOf(this.match); this.handle(evs); }
    return { rv: { ...r.rv, phase: 'replay', score: this.cur.score, clock: this.cur.clock, ot: this.cur.ot }, replay: true, focus: { x: r.rv.core.x, y: r.rv.core.y }, aim: new Map() };
  }
  private handle(evs: Ev[]) {
    const r = this.presenter.events(evs); if (r.replay) this.presenter.startReplay(); if (r.end) this.finishMatch();
    this.onEvents?.(evs, this.cur); this.presenter.intensity(this.match.phase === 'live', this.match.clock < 1800);
  }
  private finishMatch() { if (this.ended) return; this.ended = true; this.result = summarize(this.match, this.cfg); this.end?.(this.result); }
  /** Live window to the underlying match for the hud (practice tools only mutate through the controller). */
  get live(): PV[] { return this.cur.players; }
  centre() { return { x: FIELD.w / 2, y: FIELD.h / 2 }; }
}
